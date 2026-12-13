import { sha256 } from "@noble/hashes/sha2.js";
import { deliveryError } from "./event-catalogue.js";
import { prepareJpegPreview } from "./image-preview.js";
import { assertRestrictedDriveFolder } from "./drive-event-import.js";
import { putAndVerify } from "./provider-ingest.js";
import { checkReadVersion } from "./providers/common.js";
import { storageForLocation } from "./storage-connections.js";

const digest = (bytes) =>
  Array.from(sha256(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

export async function saveDriveImportPreview(env, catalogue, eventId, original, result, encoded) {
  const expected = result.preview;
  if (
    typeof encoded !== "string" ||
    encoded.length !== Math.ceil(expected.bytes / 3) * 4 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
  )
    throw deliveryError("Invalid Drive import preview");
  const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  if (
    bytes.length !== expected.bytes ||
    digest(bytes) !== expected.sha256 ||
    digest(prepareJpegPreview(bytes)) !== expected.sha256
  )
    throw deliveryError("The Drive import preview failed checksum or privacy validation.", 409);
  const root = (
    await catalogue.request(
      "event_storage_roots?select=provider_folder_id&setup_state=eq.ready&event_id=eq." +
        eventId +
        "&connection_id=eq." +
        original.connection_id,
    )
  )[0];
  if (!root?.provider_folder_id)
    throw deliveryError("The private preview folder is not ready.", 409);
  const storage = await storageForLocation(env, catalogue, original);
  const [metadata] = await Promise.all([
    storage.getMetadata(original.file_id),
    ...[...new Set([root.provider_folder_id, original.drive_source_folder])].map((id) =>
      assertRestrictedDriveFolder(storage, id),
    ),
  ]);
  checkReadVersion(metadata, original);
  if (!metadata.parents.includes(original.drive_source_folder))
    throw deliveryError("This photograph moved out of the linked Drive folder.", 409);
  return putAndVerify(storage, {
    parentId: root.provider_folder_id,
    name: result.assetId + ".preview.jpg",
    mime: "image/jpeg",
    bytes,
    operationId: result.assetId,
    saveSession: async () => {},
  });
}
