import {
  EventCatalogue,
  deliveryError,
  requirePrivateGallery,
  hashSecret,
  uuid,
} from "./event-catalogue.js";
import { cookieValue, privateHeaders, signature, verify } from "./event-galleries.js";
import { storageForLocation } from "./storage-connections.js";
export const GUEST_COOKIE = "__Host-rajmoti_guest";
export async function guestHash(request) {
  const token = cookieValue(request, GUEST_COOKIE);
  if (!/^[a-f0-9]{64}$/.test(token))
    throw deliveryError("Open the event invitation to continue.", 401);
  return hashSecret(token);
}
export async function guestContext(request, env, catalogue = new EventCatalogue(env)) {
  requirePrivateGallery(env);
  const hash = await guestHash(request);
  const context = await catalogue.rpc("event_guest_context_v2", {
    p_hash: hash,
    p_code: new URL(request.url).searchParams.get("event") || null,
  });
  if (!context) throw deliveryError("This guest session ended or the event is unavailable.", 403);
  return { hash, context, catalogue };
}
export async function listGuestMatches(request, env, catalogue = new EventCatalogue(env)) {
  const { hash, context } = await guestContext(request, env, catalogue);
  const parameters = new URL(request.url).searchParams;
  const raw = parameters.get("cursor");
  const search = parameters.get("search");
  if (search && !/^[a-f0-9]{64}$/.test(search)) throw deliveryError("Invalid search reference");
  const searchHash = search ? await hashSecret(search) : null;
  const cursorBinding = searchHash ? "." + searchHash : "";
  let after = null;
  if (raw) {
    if (raw.length > 240) throw deliveryError("Invalid gallery cursor");
    const parts = raw.split(".");
    if (
      parts.length !== 3 ||
      !/^\d+$/.test(parts[1]) ||
      Number(parts[1]) !== Number(context.access_version) ||
      !(await verify(
        env,
        "guest-cursor",
        hash + "." + context.event_id + "." + parts[0] + "." + parts[1] + cursorBinding,
        parts[2],
      ))
    )
      throw deliveryError("Gallery changed. Start again.", 409);
    after = uuid(parts[0]);
  }
  const result = await catalogue.rpc(
    searchHash ? "event_face_search_matches_v3" : "event_guest_matches_v2",
    {
      p_hash: hash,
      p_after: after,
      p_limit: 25,
      ...(searchHash ? { p_token: searchHash } : { p_version: context.access_version }),
    },
  );
  if (!result) throw deliveryError("This guest session ended.", 403);
  const items = result.items.slice(0, 24).map((a) => ({
    assetId: a.id,
    name: a.filename,
    bytes: a.bytes,
    previewUrl: "/api/guest/assets/" + a.id + "/preview",
    ...(context.downloads_enabled
      ? { downloadUrl: "/api/guest/assets/" + a.id + "/download" }
      : {}),
  }));
  let cursor = null;
  if (result.items.length > 24) {
    const last = items.at(-1).assetId,
      version = String(context.access_version);
    cursor =
      last +
      "." +
      version +
      "." +
      (await signature(
        env,
        "guest-cursor",
        hash + "." + context.event_id + "." + last + "." + version + cursorBinding,
      ));
  }
  return {
    event: {
      name: context.name,
      date: context.event_date,
      publicCode: context.public_code,
      downloadsEnabled: context.downloads_enabled,
    },
    items,
    cursor,
  };
}
export function downloadName(value) {
  const cleaned =
    String(value || "photograph")
      .normalize("NFC")
      .replace(/[\x00-\x1f\x7f/\\<>:"|?*]/g, "_")
      .replace(/^\.+/, "")
      .trim()
      .slice(0, 160) || "photograph";
  const ascii = cleaned.replace(/[^\x20-\x7e]/g, "_").replaceAll('"', "_");
  const encoded = encodeURIComponent(cleaned).replace(
    /['()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
export async function representationTag(asset, location, variant) {
  const value = JSON.stringify([
    asset.id,
    asset.event_id,
    asset.sha256,
    variant,
    location.provider,
    location.connection_id,
    location.file_id || location.object_id,
    location.provider_version,
    Number(location.bytes),
  ]);
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  );
  return '"' + Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("") + '"';
}
export function byteRange(value, size) {
  if (!value) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || !Number.isSafeInteger(size) || size < 1 || (!match[1] && !match[2]))
    throw deliveryError("Invalid byte range", 416);
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] ? (match[2] ? Math.min(size - 1, Number(match[2])) : size - 1) : size - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= size ||
    end < start ||
    (!match[1] && Number(match[2]) < 1)
  )
    throw deliveryError("Invalid byte range", 416);
  return { header: `bytes=${start}-${end}`, start, end };
}
export function guardedStream(
  upstream,
  recheck,
  abort,
  expectedBytes,
  { maxRechecks = 20, expiresAt = Infinity } = {},
) {
  const reader = upstream.getReader();
  let bytes = 0,
    lastCheck = 0,
    checked = false,
    transferred = 0,
    rechecks = 0;
  async function checkAccess() {
    if (rechecks >= maxRechecks)
      throw deliveryError(
        "Transfer check budget reached. Resume the authorized download from its confirmed byte range.",
        503,
      );
    await recheck();
    rechecks++;
    checked = true;
    bytes = 0;
    lastCheck = Date.now();
  }
  return new ReadableStream({
    async pull(controller) {
      try {
        if (!checked || bytes >= 1024 * 1024 || Date.now() - lastCheck >= 5000) await checkAccess();
        const next = await reader.read();
        if (next.done) {
          if (transferred !== expectedBytes)
            throw deliveryError("Provider transfer was incomplete.", 502);
          controller.close();
          reader.releaseLock();
          return;
        }
        // A stalled provider can cross the authorization window during reader.read().
        if (Date.now() - lastCheck >= 5000) await checkAccess();
        if (Date.now() >= expiresAt)
          throw deliveryError("Guest session expired during transfer.", 403);
        transferred += next.value.byteLength;
        if (transferred > expectedBytes)
          throw deliveryError("Provider transfer exceeds the authorized size.", 502);
        bytes += next.value.byteLength;
        controller.enqueue(next.value);
      } catch (error) {
        abort.abort();
        await reader.cancel().catch(() => {});
        controller.error(error);
      }
    },
    async cancel(reason) {
      abort.abort();
      await reader.cancel(reason);
    },
  });
}
export async function deliverGuestAsset(
  request,
  env,
  assetId,
  variant,
  { catalogue = new EventCatalogue(env), openStorage = storageForLocation } = {},
) {
  requirePrivateGallery(env);
  uuid(assetId);
  const hash = await guestHash(request);
  const authorize = () =>
    catalogue.rpc("event_guest_asset_v2", { p_hash: hash, p_asset: assetId, p_variant: variant });
  const authorized = await authorize();
  const expiresAt = Date.parse(authorized?.context?.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now())
    throw deliveryError("This photograph is unavailable for this guest.", 404);
  const { asset, location } = authorized;
  const etag = await representationTag(asset, location, variant);
  if (request.headers.has("If-Match") && request.headers.get("If-Match") !== etag)
    throw deliveryError("Photograph version changed. Restart this download.", 412);
  if (variant === "preview" && !["image/jpeg", "image/png", "image/webp"].includes(location.mime))
    throw deliveryError("A processed preview is not ready.", 404);
  const range =
    variant === "original" ? byteRange(request.headers.get("Range"), Number(location.bytes)) : null;
  const storage = await openStorage(env, catalogue, location),
    abort = new AbortController();
  const response = await storage.openRead(location, { range: range?.header, signal: abort.signal });
  if (!response.body || ![200, 206].includes(response.status)) {
    await response.body?.cancel();
    throw deliveryError(
      "Provider could not serve the requested bytes.",
      response.status === 416 ? 416 : 502,
    );
  }
  const headers = new Headers(privateHeaders);
  headers.set("ETag", etag);
  headers.set("X-Photo-Bytes", String(location.bytes));
  if (variant === "original") headers.set("Accept-Ranges", "bytes");
  headers.set(
    "Content-Type",
    variant === "preview"
      ? location.mime
      : ["image/jpeg", "image/png", "image/webp", "image/tiff"].includes(asset.mime)
        ? asset.mime
        : "application/octet-stream",
  );
  if (variant === "original") headers.set("Content-Disposition", downloadName(asset.filename));
  const expectedBytes =
    response.status === 206 && range ? range.end - range.start + 1 : Number(location.bytes);
  const length = response.headers.get("Content-Length");
  if (length && Number(length) !== expectedBytes) {
    abort.abort();
    await response.body.cancel();
    throw deliveryError("Provider returned an inconsistent transfer size.", 502);
  }
  if (length && /^\d+$/.test(length)) headers.set("Content-Length", length);
  if (response.status === 206) {
    const actual = response.headers.get("Content-Range");
    if (!range || actual !== `bytes ${range.start}-${range.end}/${location.bytes}`) {
      abort.abort();
      await response.body.cancel();
      throw deliveryError("Provider returned an inconsistent byte range.", 502);
    }
    headers.set("Content-Range", actual);
    headers.set("Accept-Ranges", "bytes");
  }
  headers.set(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  return new Response(
    guardedStream(
      response.body,
      async () => {
        if (!(await authorize())) throw deliveryError("Guest access ended during transfer.", 403);
      },
      abort,
      expectedBytes,
      { expiresAt },
    ),
    { status: response.status, headers },
  );
}
