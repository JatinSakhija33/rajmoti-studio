import { ownerCatalogue, EventCatalogue, uuid, deliveryError } from "./event-catalogue.js";
import { privateHeaders } from "./event-galleries.js";
import { byteRange, downloadName, guardedStream, representationTag } from "./guest-delivery.js";
import { storageForLocation } from "./storage-connections.js";

export async function deliverOwnerAsset(
  request,
  env,
  eventId,
  assetId,
  variant,
  {
    authorizeOwner = ownerCatalogue,
    catalogue = new EventCatalogue(env),
    openStorage = storageForLocation,
  } = {},
) {
  uuid(eventId);
  uuid(assetId);
  const owner = await authorizeOwner(request, env);
  const asset = (
    await owner.request(
      "event_media_assets?" +
        new URLSearchParams({
          event_id: "eq." + eventId,
          id: "eq." + assetId,
          select: "id,event_id,sha256,filename,mime,bytes,ingestion_state",
          limit: "1",
        }),
    )
  )[0];
  if (!asset || asset.ingestion_state !== "ready")
    throw deliveryError("This photograph does not belong to the selected event.", 404);
  let derivative = null;
  if (variant === "preview") {
    derivative = (
      await catalogue.request(
        "event_media_derivatives?" +
          new URLSearchParams({
            event_id: "eq." + eventId,
            asset_id: "eq." + assetId,
            kind: "eq.thumbnail",
            select: "id,mime,bytes",
            order: "id.desc",
            limit: "1",
          }),
      )
    )[0];
    if (!derivative) throw deliveryError("A processed private preview is not ready.", 404);
  } else if (variant !== "original") throw deliveryError("Invalid photo representation.");
  const location = (
    await catalogue.request(
      "event_asset_locations?" +
        new URLSearchParams({
          event_id: "eq." + eventId,
          asset_id: "eq." + assetId,
          derivative_id: derivative ? "eq." + derivative.id : "is.null",
          availability: "eq.verified",
          verification_method: "eq.readback_sha256",
          select: "provider,object_id,connection_id,provider_version,verified_at",
          order: "verified_at.desc",
          limit: "1",
        }),
    )
  )[0];
  if (!location?.verified_at || !location.connection_id)
    throw deliveryError("The private provider copy is not verified.", 404);
  const bytes = Number(derivative?.bytes || asset.bytes),
    mime = derivative?.mime || asset.mime;
  if (
    !Number.isSafeInteger(bytes) ||
    bytes < 1 ||
    !["image/jpeg", "image/png", "image/webp", "image/tiff"].includes(mime)
  )
    throw deliveryError("This photograph has invalid media metadata.", 409);
  const range = variant === "original" ? byteRange(request.headers.get("Range"), bytes) : null;
  const stored = { ...location, file_id: location.object_id, bytes };
  const etag = await representationTag(asset, stored, variant);
  if (request.headers.has("If-Match") && request.headers.get("If-Match") !== etag)
    throw deliveryError("Photograph version changed. Restart this download.", 412);
  const storage = await openStorage(env, catalogue, stored),
    abort = new AbortController();
  const response = await storage.openRead(stored, { range: range?.header, signal: abort.signal });
  if (!response.body || ![200, 206].includes(response.status)) {
    await response.body?.cancel();
    throw deliveryError(
      "Provider could not serve these photograph bytes.",
      response.status === 416 ? 416 : 502,
    );
  }
  const expected = response.status === 206 && range ? range.end - range.start + 1 : bytes;
  const length = response.headers.get("Content-Length");
  if (
    (length && Number(length) !== expected) ||
    (response.status === 206 &&
      (!range ||
        response.headers.get("Content-Range") !== `bytes ${range.start}-${range.end}/${bytes}`))
  ) {
    await response.body.cancel();
    throw deliveryError("Provider transfer does not match the private photograph.", 502);
  }
  const headers = new Headers({
    ...privateHeaders,
    "Content-Type": mime,
    "Content-Length": String(expected),
    "Content-Disposition": variant === "original" ? downloadName(asset.filename) : "inline",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  });
  headers.set("ETag", etag);
  headers.set("X-Photo-Bytes", String(bytes));
  if (variant === "original") headers.set("Accept-Ranges", "bytes");
  if (response.status === 206) {
    headers.set("Content-Range", response.headers.get("Content-Range"));
    headers.set("Accept-Ranges", "bytes");
  }
  return new Response(
    guardedStream(
      response.body,
      async () => {
        await authorizeOwner(request, env);
      },
      abort,
      expected,
      { maxRechecks: 8 },
    ),
    { status: response.status, headers },
  );
}
