import { assertOrigin, json, readLimitedJson } from "../../../../../../_lib/security.js";
import { ownerCatalogue, privateFailure, uuid, deliveryError } from "../../../../../../_lib/event-catalogue.js";
export async function onRequestPost({ request, env, params }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    assertOrigin(request);
    const body = await readLimitedJson(request, 2048);
    const expiry = Date.parse(body.expiresAt);
    if (body.approved !== true || !Number.isFinite(expiry) || expiry <= Date.now() || expiry > Date.now() + 90 * 86400000) throw deliveryError("Approve this collection and choose an expiry within 90 days.");
    return json(await catalogue.rpc("event_publish_collection_v3", { p_event: uuid(params.eventId), p_collection: uuid(params.collectionId), p_expires: new Date(expiry).toISOString(), p_downloads: body.downloadsEnabled === true }));
  } catch (error) { return privateFailure(error); }
}
