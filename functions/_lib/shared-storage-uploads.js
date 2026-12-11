import { deliveryError } from "./event-catalogue.js";
import { openTokens, sealTokens } from "./storage-connections.js";
import { checkReadVersion } from "./providers/common.js";

export async function inspectSharedVariant(upload, env, variant, details, initialize) {
  const { catalogue, session, storage } = upload;
  const id = session[variant + "_storage_object_id"];
  if (!id) throw deliveryError("The shared upload reference is missing.", 409);
  const object = await catalogue.rpc("event_claim_storage_object_v1", {
    p_id: id,
    p_request: session.id,
  });
  if (!object)
    throw deliveryError("These bytes are being archived by another upload. Retry shortly.", 409, 2);
  if (object.state === "verified") {
    const metadata = await storage.getMetadata(object.provider_file_id);
    checkReadVersion(metadata, { bytes: object.bytes, provider_version: object.provider_version });
    return { complete: true, offset: details.bytes, metadata, details, sharedObject: object };
  }
  const checkpoint = async (transfer, file = object.provider_file_id) => {
    const envelope = transfer ? await sealTokens(env, "physical-object:" + id, transfer) : null;
    if (
      !(await catalogue.rpc("event_checkpoint_storage_object_v1", {
        p_id: id,
        p_request: session.id,
        p_lease: object.lease_token,
        p_file: file || null,
        p_transfer: envelope,
      }))
    )
      throw deliveryError("The physical upload lease changed. Retry.", 409);
    object.provider_file_id = file || object.provider_file_id;
    object.encrypted_transfer = envelope;
  };
  const name = object.id + "." + variant + details.extension;
  const existing = await storage.findFile(object.parent_folder_id, name);
  if (existing) {
    if (
      existing.bytes !== details.bytes ||
      (object.provider_file_id && object.provider_file_id !== existing.id)
    )
      throw deliveryError("Physical provider identity conflicts with this upload.", 409);
    return {
      complete: true,
      offset: details.bytes,
      metadata: existing,
      details,
      sharedObject: object,
    };
  }
  let transfer = object.encrypted_transfer
    ? await openTokens(env, "physical-object:" + id, object.encrypted_transfer)
    : null;
  if (!transfer && !initialize)
    return { complete: false, offset: 0, details, sharedObject: object };
  const start = async () => {
    if (upload.archived)
      throw deliveryError(
        "Restore this archived event before transferring more bytes. Existing progress is preserved.",
        409,
      );
    if (!object.provider_file_id && storage.provider === "drive") {
      const reserved = (
        await storage.json(
          "https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive",
          { operation: "reserve_physical_id" },
        )
      ).ids?.[0];
      if (!reserved) throw deliveryError("Drive did not reserve a physical file identifier.", 503);
      await checkpoint(null, reserved);
    }
    const created = await storage.startUpload({
      parentId: object.parent_folder_id,
      name,
      mime: details.mime,
      bytes: details.bytes,
      operationId: object.id,
      fileId: object.provider_file_id,
    });
    await checkpoint(created, created.fileId || object.provider_file_id);
    return created;
  };
  if (!transfer) transfer = await start();
  let current = await storage.inspectUpload(transfer);
  if (current.status === 404 && !initialize)
    return { complete: false, offset: 0, details, sharedObject: object };
  if (current.status === 404) {
    transfer = await start();
    current = {};
  }
  if (current.file)
    return {
      complete: true,
      offset: details.bytes,
      metadata: current.file,
      details,
      sharedObject: object,
    };
  const received = /^bytes=0-(\d+)$/.exec(current.received || "");
  const offset = received
    ? Number(received[1]) + 1
    : current.nextExpectedRanges?.[0]
      ? Number(current.nextExpectedRanges[0].split("-")[0])
      : 0;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > details.bytes)
    throw deliveryError("Provider upload progress is invalid.", 502);
  return { complete: false, offset, transfer, details, sharedObject: object };
}

export async function finishSharedVariant(upload, result, verified) {
  const object = result.sharedObject;
  if (!object) return verified;
  if (object.state !== "verified")
    await upload.catalogue.rpc("event_verify_storage_object_v1", {
      p_id: object.id,
      p_request: upload.session.id,
      p_lease: object.lease_token,
      p_file: verified.file_id,
      p_version: verified.version,
      p_hash: result.details.hash,
      p_bytes: result.details.bytes,
    });
  return { ...verified, storage_object_id: object.id };
}
