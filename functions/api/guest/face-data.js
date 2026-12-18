import { assertOrigin, json } from "../../_lib/security.js";
import { deliveryError, privateFailure, publicCode } from "../../_lib/event-catalogue.js";
import { guestContext } from "../../_lib/guest-delivery.js";

export async function onRequestDelete({ request, env }) {
  try {
    assertOrigin(request);
    if (env.EVENT_FACE_PRIVACY_ENABLED !== "true") throw deliveryError("Unavailable", 404);
    const code = publicCode(new URL(request.url).searchParams.get("event"));
    const { hash, catalogue } = await guestContext(request, env);
    if (!(await catalogue.rpc("event_face_erase_v1", { p_hash: hash, p_code: code })))
      throw deliveryError("Guest access ended", 403);
    return json({ sessionResultsCleared: true, indexErasure: "awaiting_studio_review" });
  } catch (error) {
    return privateFailure(error);
  }
}
