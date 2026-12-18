import { deliveryError } from "./event-catalogue.js";
import { storageForLocation } from "./storage-connections.js";

export function driveFolderId(value) {
  if (typeof value !== "string" || value.length > 1024)
    throw deliveryError("Enter a Google Drive folder URL or folder ID.");
  let id = value.trim();
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) {
    try {
      const url = new URL(id);
      id =
        url.origin === "https://drive.google.com" && !url.username && !url.password
          ? /^\/(?:drive\/(?:u\/\d+\/)?)?folders\/([A-Za-z0-9_-]{1,150})\/?$/.exec(
              url.pathname,
            )?.[1]
          : null;
    } catch {
      id = null;
    }
    if (!id) throw deliveryError("Enter a Google Drive folder URL or folder ID.");
  }
  return id;
}

export async function verifiedDriveFolder(env, catalogue, connectionId, folderId) {
  const storage = await storageForLocation(env, catalogue, {
    connection_id: connectionId,
    provider: "drive",
  });
  await assertRestrictedDriveFolder(storage, folderId);
  return storage;
}

export async function assertRestrictedDriveFolder(storage, folderId) {
  const folder = await storage
    .json(
      "https://www.googleapis.com/drive/v3/files/" +
        encodeURIComponent(folderId) +
        "?fields=id,mimeType,trashed,permissions(type,role),capabilities(canListChildren)",
      { operation: "check_event_source" },
    )
    .catch((error) => {
      if (error.status === 404 || error.status === 403)
        throw deliveryError(
          "Google Drive cannot access this folder. Check the connected account and its import permission.",
          409,
        );
      throw error;
    });
  if (
    folder.id !== folderId ||
    folder.trashed !== false ||
    folder.mimeType !== "application/vnd.google-apps.folder" ||
    folder.capabilities?.canListChildren !== true ||
    !Array.isArray(folder.permissions) ||
    !folder.permissions.length
  )
    throw deliveryError("Drive could not verify this folder as readable and restricted.", 409);
  if (folder.permissions.some((permission) => permission.type === "anyone"))
    throw deliveryError(
      "This Drive folder is publicly shared. Set General access to Restricted before linking or syncing.",
      409,
    );
  if (folder.permissions.some((permission) => permission.type === "domain"))
    throw deliveryError(
      "This Drive folder is shared with a domain. Restrict it to named recipients before continuing.",
      409,
    );
}

export function importableDriveFile(file) {
  return (
    file != null &&
    typeof file.id === "string" &&
    /^[A-Za-z0-9_-]{1,150}$/.test(file.id) &&
    typeof file.name === "string" &&
    file.name.length > 0 &&
    file.name.length <= 255 &&
    !/[\u0000-\u001f]/.test(file.name) &&
    ["image/jpeg", "image/png", "image/webp"].includes(file.mimeType) &&
    /^\d+$/.test(file.size) &&
    Number(file.size) > 0 &&
    Number(file.size) <= 10485760 &&
    typeof file.sha256Checksum === "string" &&
    /^[a-f0-9]{64}$/.test(file.sha256Checksum) &&
    typeof file.version === "string" &&
    /^\d{1,30}$/.test(file.version)
  );
}
