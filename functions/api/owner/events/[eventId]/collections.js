import { assertOrigin, json, readLimitedJson } from "../../../../_lib/security.js";
import { ownerCatalogue, privateFailure, uuid } from "../../../../_lib/event-catalogue.js";
import { collectionPage, collectionName } from "../../../../_lib/event-collections.js";
export async function onRequestGet({ request, env, params }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    const page = collectionPage(new URL(request.url).searchParams);
    return json(await catalogue.rpc("event_collections_page_v3", { p_event: uuid(params.eventId), p_after: page.after, p_limit: page.limit }));
  } catch (error) { return privateFailure(error); }
}
export async function onRequestPost({ request, env, params }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    assertOrigin(request);
    const body = await readLimitedJson(request, 2048);
    return json(await catalogue.rpc("event_create_collection_v3", { p_event: uuid(params.eventId), p_name: collectionName(body.name), p_customer: body.customerId ? uuid(body.customerId) : null, p_request: uuid(body.requestId) }), 201);
  } catch (error) { return privateFailure(error); }
}
