import { assertOrigin, readLimitedJson, readLimitedFormData, json } from "../../_lib/security.js";
import { privateFailure } from "../../_lib/event-catalogue.js";
import {
  guestArchive,
  prepareArchivePermit,
  verifyArchivePermit,
} from "../../_lib/guest-archive.js";
export async function onRequestPost({ request, env }) {
  try {
    let ids;
    if (request.headers.get("Content-Type")?.startsWith("multipart/form-data")) {
      // Private pages use no-referrer, which makes native navigation Origin null.
      // A same-origin JSON request first mints a session/selection-bound CSRF permit.
      const origin = request.headers.get("Origin");
      if (origin && origin !== "null") assertOrigin(request);
      const form = await readLimitedFormData(request, 4096);
      ids = JSON.parse(String(form.get("assetIds") || "null"));
      await verifyArchivePermit(request, env, ids, form.get("permit"));
    } else {
      assertOrigin(request);
      const body = await readLimitedJson(request, 4096);
      ids = body.assetIds;
      if (body.prepare === true)
        return json({ permit: await prepareArchivePermit(request, env, ids) });
    }
    return await guestArchive(request, env, ids);
  } catch (error) {
    return privateFailure(error);
  }
}
