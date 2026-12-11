import { assertOrigin, json, readLimitedJson } from "../../../../../../_lib/security.js";
import { ownerCatalogue, privateFailure, uuid, randomSecret, hashSecret, deliveryError } from "../../../../../../_lib/event-catalogue.js";
export async function onRequestPost({ request, env, params }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    assertOrigin(request);
    const body = await readLimitedJson(request, 2048);
    const expiry = Date.parse(body.expiresAt);
    if (!Number.isFinite(expiry) || expiry <= Date.now() || expiry > Date.now() + 90 * 86400000) throw deliveryError("Choose an invitation expiry within 90 days.");
    const invitation = randomSecret();
    const sessionId = await catalogue.rpc("event_issue_collection_invitation_v3", { p_event: uuid(params.eventId), p_collection: uuid(params.collectionId), p_invite_hash: await hashSecret(invitation), p_expires: new Date(expiry).toISOString() });
    return json({ invitation, sessionId }, 201);
  } catch (error) { return privateFailure(error); }
}
