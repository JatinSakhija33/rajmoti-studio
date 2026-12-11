import { assertOrigin, json, readLimitedJson } from "../../../../_lib/security.js";
import {
  privateFailure,
  randomSecret,
  hashSecret,
  uuid,
  deliveryError,
} from "../../../../_lib/event-catalogue.js";
import { ownerEvent, WORKER_PROTOCOL } from "../../../../_lib/event-worker.js";
export async function onRequestGet({ request, env, params }) {
  try {
    const { event, catalogue } = await ownerEvent(request, env, params.eventId);
    const status = await catalogue.rpc("event_worker_status_v1", { p_event: event.id });
    const sessions = await catalogue.request(
      "event_worker_sessions?" +
        new URLSearchParams({
          event_id: "eq." + event.id,
          select: "last_seen_at,expires_at,revoked_at,completed_at",
          order: "created_at.desc,id.desc",
          limit: "1",
        }),
    );
    const session = sessions[0],
      expired = session && Date.parse(session.expires_at) <= Date.now();
    return json({
      mode: "quality-only",
      biometrics: false,
      cloudProcessorConfigured: Boolean(env.CLOUD_PROCESSOR_URL && env.CLOUD_PROCESSOR_SECRET),
      processing: status.processing,
      worker: {
        connected: Boolean(
          session &&
          !session.revoked_at &&
          !expired &&
          Date.parse(session.last_seen_at) > Date.now() - 90000,
        ),
        state: !session
          ? "unconnected"
          : session.completed_at
            ? "completed"
            : session.revoked_at
              ? "revoked"
              : expired
                ? "expired"
                : session.last_seen_at
                  ? "running"
                  : "paired",
        lastSeen: session?.last_seen_at || null,
        expiresAt: session?.expires_at || null,
      },
    });
  } catch (error) {
    return privateFailure(error);
  }
}
export async function onRequestPost({ request, env, params }) {
  try {
    const { event, catalogue } = await ownerEvent(request, env, params.eventId);
    assertOrigin(request);
    const body = await readLimitedJson(request, 2048);
    if (body.action === "revoke") {
      await catalogue.request(
        "event_worker_sessions?" +
          new URLSearchParams({ event_id: "eq." + event.id, revoked_at: "is.null" }),
        "PATCH",
        { revoked_at: new Date().toISOString() },
      );
      return json({ revoked: true });
    }
    if (!["pair", "enqueue", "retry", "dispatch_cloud"].includes(body.action) || event.lifecycle === "archived")
      throw deliveryError("Restore the event before starting local processing", 409);
    if (body.action === "dispatch_cloud") {
      if (!env.CLOUD_PROCESSOR_URL || !env.CLOUD_PROCESSOR_SECRET)
        throw deliveryError("Serverless cloud processor is not configured yet.", 503);
      const target = new URL(env.CLOUD_PROCESSOR_URL);
      if (target.protocol !== "https:")
        throw deliveryError("Cloud processor must use HTTPS.", 503);
      const queued = await catalogue.rpc("event_enqueue_quality_v1", {
        p_event: event.id,
        p_limit: 500,
      });
      const res = await fetch(target.origin + "/process-event", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.CLOUD_PROCESSOR_SECRET,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ eventId: event.id, reason: "manual_dispatch", biometrics: false }),
      });
      if (!res.ok) throw deliveryError("Cloud processor returned HTTP " + res.status, 502);
      return json({ dispatched: true, queued, biometrics: false });
    }
    if (body.action === "retry")
      return json({
        queued: await catalogue.rpc("event_retry_quality_v1", { p_event: event.id, p_limit: 500 }),
      });
    if (body.action === "enqueue")
      return json({
        queued: await catalogue.rpc("event_enqueue_quality_v1", {
          p_event: event.id,
          p_limit: 500,
        }),
      });
    const auth = await fetch(
      (env.SUPABASE_URL || env.VITE_SUPABASE_URL).replace(/\/$/, "") + "/auth/v1/user",
      {
        headers: {
          apikey: env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: request.headers.get("Authorization"),
        },
        redirect: "error",
      },
    );
    if (!auth.ok) throw deliveryError("Sign in again before pairing", 401);
    const user = await auth.json(),
      ownerId = uuid(user.id),
      token = randomSecret(),
      expiresAt = new Date(Date.now() + 30 * 60000).toISOString();
    await catalogue.request(
      "event_worker_sessions?" +
        new URLSearchParams({ event_id: "eq." + event.id, revoked_at: "is.null" }),
      "PATCH",
      { revoked_at: new Date().toISOString() },
    );
    await catalogue.request("event_worker_sessions", "POST", {
      event_id: event.id,
      owner_id: ownerId,
      token_hash: await hashSecret(token),
      mode: "quality-only",
      expires_at: expiresAt,
    });
    await catalogue.rpc("event_enqueue_quality_v1", { p_event: event.id, p_limit: 500 });
    return json(
      {
        version: WORKER_PROTOCOL,
        eventId: event.id,
        endpoint: new URL(request.url).origin + "/api/studio/worker",
        token,
        expiresAt,
        mode: "quality-only",
        biometrics: false,
      },
      201,
    );
  } catch (error) {
    return privateFailure(error);
  }
}
