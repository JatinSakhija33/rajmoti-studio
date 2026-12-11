import { assertOrigin, json, readLimitedJson } from "../../_lib/security.js";
import { privateFailure } from "../../_lib/event-catalogue.js";
import { searchGuestFaces } from "../../_lib/face-search.js";
export async function onRequestPost({ request, env }) {
  try {
    assertOrigin(request);
    const body = await readLimitedJson(request, 32000);
    return json(await searchGuestFaces(request, env, body));
  } catch (error) {
    return privateFailure(error);
  }
}
