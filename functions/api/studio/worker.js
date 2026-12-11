import { json, readLimitedJson } from "../../_lib/security.js";
import {
  privateFailure,
  uuid,
  deliveryError,
  requirePrivateGallery,
} from "../../_lib/event-catalogue.js";
import { activeWorker, safeMediaResult, LEASE_SECONDS } from "../../_lib/event-worker.js";
export async function onRequestPost({ request, env }) {
  try {
    requirePrivateGallery(env);
    const body = await readLimitedJson(request, 32768);
    const { id, session, catalogue } = await activeWorker(request, env, body.eventId);
    if (body.action === "ping" || body.action === "complete") {
      const values = {
        last_seen_at: new Date().toISOString(),
        ...(body.action === "complete"
          ? { revoked_at: new Date().toISOString(), completed_at: new Date().toISOString() }
          : {}),
      };
      const updated = await catalogue.request(
        "event_worker_sessions?" +
          new URLSearchParams({
            id: "eq." + session.id,
            event_id: "eq." + id,
            revoked_at: "is.null",
            expires_at: "gt." + new Date().toISOString(),
          }),
        "PATCH",
        values,
        "return=representation",
      );
      if (updated?.length !== 1) throw deliveryError("Worker pairing expired or was revoked", 403);
      return json({ mode: "quality-only", biometrics: false });
    }
    if (body.action === "claim")
      return json({
        job: await catalogue.rpc("event_claim_worker_job_v1", {
          p_event: id,
          p_worker: session.id,
          p_seconds: LEASE_SECONDS,
        }),
      });
    if (!["heartbeat", "finish", "fail"].includes(body.action))
      throw deliveryError("Only permitted quality-processing actions are available", 403);
    const jobId = uuid(body.jobId),
      lease = uuid(body.leaseToken);
    if (body.action === "heartbeat") {
      if (
        !(await catalogue.rpc("event_heartbeat_worker_job_v1", {
          p_event: id,
          p_worker: session.id,
          p_id: jobId,
          p_token: lease,
          p_seconds: LEASE_SECONDS,
        }))
      )
        throw deliveryError("Worker lease expired or event was archived", 409);
      return json({ heartbeat: true });
    }
    const result = body.action === "finish" ? safeMediaResult(body.result) : null;
    if (result && result.eventId !== id) throw deliveryError("Result is outside this event", 403);
    if (result) {
      const rows = await catalogue.request(
        "event_media_assets?" +
          new URLSearchParams({
            event_id: "eq." + id,
            id: "eq." + result.assetId,
            select: "id,sha256",
            limit: "1",
          }),
      );
      if (!rows[0] || rows[0].sha256 !== result.sha256)
        throw deliveryError("Analysis does not match the canonical original", 409);
    }
    const completed = await catalogue.rpc("event_finish_worker_job_v1", {
      p_event: id,
      p_worker: session.id,
      p_id: jobId,
      p_token: lease,
      p_ok: body.action === "finish",
      p_result: result,
    });
    if (!completed)
      throw deliveryError("Worker lease expired or result could not be committed", 409);
    return json({ completed });
  } catch (error) {
    return privateFailure(error);
  }
}
