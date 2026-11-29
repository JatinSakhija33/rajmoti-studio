import { catalogueStore, readCatalogue, saveCatalogueProduct } from "../../_lib/catalogue-prices.js";
import { assertOrigin, failure, json, requireOwner } from "../../_lib/security.js";

export async function onRequestGet({ env, request }) {
  try {
    await requireOwner(request, env);
    const store = catalogueStore(env);
    return json({ configured: Boolean(store), ...(await readCatalogue(store)) });
  } catch (error) {
    return failure(error?.status ? error.message : "Catalogue could not be loaded", error?.status || 503);
  }
}

export async function onRequestPost({ env, request }) {
  try {
    assertOrigin(request);
  } catch {
    return failure("Request origin does not match website", 403);
  }
  try {
    const actor = await requireOwner(request, env);
    const store = catalogueStore(env);
    if (!store) return failure("Private catalogue storage is not configured", 503);
    if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") {
      return failure("Send the product changes as JSON", 415);
    }
    const reader = request.body?.getReader();
    if (!reader) return failure("Product details are required", 400);
    const decoder = new TextDecoder();
    let body = "";
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 128000) {
        await reader.cancel();
        return failure("The product update is too large", 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    const result = await saveCatalogueProduct(store, JSON.parse(body + decoder.decode()), actor);
    if (result.invalid) return failure("Check the product name, description, options, image URL and unique variant codes.", 400);
    if (result.conflict) return failure("The catalogue changed in another session. Reload before saving.", 409);
    return json({ configured: true, ...result.saved });
  } catch (error) {
    if (error instanceof SyntaxError) return failure("Invalid product update", 400);
    return failure(error?.status ? error.message : "Product changes could not be saved", error?.status || 500);
  }
}