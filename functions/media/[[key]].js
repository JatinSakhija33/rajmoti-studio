import { MEDIA_KEY, parseRange } from "../_lib/media.js";

const plain = (message, status, headers) =>
  new Response(message, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** Public read of website media. Keys are immutable, so browsers may cache for a year. */
export async function onRequest({ request, env, params }) {
  if (request.method !== "GET" && request.method !== "HEAD") return plain("Method not allowed", 405, { Allow: "GET, HEAD" });
  const key = [params.key].flat().join("/");
  if (!MEDIA_KEY.test(key)) return plain("Not found", 404);
  if (!env.MEDIA) return plain("Media storage is not configured", 503);

  const range = request.headers.get("Range");
  const info = range || request.method === "HEAD" ? await env.MEDIA.head(key) : null;
  const part = info && range ? parseRange(range, info.size) : null;
  if (part === false) return plain("Range not satisfiable", 416, { "Content-Range": `bytes */${info.size}` });
  const object = request.method === "HEAD" ? info : await env.MEDIA.get(key, part ? { range: part } : undefined);
  if (!object) return plain("Not found", 404);

  const headers = new Headers({
    "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    ETag: object.httpEtag,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
  });
  if (request.headers.get("If-None-Match") === object.httpEtag) return new Response(null, { status: 304, headers });
  if (part) headers.set("Content-Range", `bytes ${part.offset}-${part.offset + part.length - 1}/${object.size}`);
  headers.set("Content-Length", String(part ? part.length : object.size));
  return new Response(request.method === "HEAD" ? null : object.body, { status: part ? 206 : 200, headers });
}
