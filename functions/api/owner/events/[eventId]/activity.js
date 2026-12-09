import { json } from "../../../../_lib/security.js";
import { ownerCatalogue, privateFailure, uuid } from "../../../../_lib/event-catalogue.js";
export async function onRequestGet({ request, env, params }) {
  try {
    const owner = await ownerCatalogue(request, env);
    return json({
      items: await owner.request(
        "event_delivery_audit?event_id=eq." +
          uuid(params.eventId) +
          "&select=id,action,created_at&order=created_at.desc&limit=100",
      ),
    });
  } catch (error) {
    return privateFailure(error);
  }
}
