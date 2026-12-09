import { privateFailure } from "../../../../_lib/event-catalogue.js";
import { deliverGuestAsset } from "../../../../_lib/guest-delivery.js";
export async function onRequestGet({ request, env, params }) {
  try {
    return await deliverGuestAsset(request, env, params.assetId, "original");
  } catch (error) {
    return privateFailure(error);
  }
}
