import {
  ProviderHttp,
  fileId,
  privateTransferUrl,
  checkedMetadata,
  checkReadVersion,
  providerError,
} from "./common.js";
const API = "https://www.googleapis.com/drive/v3/";
const FIELDS =
  "id,name,size,mimeType,version,parents,trashed,capabilities(canDownload),permissions(type,role)";
export class DriveStorage extends ProviderHttp {
  constructor(options) {
    super({ ...options, provider: "drive" });
  }
  getCapabilities() {
    return {
      privateFiles: true,
      rangeReads: true,
      resumableUploads: true,
      chunkMultiple: 256 * 1024,
      generatedPreviews: true,
    };
  }
  async getQuota() {
    return (
      await this.json(API + "about?fields=user(permissionId,displayName),storageQuota", {
        operation: "quota",
      })
    ).storageQuota;
  }
  async getMetadata(id) {
    const item = await this.json(
      API + "files/" + fileId(id) + "?fields=" + encodeURIComponent(FIELDS),
      { operation: "metadata" },
    );
    if (
      !Array.isArray(item.permissions) ||
      item.permissions.some((permission) => ["anyone", "domain"].includes(permission.type))
    )
      throw providerError(
        "This Drive file has public or unverified permissions. Keep the photograph private.",
        409,
      );
    return checkedMetadata(item);
  }
  async ensureEventRoot(eventId, parentId, reservedId) {
    fileId(parentId);
    if (!/^[a-f0-9-]{36}$/.test(eventId)) throw providerError("Invalid event identifier", 400);
    if (reservedId) {
      const current = await this.request(
        API + "files/" + fileId(reservedId) + "?fields=id,mimeType,parents",
        { operation: "root_recover", acceptable: [404] },
      );
      if (current.ok) {
        const item = await current.json();
        if (
          item.mimeType !== "application/vnd.google-apps.folder" ||
          !item.parents?.includes(parentId)
        )
          throw providerError("Event folder verification failed", 409);
        return item.id;
      }
      const created = await this.request(API + "files?fields=id", {
        method: "POST",
        operation: "root_create",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: reservedId,
          name: "Rajmoti " + eventId,
          mimeType: "application/vnd.google-apps.folder",
          parents: [parentId],
          appProperties: { rajmotiEvent: eventId },
        }),
        acceptable: [409],
      });
      if (created.status === 409)
        return (
          await this.json(API + "files/" + fileId(reservedId) + "?fields=id", {
            operation: "root_recover",
          })
        ).id;
      return (await created.json()).id;
    }
    // The DB operation ID is deterministic. Recover a lost create response before retrying.
    const query = new URLSearchParams({
      q:
        "'" +
        parentId.replaceAll("'", "\\'") +
        "' in parents and trashed=false and appProperties has { key='rajmotiEvent' and value='" +
        eventId +
        "' }",
      fields: "files(id)",
      pageSize: "2",
    });
    const found = await this.json(API + "files?" + query, { operation: "root_lookup" });
    if (found.files?.length > 1)
      throw providerError("Duplicate event roots require studio reconciliation.", 409);
    if (found.files?.length === 1) return found.files[0].id;
    return (
      await this.json(API + "files?fields=id", {
        method: "POST",
        operation: "root_create",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Rajmoti " + eventId,
          mimeType: "application/vnd.google-apps.folder",
          parents: [parentId],
          appProperties: { rajmotiEvent: eventId },
        }),
      })
    ).id;
  }
  async findFile(parentId, name) {
    fileId(parentId);
    if (!/^[a-f0-9-]{36}\.(original|preview|index|health)\.(jpg|png|webp|bin|txt)$/.test(name))
      throw providerError("Invalid generated filename", 400);
    const query = new URLSearchParams({
      q: "'" + parentId + "' in parents and name='" + name + "' and trashed=false",
      fields: "files(" + FIELDS + ")",
      pageSize: "2",
    });
    const items = (await this.json(API + "files?" + query, { operation: "recover_upload" })).files;
    if (items?.length > 1)
      throw providerError("Duplicate provider files need reconciliation.", 409);
    return items?.length ? checkedMetadata(items[0]) : null;
  }
  async startUpload({ parentId, name, mime, bytes, operationId, fileId: reservedId }) {
    const id =
      reservedId ||
      (await this.json(API + "files/generateIds?count=1&space=drive", { operation: "reserve_id" }))
        .ids?.[0];
    if (!id) throw providerError("Drive could not reserve a file identifier");
    const response = await this.request(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=" +
        encodeURIComponent(FIELDS),
      {
        method: "POST",
        operation: "start_upload",
        headers: {
          "Content-Type": "application/json",
          "X-Upload-Content-Type": mime,
          "X-Upload-Content-Length": String(bytes),
        },
        body: JSON.stringify({
          id,
          name,
          mimeType: mime,
          parents: [parentId],
          appProperties: { rajmotiOperation: operationId },
        }),
      },
    );
    return {
      url: privateTransferUrl(response.headers.get("Location"), "drive"),
      fileId: id,
      bytes,
      expiresAt: null,
    };
  }
  async uploadChunk(session, body, start, length) {
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(length) ||
      start < 0 ||
      length < 1 ||
      start + length > session.bytes ||
      (start + length < session.bytes && length % 262144 !== 0)
    )
      throw providerError("Drive chunks must use 256 KiB multiples.", 400);
    const response = await this.request(privateTransferUrl(session.url, "drive"), {
      method: "PUT",
      operation: "upload_chunk",
      headers: {
        "Content-Length": String(length),
        "Content-Range": `bytes ${start}-${start + length - 1}/${session.bytes}`,
      },
      body,
      acceptable: [308],
    });
    return response.status === 308
      ? { complete: false, received: response.headers.get("Range") }
      : { complete: true, file: checkedMetadata(await response.json()) };
  }
  async inspectUpload(session) {
    const response = await this.request(privateTransferUrl(session.url, "drive"), {
      method: "PUT",
      operation: "inspect_upload",
      retrySafe: true,
      headers: { "Content-Length": "0", "Content-Range": "bytes */" + session.bytes },
      acceptable: [308, 404, 410],
    });
    return {
      status: response.status === 410 ? 404 : response.status,
      received: response.headers.get("Range"),
      file: response.ok ? checkedMetadata(await response.json()) : null,
    };
  }
  async finishUpload(session) {
    const metadata = await this.getMetadata(session.fileId);
    if (metadata.bytes !== session.bytes)
      throw providerError("Drive upload has not been verified.", 409);
    return metadata;
  }
  async openRead(location, { range, signal } = {}) {
    const metadata = await this.getMetadata(location.file_id);
    checkReadVersion(metadata, location);
    if (location.drive_source_folder && !metadata.parents.includes(location.drive_source_folder))
      throw providerError("This photograph moved out of the linked Drive folder.", 409);
    return this.request(API + "files/" + fileId(location.file_id) + "?alt=media", {
      operation: "download",
      signal,
      headers: range ? { Range: range } : {},
      acceptable: [206, 416],
    });
  }
  async listChanges(pageToken) {
    return this.json(
      API +
        "changes?" +
        new URLSearchParams({
          pageToken,
          spaces: "drive",
          fields: "nextPageToken,newStartPageToken,changes(fileId,removed)",
        }),
      { operation: "changes" },
    );
  }
  async deleteFile(id) {
    await this.request(API + "files/" + fileId(id), {
      method: "DELETE",
      operation: "cleanup",
      acceptable: [404],
    });
  }
  async healthCheck(rootId) {
    const root = await this.json(
      API +
        "files/" +
        fileId(rootId) +
        "?fields=id,mimeType,trashed,permissions(type),capabilities(canAddChildren)",
      { operation: "health" },
    );
    if (
      root.trashed ||
      root.mimeType !== "application/vnd.google-apps.folder" ||
      !root.capabilities?.canAddChildren ||
      !Array.isArray(root.permissions) ||
      root.permissions.some((p) => ["anyone", "domain"].includes(p.type))
    )
      throw providerError("Choose a private writable Drive root.", 409);
    return { writable: true, privateRoot: true, quota: await this.getQuota() };
  }
}
