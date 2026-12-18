import { inspectSharedVariant, finishSharedVariant } from "./shared-storage-uploads.js";
import { ownerCatalogue, EventCatalogue, uuid, deliveryError } from "./event-catalogue.js";
import { storageForLocation, openTokens, sealTokens } from "./storage-connections.js";
import { verifyReadback } from "./provider-ingest.js";
import { imageInfo } from "./image-validation.js";
import { assertPrivateWebPPreview } from "./webp-preview.js";
import { prepareJpegPreview } from "./image-preview.js";
import { sha256 } from "@noble/hashes/sha2.js";
const digest = (bytes) =>
  Array.from(sha256(bytes), (v) => v.toString(16).padStart(2, "0")).join("");
export async function ownerUpload(request, env, eventId, uploadId) {
  const owner = await ownerCatalogue(request, env),
    catalogue = new EventCatalogue(env);
  uuid(eventId);
  uuid(uploadId);
  const project = (
    await owner.request("event_projects?id=eq." + eventId + "&select=id,lifecycle")
  )[0];
  if (!project) throw deliveryError("Event unavailable.", 404);
  const session = (
    await catalogue.request(
      "upload_sessions?id=eq." + uploadId + "&event_id=eq." + eventId + "&select=*",
    )
  )[0];
  if (!session) throw deliveryError("Upload unavailable.", 404);
  if (session.state !== "committed" && Date.parse(session.expires_at) <= Date.now())
    throw deliveryError("Upload expired. Start a new upload.", 410);
  const connection = await catalogue.connection(session.connection_id);
  const storage = await storageForLocation(env, catalogue, {
    provider: connection.provider,
    connection_id: session.connection_id,
  });
  return { owner, catalogue, session, storage, archived: project.lifecycle === "archived" };
}
export async function withUploadLease(upload, env, action) {
  const { catalogue, session } = upload;
  const lease = await catalogue.rpc("event_claim_upload_v2", { p_id: session.id });
  if (!lease) throw deliveryError("This upload is being processed. Retry shortly.", 409);
  const transfer = session.provider_state
    ? await openTokens(env, "upload:" + session.id, session.provider_state)
    : {};
  const checkpoint = async (fields) => {
    const changed = await catalogue.request(
      "upload_sessions?id=eq." +
        session.id +
        "&lease_token=eq." +
        lease +
        "&lease_until=gt." +
        encodeURIComponent(new Date().toISOString()),
      "PATCH",
      fields,
      "return=representation",
    );
    if (changed.length !== 1) throw deliveryError("Upload lease changed. Retry.", 409);
  };
  const save = async () =>
    checkpoint({
      state: "transferring",
      provider_state: await sealTokens(env, "upload:" + session.id, transfer),
    });
  try {
    return await action({ transfer, checkpoint, save, lease });
  } finally {
    await catalogue
      .rpc("event_release_upload_v2", { p_id: session.id, p_token: lease })
      .catch(() => {});
  }
}
function variantDetails(session, variant) {
  if (session.upload_kind === "index") {
    if (variant !== "index") throw deliveryError("Use the index upload variant");
    return {
      bytes: Number(session.expected_bytes),
      mime: "application/octet-stream",
      hash: session.expected_sha256,
      extension: ".bin",
    };
  }

  if (variant === "original")
    return {
      bytes: Number(session.expected_bytes),
      mime: session.mime,
      hash: session.expected_sha256,
      extension: { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" }[session.mime],
    };
  if (variant === "preview")
    return {
      bytes: Number(session.preview_bytes),
      mime: session.preview_mime || "image/jpeg",
      hash: session.preview_sha256,
      extension: session.preview_mime === "image/webp" ? ".webp" : ".jpg",
    };
  throw deliveryError("Invalid upload variant");
}
export async function inspectVariant(upload, variant, state, save, initialize = true) {
  const { storage, session, catalogue } = upload,
    details = variantDetails(session, variant);
  if (upload.archived) initialize = false;
  if (session.use_shared_objects && variant !== "index")
    return inspectSharedVariant(
      upload,
      upload.catalogue.env,
      variant,
      details,
      initialize && !upload.archived,
    );
  const root = (
    await catalogue.request(
      "event_storage_roots?event_id=eq." +
        session.event_id +
        "&connection_id=eq." +
        session.connection_id +
        "&setup_state=eq.ready&select=provider_folder_id",
    )
  )[0];
  if (!root) throw deliveryError("The private event folder is not ready.", 409);
  const name = session.id + "." + variant + details.extension;
  const existing = await storage.findFile(root.provider_folder_id, name);
  if (existing) {
    if (existing.bytes !== details.bytes)
      throw deliveryError("Provider file conflict. Reconcile this upload.", 409);
    return { complete: true, offset: details.bytes, metadata: existing, details };
  }
  let transfer = state[variant];
  if (!transfer && !initialize) return { complete: false, offset: 0, details };
  if (!transfer) {
    transfer = await storage.startUpload({
      parentId: root.provider_folder_id,
      name,
      mime: details.mime,
      bytes: details.bytes,
      operationId: session.id,
    });
    state[variant] = transfer;
    await save();
  }
  let current = await storage.inspectUpload(transfer);
  if (current.status === 404 && !initialize) return { complete: false, offset: 0, details };
  if (current.status === 404) {
    transfer = await storage.startUpload({
      parentId: root.provider_folder_id,
      name,
      mime: details.mime,
      bytes: details.bytes,
      operationId: session.id,
      fileId: transfer.fileId,
    });
    state[variant] = transfer;
    await save();
    current = {};
  }
  if (current.file)
    return { complete: true, offset: details.bytes, metadata: current.file, details };
  const acknowledged = /^bytes=0-(\d+)$/.exec(current.received || "");
  const offset = acknowledged
    ? Number(acknowledged[1]) + 1
    : current.nextExpectedRanges?.[0]
      ? Number(current.nextExpectedRanges[0].split("-")[0])
      : 0;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > details.bytes)
    throw deliveryError("Invalid provider progress.", 502);
  if (
    initialize &&
    offset === details.bytes &&
    storage.getCapabilities().requiresExplicitComplete
  ) {
    const metadata = await storage.finishUpload(transfer);
    return { complete: true, offset, metadata, details };
  }
  return { complete: false, offset, transfer, details };
}
export async function readChunk(request, length, max) {
  if (!Number.isSafeInteger(length) || length < 1 || length > max)
    throw deliveryError("Invalid upload chunk size", 413);
  const reader = request.body?.getReader();
  if (!reader) throw deliveryError("Upload chunk is missing");
  const bytes = new Uint8Array(length);
  let offset = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (offset + next.value.byteLength > length)
        throw deliveryError("Upload chunk exceeds its declared size", 413);
      bytes.set(next.value, offset);
      offset += next.value.byteLength;
    }
    if (offset !== length) throw deliveryError("Upload chunk is incomplete");
    return bytes;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
