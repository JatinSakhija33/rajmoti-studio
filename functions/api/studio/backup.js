import {
  EventCatalogue,
  deliveryError,
  privateFailure,
  requirePrivateGallery,
  uuid,
} from "../../_lib/event-catalogue.js";
import { storageForLocation } from "../../_lib/storage-connections.js";
import { fileId } from "../../_lib/providers/common.js";
import { json } from "../../_lib/security.js";
import { constantTimeEqual } from "./cloud-worker.js";

async function ownerOnly(drive, id) {
  const item = await drive.json(
    "https://www.googleapis.com/drive/v3/files/" +
      fileId(id) +
      "?fields=trashed,mimeType,permissions(type,role),sha256Checksum,parents",
  );
  if (
    item.trashed ||
    item.permissions?.length !== 1 ||
    item.permissions[0].role !== "owner" ||
    item.permissions[0].type !== "user"
  )
    throw deliveryError("Private backup location required", 409);
  return item;
}

export async function onRequestPost({ request, env }) {
  try {
    requirePrivateGallery(env);
    const key = env.STUDIO_BACKUP_KEY;
    const secret = env.STUDIO_BACKUP_SECRET;
    const bearer = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (
      !constantTimeEqual(bearer, secret) ||
      [
        env.CLOUD_PROCESSOR_SECRET,
        env.CLOUD_RECONCILE_SECRET,
        env.SUPABASE_SERVICE_ROLE_KEY,
        key,
      ].includes(secret)
    )
      throw deliveryError("Backup authentication failed", 401);
    if (!/^[a-f0-9]{64}$/.test(key || ""))
      throw deliveryError("Missing backup encryption key", 503);
    const catalogue = new EventCatalogue(env);
    const drive = await storageForLocation(env, catalogue, {
      connection_id: uuid(env.STUDIO_BACKUP_CONNECTION_ID),
      provider: "drive",
    });
    const parentId = env.STUDIO_BACKUP_FOLDER_ID;
    if ((await ownerOnly(drive, parentId)).mimeType !== "application/vnd.google-apps.folder")
      throw deliveryError("Private Drive folder required", 409);

    // Stream the single JSON value into native gzip rather than building a JS object graph.
    const snapshot = await fetch(catalogue.url + "/rest/v1/rpc/event_metadata_snapshot_v1", {
      method: "POST",
      headers: catalogue.headers,
      body: "{}",
      redirect: "error",
    });
    if (
      snapshot.status !== 200 ||
      !snapshot.headers.get("Content-Type")?.includes("application/json")
    )
      throw deliveryError("Catalogue export unavailable", 503);
    const compressed = await new Response(
      snapshot.body.pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer();
    if (compressed.byteLength > 8 * 1024 * 1024)
      throw deliveryError("Backup exceeds upload budget", 413);
    const aes = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(key.match(/../g), (x) => parseInt(x, 16)),
      "AES-GCM",
      false,
      ["encrypt"],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, compressed);
    const data = new Uint8Array(iv.length + cipher.byteLength);
    data.set(iv);
    data.set(new Uint8Array(cipher), iv.length);
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const session = await drive.startUpload({
      parentId,
      name: "Genesis-" + new Date().toISOString().replaceAll(":", "-") + ".gcm",
      mime: "application/octet-stream",
      bytes: data.byteLength,
      operationId: crypto.randomUUID(),
    });
    const result = await drive.uploadChunk(session, data, 0, data.byteLength);
    if (!result.complete || result.file.id !== session.fileId)
      throw deliveryError("Backup transfer incomplete", 503);
    const uploaded = await ownerOnly(drive, session.fileId);
    if (!uploaded.parents?.includes(parentId) || uploaded.sha256Checksum !== digest)
      throw deliveryError("Drive checksum or folder mismatch", 409);
    return json({ verified: true, bytes: data.byteLength });
  } catch (error) {
    return privateFailure(error);
  }
}
