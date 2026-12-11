import { json } from "../../_lib/security.js";
import { privateFailure } from "../../_lib/event-catalogue.js";
import { listGuestMatches } from "../../_lib/guest-delivery.js";
export async function onRequestGet({ request, env }) {
  try {
    return json(await listGuestMatches(request, env));
  } catch (error) {
    return privateFailure(error);
  }
}
