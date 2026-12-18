import { json, readLimitedJson } from "../../_lib/security.js";
import {
  EventCatalogue,
  deliveryError,
  privateFailure,
  requirePrivateGallery,
  uuid,
} from "../../_lib/event-catalogue.js";
import { dispatchCloudProcessor } from "../../_lib/cloud-dispatch.js";
import { ensureCloudWorkerSession } from "../../_lib/event-worker.js";
import { constantTimeEqual } from "./cloud-worker.js";

// The scheduler has permission to wake eligible work only. It receives no job or media.
export async function onRequestPost({ request, env }) {
  try {
    requirePrivateGallery(env);
    const key = env.CLOUD_RECONCILE_SECRET;
    const bearer = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (
      !constantTimeEqual(bearer, key) ||
      key === env.CLOUD_PROCESSOR_SECRET ||
      key === env.SUPABASE_SERVICE_ROLE_KEY
    )
      throw deliveryError("Scheduler authentication failed", 401);
    const { eventId } = await readLimitedJson(request, 1024);
    const catalogue = new EventCatalogue(env);
    if (!(await catalogue.rpc("event_cloud_ready_v1", { p_event: uuid(eventId) })))
      return json({ dispatched: false });
    if (!env.CLOUD_PROCESSOR_URL || !env.CLOUD_PROCESSOR_SECRET)
      throw deliveryError("Cloud processor unavailable", 503);
    await ensureCloudWorkerSession(catalogue, eventId, env.CLOUD_PROCESSOR_SECRET);
    const dispatchState = await dispatchCloudProcessor(catalogue, env, eventId, {
      reason: "reconcile",
      timeoutMs: 65000,
    });
    return json({ dispatched: dispatchState === "dispatched", dispatchState });
  } catch (error) {
    return privateFailure(error);
  }
}
