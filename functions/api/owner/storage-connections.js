import { assertOrigin, json, readLimitedJson } from "../../_lib/security.js";
import {
  ownerCatalogue,
  privateFailure,
  randomSecret,
  hashSecret,
  uuid,
  deliveryError,
} from "../../_lib/event-catalogue.js";
import { oauthConfiguration, sealTokens } from "../../_lib/storage-connections.js";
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
