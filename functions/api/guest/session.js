import { json, assertOrigin, readLimitedJson } from "../../_lib/security.js";
import {
  EventCatalogue,
  requirePrivateGallery,
  privateFailure,
  deliveryError,
  publicCode,
  randomSecret,
  hashSecret,
} from "../../_lib/event-catalogue.js";
import { GUEST_COOKIE } from "../../_lib/guest-delivery.js";
export async function onRequestPost({ request, env }) {
  try {
    requirePrivateGallery(env);
    assertOrigin(request);
    const body = await readLimitedJson(request, 1024),
      code = publicCode(body.event);
    if (typeof body.invitation !== "string" || !/^[a-f0-9]{64}$/.test(body.invitation))
      throw deliveryError("Enter the organizer invitation code.");
    const session = randomSecret(),
      catalogue = new EventCatalogue(env);
    const accepted = await catalogue.rpc("event_redeem_invitation_v2", {
      p_code: code,
      p_invite_hash: await hashSecret(body.invitation),
      p_session_hash: await hashSecret(session),
    });
    if (!accepted) throw deliveryError("This invitation is invalid, expired or already used.", 403);
    const response = json({ ok: true });
    response.headers.set(
      "Set-Cookie",
      `${GUEST_COOKIE}=${session}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600`,
    );
    return response;
  } catch (error) {
    return privateFailure(error);
  }
}
