import { assertOrigin, json, readLimitedJson } from "../../_lib/security.js";
import {
  ownerCatalogue,
  EventCatalogue,
  privateFailure,
  randomSecret,
  hashSecret,
  uuid,
  deliveryError,
} from "../../_lib/event-catalogue.js";
import {
  storageForLocation,
  oauthConfiguration,
  sealTokens,
} from "../../_lib/storage-connections.js";
export async function onRequestGet({ request, env }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    const connections = await catalogue.request(
      "storage_connections?select=id,provider,account_id,display_name,capabilities,status,last_checked_at,last_success_at&order=display_name.asc,id.asc",
    );
    return json({ connections, r2Optional: true });
  } catch (error) {
    return privateFailure(error);
  }
}
export async function onRequestPost({ request, env }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    assertOrigin(request);
    const body = await readLimitedJson(request, 2048),
      origin = new URL(request.url).origin;
    if (body.action === "test") {
      const service = new EventCatalogue(env),
        connection = await service.connection(uuid(body.connectionId));
      const storage = await storageForLocation(env, service, {
        provider: connection.provider,
        connection_id: connection.id,
      });
      const checkedAt = new Date().toISOString();
      try {
        const health = await storage.healthCheck(connection.root_id);
        const quota = normalizedQuota(connection.provider, health.quota);
        await service.request("storage_connections?id=eq." + connection.id, "PATCH", {
          last_checked_at: checkedAt,
          last_success_at: checkedAt,
        });
        return json({
          id: connection.id,
          provider: connection.provider,
          status: "connected",
          checkedAt,
          health: {
            privateRoot: health.privateRoot === true,
            writable: health.writable === true ? true : null,
          },
          quota,
          r2Optional: true,
        });
      } catch (error) {
        await service
          .request("storage_connections?id=eq." + connection.id, "PATCH", {
            last_checked_at: checkedAt,
            ...(error.status === 401 ? { status: "reconnect_required" } : {}),
          })
          .catch(() => {});
        throw error;
      }
    }
    const config = oauthConfiguration(env, body.provider, origin);
    if (body.action !== "connect") throw deliveryError("Unknown storage action.");
    const state = randomSecret(),
      verifier = randomSecret(),
      stateHash = await hashSecret(state);
    const envelope = await sealTokens(env, "oauth:" + body.provider + ":" + stateHash, {
      verifier,
    });
    await catalogue.rpc("event_start_oauth_v2", {
      p_hash: stateHash,
      p_provider: body.provider,
      p_origin: origin,
      p_verifier: envelope,
    });
    const digest = new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
    );
    const challenge = btoa(String.fromCharCode(...digest))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
    const url = new URL(config.authorizeUrl);
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: "code",
      scope: config.scope,
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
      ...(body.provider === "drive" ? { access_type: "offline", prompt: "consent" } : {}),
    }).toString();
    const response = json({ url: url.href });
    response.headers.set(
      "Set-Cookie",
      `__Host-rajmoti_storage_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    );
    return response;
  } catch (error) {
    return privateFailure(error);
  }
}

export function normalizedQuota(provider, quota) {
  const number = (value) =>
    value !== undefined &&
    value !== null &&
    /^\d+$/.test(String(value)) &&
    Number.isSafeInteger(Number(value))
      ? Number(value)
      : null;
  const totalBytes = number(provider === "drive" ? quota?.limit : quota?.total);
  const usedBytes = number(provider === "drive" ? quota?.usage : quota?.used);
  const remaining = number(quota?.remaining);
  const remainingBytes =
    remaining !== null
      ? remaining
      : totalBytes !== null && usedBytes !== null
        ? Math.max(0, totalBytes - usedBytes)
        : null;
  return {
    totalBytes,
    usedBytes,
    remainingBytes,
    state:
      remainingBytes === 0
        ? "full"
        : typeof quota?.state === "string"
          ? quota.state
          : totalBytes === null
            ? "unknown"
            : "normal",
  };
}