// APNG requires acTL before IDAT. Reject an ambiguous header beyond our bounded sample.
function stillPng(head) {
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  for (let offset = 8; offset + 8 <= head.length; offset += 12 + view.getUint32(offset)) {
    const type = String.fromCharCode(...head.subarray(offset + 4, offset + 8));
    if (type === "acTL") return false;
    if (type === "IDAT") return true;
  }
  return false;
}
export async function verifyUploadedVariant(upload, result, variant) {
  const { storage } = upload,
    { metadata, details } = result;
  if (result.sharedObject?.state === "verified")
    return finishSharedVariant(upload, result, {
      file_id: metadata.id,
      bytes: details.bytes,
      version: metadata.version,
    });
  const response = await storage.openRead({
    file_id: metadata.id,
    bytes: details.bytes,
    provider_version: metadata.version,
  });
  if (response.status !== 200 || !response.body)
    throw deliveryError("Provider read-back unavailable.", 503);
  // A preview has an explicit 300 KiB processing limit. Originals use a fixed header sample.
  const verified = await verifyReadback(response.body, details.bytes, {
    captureLimit: variant === "preview" ? 307200 : 262144,
  });
  if (verified.sha256 !== details.hash)
    throw deliveryError("Provider checksum mismatch. The photograph remains unpublished.", 409);
  const { width, height } = imageInfo(
    verified.head,
    details.mime,
    variant === "preview" ? 4_000_000 : 40_000_000,
    {
      size: verified.bytes,
      tail: verified.tail,
    },
  );
  const shortSide = Math.min(width, height) * Math.min(1, 480 / Math.max(width, height));
  if (Math.round(shortSide) < 3)
    throw deliveryError("Photograph dimensions are unsuitable for quality analysis.", 415);
  if (
    (details.mime === "image/png" && !stillPng(verified.head)) ||
    (details.mime === "image/webp" &&
      String.fromCharCode(...verified.head.subarray(12, 16)) === "VP8X" &&
      verified.head[20] & 2)
  )
    throw deliveryError("Choose a still photograph with a supported header.", 415);
  if (variant === "preview" && details.mime === "image/webp")
    assertPrivateWebPPreview(verified.head);
  if (
    variant === "preview" &&
    details.mime === "image/jpeg" &&
    digest(prepareJpegPreview(verified.head)) !== verified.sha256
  )
    throw deliveryError("Regenerate this preview without sensitive metadata.", 415);
  return finishSharedVariant(upload, result, {
    file_id: metadata.id,
    bytes: details.bytes,
    version: metadata.version,
  });
}
