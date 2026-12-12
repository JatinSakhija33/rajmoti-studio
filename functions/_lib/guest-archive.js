import { EventCatalogue, deliveryError, uuid } from "./event-catalogue.js";
import { guestContext, deliverGuestAsset } from "./guest-delivery.js";
import { privateHeaders, signature, verify } from "./event-galleries.js";
import { zipStream, validateZip } from "./event-zip.js";
function validateSelection(assetIds) {
  if (
    !Array.isArray(assetIds) ||
    !assetIds.length ||
    assetIds.length > 5 ||
    new Set(assetIds).size !== assetIds.length
  )
    throw deliveryError("Choose one to five photographs for this download.");
  assetIds.forEach(uuid);
}
function permitMessage(hash, context, assetIds, expiry) {
  return [hash, context.event_id, context.access_version, assetIds.join(","), expiry].join(".");
}
export async function prepareArchivePermit(
  request,
  env,
  assetIds,
  catalogue = new EventCatalogue(env),
) {
  validateSelection(assetIds);
  const { hash, context } = await guestContext(request, env, catalogue);
  if (!context.downloads_enabled)
    throw deliveryError("Downloads are disabled for this gallery.", 403);
  const expires = Math.floor(Date.now() / 1000) + 60;
  return (
    expires +
    "." +
    (await signature(env, "guest-archive-form", permitMessage(hash, context, assetIds, expires)))
  );
}
export async function verifyArchivePermit(
  request,
  env,
  assetIds,
  permit,
  catalogue = new EventCatalogue(env),
) {
  validateSelection(assetIds);
  const parts = typeof permit === "string" && permit.length < 160 ? permit.split(".") : [];
  const expires = Number(parts[0]),
    now = Math.floor(Date.now() / 1000);
  if (parts.length !== 2 || !/^\d{10}$/.test(parts[0]) || expires <= now || expires > now + 60)
    throw deliveryError("Prepare this download again.", 403);
  const { hash, context } = await guestContext(request, env, catalogue);
  if (
    !(await verify(
      env,
      "guest-archive-form",
      permitMessage(hash, context, assetIds, expires),
      parts[1],
    ))
  )
    throw deliveryError("Download selection or session changed.", 403);
}
export async function guestArchive(
  request,
  env,
  assetIds,
  { catalogue = new EventCatalogue(env), openStorage } = {},
) {
  validateSelection(assetIds);
  const { hash, context } = await guestContext(request, env, catalogue);
  if (!context.downloads_enabled)
    throw deliveryError("Downloads are disabled for this gallery.", 403);
  const photos = [];
  for (const id of assetIds) {
    const entry = await catalogue.rpc("event_guest_asset_v2", {
      p_hash: hash,
      p_asset: id,
      p_variant: "original",
    });
    if (!entry) throw deliveryError("A selected photograph is unavailable.", 404);
    photos.push({ id, name: entry.asset.filename, bytes: Number(entry.asset.bytes) });
  }
  validateZip(photos);
  const mediaRequest = new Request(request.url, {
    headers: { Cookie: request.headers.get("Cookie") || "" },
  });
  const body = zipStream(photos, async (photo) => {
    const response = await deliverGuestAsset(mediaRequest, env, photo.id, "original", {
      catalogue,
      ...(openStorage ? { openStorage } : {}),
    });
    return { size: photo.bytes, body: response.body };
  });
  return new Response(body, {
    headers: {
      ...privateHeaders,
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="rajmoti-selected-photos.zip"',
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}
