import {
  ProviderHttp,
  fileId,
  privateTransferUrl,
  checkedMetadata,
  checkReadVersion,
  providerError,
} from "./common.js";
const API = "https://graph.microsoft.com/v1.0/";
export class OneDriveStorage extends ProviderHttp {
  constructor(options) {
    super({ ...options, provider: "onedrive" });
    this.driveId = options.driveId;
  }
  base() {
    return API + "drives/" + fileId(this.driveId) + "/";
  }
  getCapabilities() {
    return {
      privateFiles: true,
      rangeReads: true,
      resumableUploads: true,
      chunkMultiple: 320 * 1024,
      generatedPreviews: true,
    };
  }
  async getQuota() {
    return (await this.json(this.base() + "?$select=id,quota", { operation: "quota" })).quota;
  }
  async getMetadata(id) {
    const item = await this.json(
      this.base() +
        "items/" +
        fileId(id) +
        "?$select=id,name,size,file,folder,eTag,parentReference",
      { operation: "metadata" },
    );
    await this.assertPrivatePermissions(id);
    return checkedMetadata(item);
  }
  async ensureEventRoot(eventId, parentId) {
    const name = "Rajmoti-" + eventId;
    const endpoint = this.base() + "items/" + fileId(parentId) + ":/" + encodeURIComponent(name);
    const existing = await this.request(endpoint + "?$select=id,folder", {
      operation: "root_lookup",
      acceptable: [404],
    });
    if (existing.ok) {
      const item = await existing.json();
      if (!item.folder) throw providerError("An unrelated file occupies the event root name.", 409);
      return item.id;
    }
    const result = await this.request(this.base() + "items/" + fileId(parentId) + "/children", {
      method: "POST",
      operation: "root_create",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }),
      acceptable: [409],
    });
    if (result.status === 409) {
      const item = await this.json(endpoint + "?$select=id,folder", { operation: "root_recover" });
      if (!item.folder) throw providerError("Event root conflict.", 409);
      return item.id;
    }
    return (await result.json()).id;
  }
  async findFile(parentId, name) {
    if (!/^[a-f0-9-]{36}\.(original|preview|index|health)\.(jpg|png|webp|bin|txt)$/.test(name))
      throw providerError("Invalid generated filename", 400);
    const response = await this.request(
      this.base() +
        "items/" +
        fileId(parentId) +
        ":/" +
        encodeURIComponent(name) +
        "?$select=id,name,size,file,eTag",
      { operation: "recover_upload", acceptable: [404] },
    );
    return response.status === 404 ? null : checkedMetadata(await response.json());
  }
  async startUpload({ parentId, name, bytes }) {
    const response = await this.json(
      this.base() +
        "items/" +
        fileId(parentId) +
        ":/" +
        encodeURIComponent(name) +
        ":/createUploadSession",
      {
        method: "POST",
        operation: "start_upload",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: { name, "@microsoft.graph.conflictBehavior": "fail" } }),
      },
    );
    return {
      url: privateTransferUrl(response.uploadUrl, "onedrive"),
      bytes,
      expiresAt: response.expirationDateTime,
      parentId,
      name,
    };
  }
  async uploadChunk(session, body, start, length) {
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(length) ||
      start < 0 ||
      length < 1 ||
      start + length > session.bytes ||
      (start + length < session.bytes && length % 327680 !== 0) ||
      length >= 60 * 1024 * 1024
    )
      throw providerError(
        "OneDrive chunks must use 320 KiB multiples and remain below 60 MiB.",
        400,
      );
    const response = await this.request(privateTransferUrl(session.url, "onedrive"), {
      method: "PUT",
      operation: "upload_chunk",
      authenticated: false,
      headers: {
        "Content-Length": String(length),
        "Content-Range": `bytes ${start}-${start + length - 1}/${session.bytes}`,
      },
      body,
    });
    const data = await response.json();
    return response.status === 202
      ? { complete: false, nextExpectedRanges: data.nextExpectedRanges }
      : { complete: true, file: checkedMetadata(data) };
  }
  async inspectUpload(session) {
    const response = await this.request(privateTransferUrl(session.url, "onedrive"), {
      operation: "inspect_upload",
      authenticated: false,
      acceptable: [404],
    });
    return response.status === 404 ? { status: 404 } : response.json();
  }
  async finishUpload(session, fileIdValue) {
    if (!fileIdValue)
      throw providerError(
        "Recover the committed OneDrive file identifier before completing this upload.",
        409,
      );
    const metadata = await this.getMetadata(fileIdValue);
    if (metadata.bytes !== session.bytes)
      throw providerError("OneDrive upload size mismatch.", 409);
    return metadata;
  }
  async openRead(location, { range, signal } = {}) {
    // Graph provides a short-lived capability. It is consumed only on the server.
    const item = await this.json(
      this.base() +
        "items/" +
        fileId(location.file_id) +
        "?$select=id,name,size,file,eTag,@microsoft.graph.downloadUrl",
      { operation: "metadata" },
    );
    checkReadVersion(checkedMetadata(item), location);
    await this.assertPrivatePermissions(location.file_id);
    let url = privateTransferUrl(item["@microsoft.graph.downloadUrl"], "onedrive");
    for (let redirects = 0; redirects < 3; redirects++) {
      const response = await this.request(url, {
        operation: "download",
        authenticated: false,
        signal,
        headers: range ? { Range: range } : {},
        acceptable: [206, 302, 303, 307, 308, 416],
      });
      if (![302, 303, 307, 308].includes(response.status)) return response;
      const next = response.headers.get("Location");
      await response.body?.cancel();
      url = privateTransferUrl(next, "onedrive");
    }
    throw providerError("OneDrive returned too many transfer redirects");
  }
  async listChanges(cursor) {
    const url = cursor
      ? new URL(cursor)
      : new URL(this.base() + "root/delta?$select=id,deleted,eTag");
    if (
      url.origin !== "https://graph.microsoft.com" ||
      !url.pathname.startsWith("/v1.0/drives/" + fileId(this.driveId) + "/")
    )
      throw providerError("Invalid change cursor", 400);
    return this.json(url.href, { operation: "changes" });
  }
  async deleteFile(id) {
    await this.request(this.base() + "items/" + fileId(id), {
      method: "DELETE",
      operation: "cleanup",
      acceptable: [404],
    });
  }
  async assertPrivatePermissions(id) {
    const path = new URL(this.base() + "items/" + fileId(id) + "/permissions");
    let cursor = path.href;
    for (let page = 0; page < 3; page++) {
      const response = await this.json(cursor, { operation: "permissions" });
      if (
        !Array.isArray(response.value) ||
        response.value.some(
          (permission) =>
            permission.link && ["anonymous", "organization"].includes(permission.link.scope),
        )
      )
        throw providerError(
          "OneDrive permissions are public or unverifiable. Keep the photograph private.",
          409,
        );
      if (!response["@odata.nextLink"]) return;
      const next = new URL(response["@odata.nextLink"]);
      if (
        next.origin !== path.origin ||
        next.pathname !== path.pathname ||
        next.username ||
        next.password ||
        next.hash
      )
        throw providerError("OneDrive permission cursor is invalid.", 409);
      cursor = next.href;
    }
    throw providerError("OneDrive permissions need review before this file can be delivered.", 409);
  }
  async healthCheck(rootId) {
    const root = await this.json(
      this.base() + "items/" + fileId(rootId) + "?$select=id,folder,shared",
      { operation: "health" },
    );
    if (!root.folder) throw providerError("Choose a private OneDrive application folder.", 409);
    await this.assertPrivatePermissions(rootId);
    return { privateRoot: true, quota: await this.getQuota() };
  }
}
