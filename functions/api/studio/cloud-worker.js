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
import { saveDriveImportPreview } from "../../_lib/drive-import-preview.js";
import { storageForLocation } from "../../_lib/storage-connections.js";

export function constantTimeEqual(a, b) {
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

    const body = await readLimitedJson(request, 442368);
    const eventId = uuid(body.eventId);
    const catalogue = new EventCatalogue(env);
    const session = await ensureCloudWorkerSession(catalogue, eventId, secret);

    if (body.action === "claim") {
      const job = await catalogue.rpc("event_claim_worker_job_v1", {
        p_event: eventId,
        p_worker: session.id,
        p_seconds: LEASE_SECONDS,
      });
      if (job?.budgetExhausted)
        return json({ job: null, budgetExhausted: true, biometrics: false });
      return json({ job, biometrics: false });
    }

    // Older containers can still query status during a rolling update.
    if (body.action === "continue") {
      const status = await catalogue.rpc("event_worker_status_v1", { p_event: eventId });
      return json({
        continued: false,
        queued: status.processing.queued,
        done: status.processing.done,
        biometrics: false,
      });
    }

    if (body.action === "fetch_media") {
      const location = await catalogue.rpc("event_cloud_media_v1", {
        p_event: eventId,
        p_worker: session.id,
        p_id: uuid(body.jobId),
        p_token: uuid(body.leaseToken),
        p_asset: uuid(body.assetId),
        p_preview: body.preferPreview === true,
      });
      if (!location) throw deliveryError("Active media lease required", 403);
      const storage = await storageForLocation(env, catalogue, location);
      const upstream = await storage.openRead(location);
      return new Response(upstream.body, {
        headers: {
          "Content-Type": location.mime,
          "X-Rajmoti-Media-Variant": location.variant,
          "X-Rajmoti-Media-Sha256": location.sha256,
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

    if (result && body.drivePreview !== undefined) {
      const leaseArgs = {
        p_event: eventId,
        p_worker: session.id,
        p_id: jobId,
        p_token: lease,
      };
      const original = await catalogue.rpc("event_cloud_media_v1", {
        ...leaseArgs,
        p_asset: result.assetId,
        p_preview: false,
      });
      if (!original?.drive_source_folder) throw deliveryError("Active Drive import lease required", 403);
      const preview = await saveDriveImportPreview(env, catalogue, eventId, original, result, body.drivePreview);
      const completed = await catalogue.rpc("event_finish_drive_import_v1", {
        ...leaseArgs,
        p_result: result,
        p_preview: preview,
      });
      if (!completed) throw deliveryError("Drive import lease expired", 409);
      return json({ completed });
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
