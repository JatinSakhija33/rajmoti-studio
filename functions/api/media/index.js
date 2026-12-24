import { assertOrigin, failure, json, readLimitedJson, requireOwner } from "../../_lib/security.js";
import { MEDIA_KEY, mediaLimit, newMediaKey } from "../../_lib/media.js";

// Studio-admin only. Visitors read files from /media/<key>.
const notBound = () => json({ error: "The MEDIA storage binding is not configured", setup: true }, 503);
const problem = (error) =>
  failure(error?.status ? error.message : "Media storage request failed. Existing files were not changed.", error?.status || 500);

export async function onRequestGet({ request, env }) {
  try {
    await requireOwner(request, env);
    if (!env.MEDIA) return json({ bound: false });
    if (!new URL(request.url).searchParams.has("usage")) return json({ bound: true });
    let cursor, bytes = 0, files = 0, pages = 0;
    do {
      const page = await env.MEDIA.list({ cursor, limit: 1000 });
      for (const object of page.objects) bytes += object.size;
      files += page.objects.length;
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor && ++pages < 40);
    return json({ bound: true, bytes, files, partial: Boolean(cursor) });
  } catch (error) {
    return problem(error);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    await requireOwner(request, env);
    assertOrigin(request);
    if (!env.MEDIA) return notBound();
    const type = request.headers.get("Content-Type") || "";
    const limit = mediaLimit(type);
    const declared = Number(request.headers.get("Content-Length"));
    if (!declared) return failure("Upload size is required", 411);
    if (declared > limit) return failure("File is too large", 413);
    const bytes = await request.arrayBuffer();
    const key = newMediaKey(bytes, type);
    await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type } });
    return json({ key, bytes: bytes.byteLength }, 201);
  } catch (error) {
    return problem(error);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    await requireOwner(request, env);
    assertOrigin(request);
    if (!env.MEDIA) return notBound();
    const { keys } = await readLimitedJson(request, 64 * 1024);
    if (!Array.isArray(keys) || !keys.length || keys.length > 1000 || !keys.every((key) => typeof key === "string" && MEDIA_KEY.test(key)))
      return failure("Invalid media list", 400);
    await env.MEDIA.delete(keys);
    return json({ deleted: keys.length });
  } catch (error) {
    return problem(error);
  }
}
