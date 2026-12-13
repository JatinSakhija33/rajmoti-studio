import { assertOrigin, json, readLimitedJson } from "../../../../_lib/security.js";
import { ownerEvent } from "../../../../_lib/event-worker.js";
import { deliveryError, privateFailure } from "../../../../_lib/event-catalogue.js";
import {
  driveFolderId,
  importableDriveFile,
  verifiedDriveFolder,
} from "../../../../_lib/drive-event-import.js";
import { signature, verify } from "../../../../_lib/event-galleries.js";
import { dispatchCloudProcessor } from "../../../../_lib/cloud-dispatch.js";

export async function onRequestPost(context) {
  const { request, env, params } = context;
  try {
    assertOrigin(request);
    const { event, catalogue } = await ownerEvent(request, env, params.id);
    if (event.lifecycle === "archived")
      throw deliveryError("Restore the event before syncing.", 409);
    const { pageToken } = await readLimitedJson(request, 6144);
    if (pageToken !== undefined && (typeof pageToken !== "string" || pageToken.length > 4096))
      throw deliveryError("Invalid Drive page token.");
    const source = await catalogue.rpc("event_drive_source_v1", { p_event: event.id });
    if (!source)
      throw deliveryError("Finish setting up the private Drive folder before syncing.", 409);
    const folder = driveFolderId(source.folder);
    const binding = [event.id, source.connection, folder].join(".");
    let cursor;
    if (pageToken) {
      const separator = pageToken.indexOf(".");
      cursor = pageToken.slice(separator + 1);
      if (
        separator !== 43 ||
        !cursor ||
        !(await verify(env, "drive-sync", binding + "." + cursor, pageToken.slice(0, separator)))
      )
        throw deliveryError("This Drive page token is invalid for this event.");
    }
    const storage = await verifiedDriveFolder(env, catalogue, source.connection, folder);
    const query = new URLSearchParams({
      pageSize: "1000",
      q: "'" + folder + "' in parents and trashed=false and mimeType contains 'image/'",
      fields: "nextPageToken,files(id,name,mimeType,size,sha256Checksum,modifiedTime,version)",
      ...(cursor ? { pageToken: cursor } : {}),
    });
    const page = await storage.json("https://www.googleapis.com/drive/v3/files?" + query, {
      operation: "list_event_photos",
    });
    if (!Array.isArray(page.files) || page.files.length > 1000)
      throw deliveryError("Drive returned an invalid folder listing.", 502);
    const files = page.files.filter(importableDriveFile);
    const result = await catalogue.rpc("event_import_drive_page_v1", {
      p_event: event.id,
      p_connection: source.connection,
      p_folder: folder,
      p_files: files,
    });
    if (result.added > 0 && context.waitUntil)
      context.waitUntil(
        dispatchCloudProcessor(catalogue, env, event.id, { reason: "drive_import" }),
      );
    const next = page.nextPageToken;
    const nextPageToken =
      typeof next === "string" && next.length <= 4052 && next
        ? (await signature(env, "drive-sync", binding + "." + next)) + "." + next
        : null;
    return json({ ...result, unsupported: page.files.length - files.length, nextPageToken });
  } catch (error) {
    return privateFailure(error);
  }
}
