import { assertOrigin, json, readLimitedJson } from "../../../../../../_lib/security.js";
import { ownerCatalogue, privateFailure, uuid, deliveryError } from "../../../../../../_lib/event-catalogue.js";
import { collectionPage, associationBatch } from "../../../../../../_lib/event-collections.js";
export async function onRequestGet({ request, env, params }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    const page = collectionPage(new URL(request.url).searchParams);
    return json(await catalogue.rpc("event_collection_page_v3", { p_event: uuid(params.eventId), p_collection: uuid(params.collectionId), p_after: page.after, p_limit: page.limit }));
  } catch (error) { return privateFailure(error); }
}
export async function onRequestPost({ request, env, params }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    assertOrigin(request);
    const body = await readLimitedJson(request, 25000);
    if (!["add", "remove"].includes(body.action) || !Number.isSafeInteger(body.version) || body.version < 1) throw deliveryError("Choose an association action and current version.");
    return json(await catalogue.rpc("event_set_collection_assets_v3", { p_event: uuid(params.eventId), p_collection: uuid(params.collectionId), p_assets: associationBatch(body.assetIds), p_action: body.action, p_approved: body.approved === true, p_version: body.version }));
  } catch (error) { return privateFailure(error); }
}
