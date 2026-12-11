import { json, readLimitedJson } from "../../_lib/security.js";
import {
  EventCatalogue,
  privateFailure,
  uuid,
  deliveryError,
  requirePrivateGallery,
} from "../../_lib/event-catalogue.js";
import {
  safeMediaResult,
  LEASE_SECONDS,
  ensureCloudWorkerSession,
} from "../../_lib/event-worker.js";
import { dispatchCloudProcessor } from "../../_lib/cloud-dispatch.js";
import { storageForLocation } from "../../_lib/storage-connections.js";

const MAX_EVENT_CLOUD_JOBS = 5000;

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || a.length < 32)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function onRequestPost({ request, env }) {
  try {
    requirePrivateGallery(env);
    const secret = env.CLOUD_PROCESSOR_SECRET || "";
    const bearer = request.headers.get("Authorization")?.replace(/^Bearer /, "") || "";
    if (!constantTimeEqual(bearer, secret)) {
      throw deliveryError("Cloud worker authentication failed", 401);
    }

    const body = await readLimitedJson(request, 32768);
    const eventId = uuid(body.eventId);
    const catalogue = new EventCatalogue(env);
    const session = await ensureCloudWorkerSession(catalogue, eventId, secret);

    if (body.action === "claim") {
      // Enforce cumulative per-event processing budget in the database.
      const status = await catalogue.rpc("event_worker_status_v1", { p_event: eventId });
      const totalProcessed = Number(status?.processing?.done || 0);
      if (totalProcessed >= MAX_EVENT_CLOUD_JOBS) {
        return json({ job: null, budgetExhausted: true, biometrics: false });
      }

      const job = await catalogue.rpc("event_claim_worker_job_v1", {
        p_event: eventId,
        p_worker: session.id,
        p_seconds: LEASE_SECONDS,
      });
      if (job?.assetId) {
        const existingMeta = await catalogue
          .request(
            "event_analysis_results?" +
              new URLSearchParams({
                event_id: "eq." + eventId,
                asset_id: "eq." + job.assetId,
                select: "metadata",
                limit: "1",
              }),
          )
          .catch(() => []);
        if (existingMeta[0]?.metadata?.width && existingMeta[0]?.metadata?.height) {
          job.originalMetadata = existingMeta[0].metadata;
        }
      }
      return json({ job, biometrics: false });
    }

    if (body.action === "continue") {
      const status = await catalogue.rpc("event_worker_status_v1", { p_event: eventId });
      const queued = Number(status?.processing?.queued || 0);
      const done = Number(status?.processing?.done || 0);
      if (queued <= 0 || done >= MAX_EVENT_CLOUD_JOBS) {
        return json({ continued: false, queued, done, biometrics: false });
      }
      const dispatchState = await dispatchCloudProcessor(catalogue, env, eventId, {
        reason: "batch_continuation",
        coalesce: false,
        timeoutMs: 2500,
      });
      return json({
        continued: dispatchState === "dispatched" || dispatchState === "queued_dispatch_pending",
        dispatchState,
        queued,
        biometrics: false,
      });
    }

    if (body.action === "fetch_media") {
      const assetId = uuid(body.assetId);
      const preferPreview = body.preferPreview === true;
      let variant = "original";
      let location = null;
      let derivative = null;

      if (preferPreview) {
        const derivatives = await catalogue.request(
          "event_media_derivatives?" +
            new URLSearchParams({
              event_id: "eq." + eventId,
              asset_id: "eq." + assetId,
              kind: "eq.thumbnail",
              select: "id,mime,bytes",
              order: "id.desc",
              limit: "1",
            }),
        );
        derivative = derivatives[0] || null;
        if (derivative) {
          const previewLocs = await catalogue.request(
            "event_asset_locations?" +
              new URLSearchParams({
                event_id: "eq." + eventId,
                asset_id: "eq." + assetId,
                derivative_id: "eq." + derivative.id,
                availability: "eq.verified",
                select: "provider,object_id,connection_id,provider_version,verified_at",
                order: "verified_at.desc",
                limit: "1",
              }),
          );
          if (previewLocs[0]?.object_id) {
            location = previewLocs[0];
            variant = "preview";
          }
        }
      }

      if (!location) {
        const origLocs = await catalogue.request(
          "event_asset_locations?" +
            new URLSearchParams({
              event_id: "eq." + eventId,
              asset_id: "eq." + assetId,
              derivative_id: "is.null",
              availability: "eq.verified",
              select: "provider,object_id,connection_id,provider_version,verified_at",
              order: "verified_at.desc",
              limit: "1",
            }),
        );
        location = origLocs[0] || null;
      }

      if (!location?.object_id || !location.connection_id) {
        throw deliveryError("Private asset location unavailable", 404);
      }

      const storage = await storageForLocation(env, catalogue, location);
      const upstream = await storage.openRead({
        file_id: location.object_id,
        version: location.provider_version,
        bytes: Number(derivative?.bytes || 0) || undefined,
      });
      return new Response(upstream.body, {
        status: 200,
        headers: {
          "Content-Type": variant === "preview" ? derivative?.mime || "image/jpeg" : "application/octet-stream",
          "X-Rajmoti-Media-Variant": variant,
          "Cache-Control": "no-store",
        },
      });
    }

    if (!["heartbeat", "finish", "fail"].includes(body.action)) {
      throw deliveryError("Unsupported cloud worker action", 403);
    }

    const jobId = uuid(body.jobId);
    const lease = uuid(body.leaseToken);

    if (body.action === "heartbeat") {
      const ok = await catalogue.rpc("event_heartbeat_worker_job_v1", {
        p_event: eventId,
        p_worker: session.id,
        p_id: jobId,
        p_token: lease,
        p_seconds: LEASE_SECONDS,
      });
      if (!ok) throw deliveryError("Worker lease expired or event archived", 409);
      return json({ heartbeat: true });
    }

    const result = body.action === "finish" ? safeMediaResult(body.result) : null;
    if (result && result.eventId !== eventId) {
      throw deliveryError("Result is outside this event", 403);
    }
    if (result) {
      const rows = await catalogue.request(
        "event_media_assets?" +
          new URLSearchParams({
            event_id: "eq." + eventId,
            id: "eq." + result.assetId,
            select: "id,sha256",
            limit: "1",
          }),
      );
      if (!rows[0] || rows[0].sha256 !== result.sha256) {
        throw deliveryError("Analysis does not match canonical original", 409);
      }
    }

    const completed = await catalogue.rpc("event_finish_worker_job_v1", {
      p_event: eventId,
      p_worker: session.id,
      p_id: jobId,
      p_token: lease,
      p_ok: body.action === "finish",
      p_result: result,
    });
    if (!completed) {
      throw deliveryError("Worker lease expired or result could not be committed", 409);
    }
    return json({ completed });
  } catch (error) {
    return privateFailure(error);
  }
}
