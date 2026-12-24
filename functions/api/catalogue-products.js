import { catalogueStore } from "../_lib/catalogue-prices.js";
import { applyCatalogueChange, productsKey, readPublished } from "../_lib/catalogue-products.js";
import { assertOrigin, failure, json, readLimitedJson, requireOwner } from "../_lib/security.js";

export async function onRequestGet({ env }) {
  const store = catalogueStore(env);
  try {
    return json({ configured: Boolean(store), ...(await readPublished(store)) });
  } catch {
    return failure("The catalogue is temporarily unavailable", 503);
  }
}

export async function onRequestPost({ env, request }) {
  try {
    assertOrigin(request);
    await requireOwner(request, env);
    const store = catalogueStore(env);
    if (!store) return failure("Catalogue storage is not configured", 503);
    const input = await readLimitedJson(request, 65536);
    const current = await readPublished(store);
    const stale = "The catalogue changed in another session. Reload before publishing.";
    if (input.revision !== current.revision) return failure(stale, 409);
    const { next, error } = applyCatalogueChange(current, input);
    if (error) return failure(error, 400);
    const onlyIf = new Headers(current.revision ? { "If-Match": current.revision } : { "If-None-Match": "*" });
    const saved = await store.put(productsKey, JSON.stringify(next), { onlyIf });
    if (!saved) return failure(stale, 409);
    return json({ configured: true, revision: saved.httpEtag, ...next });
  } catch (error) {
    return failure(error?.status ? error.message : "Could not publish the product", error?.status || 500);
  }
}
