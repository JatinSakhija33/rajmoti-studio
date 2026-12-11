import { json } from "../../../../../../_lib/security.js";
import { ownerCatalogue, privateFailure, uuid } from "../../../../../../_lib/event-catalogue.js";
import { collectionPage } from "../../../../../../_lib/event-collections.js";
export async function onRequestGet({ request, env, params }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    const page = collectionPage(new URL(request.url).searchParams);
    return json(await catalogue.rpc("event_asset_collections_v3", { p_event: uuid(params.eventId), p_asset: uuid(params.assetId), p_after: page.after, p_limit: page.limit }));
  } catch (error) { return privateFailure(error); }
}
