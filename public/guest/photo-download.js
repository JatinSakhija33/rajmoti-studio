export const PHOTO_CHUNK_BYTES = 512 * 1024;
const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
const MIN_CHUNK_BYTES = 64 * 1024;
let providerRetryUntil = 0;
const failure = (message, status) => Object.assign(Error(message), status ? { status } : {});
const number = (value) =>
  /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
const tag = (value) => (typeof value === "string" && /^"[^"\r\n]+"$/.test(value) ? value : null);
async function readBytes(response, length) {
  if (!response.body) throw failure("Empty photograph response.", 502);
  const reader = response.body.getReader(),
    bytes = new Uint8Array(length);
  let used = 0,
    complete = false;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) {
        complete = true;
        break;
      }
      if (used + next.value.byteLength > length) throw failure("Photo range length changed.", 502);
      bytes.set(next.value, used);
      used += next.value.byteLength;
    }
    if (used !== length) throw Error("Photo transfer interrupted.");
    return bytes;
  } finally {
    if (!complete) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
// Only bounded browser memory is used. Each backend request remains a private stream.
export async function downloadPrivatePhoto(url, options = {}) {
  const target = new URL(url, globalThis.location?.origin || "https://test.invalid");
  if (globalThis.location && target.origin !== globalThis.location.origin)
    throw failure("Use a private studio endpoint.", 400);
  if (
    !/^\/api\/(?:guest\/assets\/[^/]+|owner\/events\/[^/]+\/assets\/[^/]+)\/download$/.test(
      target.pathname,
    )
  )
    throw failure("Invalid photo endpoint.", 400);
  const maxBytes = options.maxBytes ?? MAX_PHOTO_BYTES;
  let total = options.expectedBytes ?? null;
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    maxBytes > MAX_PHOTO_BYTES ||
    (total !== null && (!Number.isSafeInteger(total) || total < 1 || total > maxBytes))
  )
    throw failure("Use ordinary Download for this larger photograph.", 413);
  let chunkBytes = options.chunkBytes ?? PHOTO_CHUNK_BYTES;
  if (
    !Number.isSafeInteger(chunkBytes) ||
    chunkBytes < MIN_CHUNK_BYTES ||
    chunkBytes > PHOTO_CHUNK_BYTES
  )
    throw failure("Invalid range size.", 400);
  const fetcher = options.fetcher || fetch,
    chunks = [];
  let offset = 0,
    etag = null,
    mime = null,
    requests = 0,
    retries = 0,
    failures = 0;
  while (total === null || offset < total) {
    if (options.signal?.aborted) throw new DOMException("Download cancelled", "AbortError");
    if (Date.now() < providerRetryUntil)
      throw failure("Provider busy. Retry after the indicated delay.", 429);
    const end =
      total === null ? offset + chunkBytes - 1 : Math.min(total - 1, offset + chunkBytes - 1);
    const controller = new AbortController(),
      cancel = () => controller.abort();
    options.signal?.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(cancel, 45000);
    let response;
    try {
      requests++;
      response = await fetcher(target.href, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Range: `bytes=${offset}-${end}`, ...(etag ? { "If-Match": etag } : {}) },
        signal: controller.signal,
      });
      if ([429, 503].includes(response.status)) {
        const wait = Math.min(3600, Math.max(5, Number(response.headers.get("Retry-After")) || 30));
        providerRetryUntil = Date.now() + wait * 1000;
        throw failure("Provider busy. Retry in " + wait + " seconds.", 429);
      }
      if (![200, 206].includes(response.status))
        throw failure(
          response.status === 412
            ? "Photograph changed. Refresh before downloading."
            : "Photo access ended or is unavailable.",
          response.status,
        );
      const type = (response.headers.get("Content-Type") || "").split(";")[0].toLowerCase();
      if (!["image/jpeg", "image/png", "image/webp"].includes(type) || (mime && mime !== type))
        throw failure("Photo type changed.", 502);
      mime = type;
      const nextTag = tag(response.headers.get("ETag"));
      if (etag && nextTag !== etag) throw failure("Photo version changed.", 412);
      if (response.status === 200) {
        const length = number(response.headers.get("Content-Length"));
        if (offset || !length || length > maxBytes || (total && total !== length))
          throw failure("Photo size could not be verified.", 502);
        const bytes = await readBytes(response, length);
        options.onProgress?.({ loaded: length, total: length, requests, retries });
        return {
          blob: new Blob([bytes], { type: mime }),
          etag: nextTag,
          requests,
          retries,
          bytes: length,
        };
      }
      if (!nextTag) throw failure("Stable photo version unavailable. Use ordinary Download.", 502);
      etag ||= nextTag;
      const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get("Content-Range") || "");
      const start = range ? number(range[1]) : null,
        last = range ? number(range[2]) : null,
        size = range ? number(range[3]) : null;
      const fullSize = response.headers.get("X-Photo-Bytes");
      if (
        start !== offset ||
        size === null ||
        size < 1 ||
        size > maxBytes ||
        (total && size !== total) ||
        last !== Math.min(end, size - 1) ||
        (fullSize && number(fullSize) !== size)
      )
        throw failure("Unexpected photo range.", 502);
      total = size;
      const count = last - start + 1,
        length = response.headers.get("Content-Length");
      if (length && number(length) !== count) throw failure("Range length changed.", 502);
      chunks.push(await readBytes(response, count));
      offset += count;
      failures = 0;
      options.onProgress?.({ loaded: offset, total, requests, retries });
    } catch (error) {
      await response?.body?.cancel().catch(() => {});
      if (options.signal?.aborted) throw new DOMException("Download cancelled", "AbortError");
      if (error.status || retries >= 3 || chunkBytes <= MIN_CHUNK_BYTES) throw error;
      failures++;
      retries++;
      chunkBytes = Math.max(MIN_CHUNK_BYTES, Math.floor(chunkBytes / 2));
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", cancel);
    }
  }
  return { blob: new Blob(chunks, { type: mime }), etag, requests, retries, bytes: total };
}
