import { deliverOwnerAsset } from "../../../../../../_lib/owner-media.js";
import { privateFailure } from "../../../../../../_lib/event-catalogue.js";
export async function onRequestGet({ request, env, params }) {
  try {
    return await deliverOwnerAsset(request, env, params.eventId, params.assetId, "original");
  } catch (error) {
    return privateFailure(error);
  }
}
