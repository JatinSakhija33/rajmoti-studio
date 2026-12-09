import { AwsClient } from "aws4fetch";
import { ProviderHttp, providerError, checkReadVersion } from "./common.js";
const CHUNK = 8 * 1024 * 1024;
const xmlEscape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function xmlValue(xml, name) {
  const opening = "<" + name + ">",
    closing = "</" + name + ">",
    start = xml.indexOf(opening);
  if (start < 0) return undefined;
  const end = xml.indexOf(closing, start + opening.length);
  if (end < 0) throw providerError("Malformed storage XML");
  const raw = xml.slice(start + opening.length, end);
  return raw
    ?.replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}
async function xmlBody(response) {
  const reader = response.body?.getReader();
  if (!reader) throw providerError("Storage XML is empty");
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.length;
      if (size > 1024 * 1024) throw providerError("Storage XML exceeds its limit");
      chunks.push(next.value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  const xml = new TextDecoder().decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw providerError("Unsupported storage XML");
  return xml;
}
export class B2Storage extends ProviderHttp {
  constructor({
    endpoint,
    bucket,
    tenantId,
    accessKeyId,
    secretAccessKey,
    fetcher = fetch,
    ...rest
  }) {
    let origin;
    try {
      origin = new URL(endpoint);
    } catch {
      throw providerError("Invalid Backblaze endpoint", 400);
    }
    const match = /^s3\.([a-z0-9-]+)\.backblazeb2\.com$/.exec(origin.hostname);
    if (
      !match ||
      origin.protocol !== "https:" ||
      origin.port ||
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash ||
      !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
      !/^[a-f0-9-]{36}$/.test(tenantId)
    )
      throw providerError(
        "Use an official Backblaze S3 endpoint, existing private bucket and tenant UUID",
        400,
      );
    const signer = new AwsClient({
      accessKeyId,
      secretAccessKey,
      service: "s3",
      region: match[1],
      retries: 0,
    });
    super({
      ...rest,
      provider: "b2",
      token: async () => "",
      fetcher: async (url, init) => fetcher(await signer.sign(url, init)),
    });
    this.origin = origin.origin;
    this.bucket = bucket;
    this.tenantId = tenantId;
  }
  getCapabilities() {
    return {
      privateFiles: true,
      rangeReads: true,
      resumableUploads: true,
      chunkMultiple: CHUNK,
      chunkRequestMultiple: 1,
      generatedPreviews: true,
      quotaSource: "application-ledger",
      requiresExplicitComplete: true,
    };
  }
  getQuota() {
    return { providerQuotaAvailable: false, quotaSource: "application-ledger" };
  }
  url(key = "", query = {}) {
    if (
      key &&
      (!key.startsWith(this.tenantId + "/events/") ||
        key.split("/").some((part) => !part || part === "." || part === "..") ||
        /[\x00-\x1f\\?#]/.test(key))
    )
      throw providerError("Object key leaves this photographer namespace", 400);
    const url = new URL(
      this.origin + "/" + this.bucket + "/" + key.split("/").map(encodeURIComponent).join("/"),
    );
    url.search = new URLSearchParams(query).toString();
    return url.href;
  }
  request(url, options = {}) {
    return super.request(url, { ...options, authenticated: false });
  }
  async ensureEventRoot(eventId, parentId) {
    if (parentId !== this.tenantId || !/^[a-f0-9-]{36}$/.test(eventId))
      throw providerError("Invalid photographer event root", 400);
    return this.tenantId + "/events/" + eventId;
  }
  key(parentId, name) {
    if (
      !new RegExp("^" + this.tenantId + "/events/[a-f0-9-]{36}$").test(parentId) ||
      !/^[a-f0-9-]{36}\.(original|preview|index|health)\.(jpg|png|webp|bin|txt)$/.test(name)
    )
      throw providerError("Invalid generated object name", 400);
    const category = name.includes(".original.")
      ? "originals"
      : name.includes(".preview.")
        ? "previews"
        : name.includes(".index.")
          ? "indexes"
          : "metadata";
    return parentId + "/" + category + "/" + name;
  }
  async getMetadata(key) {
    const response = await this.request(this.url(key), { method: "HEAD", operation: "metadata" });
    const bytes = Number(response.headers.get("Content-Length")),
      version = response.headers.get("ETag");
    if (!Number.isSafeInteger(bytes) || bytes < 0 || !version)
      throw providerError("Invalid object metadata");
    return {
      id: key,
      bytes,
      version,
      mime: response.headers.get("Content-Type") || "application/octet-stream",
    };
  }
  async findFile(parentId, name) {
    try {
      return await this.getMetadata(this.key(parentId, name));
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }
  async startUpload({ parentId, name, mime, bytes }) {
    const key = this.key(parentId, name),
      response = await this.request(this.url(key, { uploads: "" }), {
        method: "POST",
        operation: "start_upload",
        headers: { "Content-Type": mime },
      }),
      id = xmlValue(await xmlBody(response), "UploadId");
    if (!id) throw providerError("Multipart session was not created");
    return { key, uploadId: id, bytes, mime, parts: [] };
  }
  async inspectUpload(session) {
    let marker = "",
      parts = [];
    for (let page = 0; page < 10; page++) {
      const response = await this.request(
        this.url(session.key, {
          uploadId: session.uploadId,
          "max-parts": "1000",
          ...(marker ? { "part-number-marker": marker } : {}),
        }),
        { operation: "inspect_upload", acceptable: [404] },
      );
      if (response.status === 404) return { status: 404 };
      const xml = await xmlBody(response);
      const fragments = xml.split("<Part>").slice(1);
      if (fragments.length > 1000) throw providerError("Oversized multipart inventory");
      for (const fragment of fragments) {
        const end = fragment.indexOf("</Part>");
        if (end < 0) throw providerError("Malformed multipart inventory");
        const match = [null, fragment.slice(0, end)];
        const number = Number(xmlValue(match[1], "PartNumber")),
          size = Number(xmlValue(match[1], "Size")),
          etag = xmlValue(match[1], "ETag");
        if (!Number.isInteger(number) || !Number.isSafeInteger(size) || size < 1 || !etag)
          throw providerError("Invalid uploaded part metadata");
        parts.push({ number, size, etag });
      }
      if (xmlValue(xml, "IsTruncated") !== "true") break;
      marker = xmlValue(xml, "NextPartNumberMarker");
      if (!marker || page === 9)
        throw providerError("Multipart inventory exceeds the reviewed limit");
    }
    parts.sort((a, b) => a.number - b.number);
    let offset = 0;
    parts.forEach((part, index) => {
      if (
        part.number !== index + 1 ||
        part.size > CHUNK ||
        (part.size !== CHUNK && offset + part.size !== session.bytes)
      )
        throw providerError("Multipart progress is not contiguous");
      offset += part.size;
    });
    if (offset > session.bytes) throw providerError("Multipart progress exceeds expected bytes");
    session.parts = parts;
    return { nextExpectedRanges: [offset + "-"] };
  }
  async uploadChunk(session, body, start, length) {
    if (
      start % CHUNK !== 0 ||
      length < 1 ||
      length > CHUNK ||
      start + length > session.bytes ||
      (start + length < session.bytes && length !== CHUNK)
    )
      throw providerError("Use 8 MiB non-final Backblaze upload chunks", 400);
    const number = start / CHUNK + 1,
      response = await this.request(
        this.url(session.key, { uploadId: session.uploadId, partNumber: String(number) }),
        {
          method: "PUT",
          operation: "upload_chunk",
          body,
          headers: { "Content-Length": String(length) },
        },
      ),
      etag = response.headers.get("ETag");
    if (!etag) throw providerError("Uploaded part has no ETag");
    session.parts = (session.parts || []).filter((part) => part.number !== number);
    session.parts.push({ number, size: length, etag });
    await response.body?.cancel();
    if (start + length === session.bytes) {
      const file = await this.finishUpload(session);
      return { complete: true, file };
    }
    return { complete: false, nextExpectedRanges: [start + length + "-"] };
  }
  async finishUpload(session) {
    await this.inspectUpload(session);
    if (session.parts.reduce((sum, part) => sum + part.size, 0) !== session.bytes)
      throw providerError("Upload every part before completing", 409);
    const body =
      "<CompleteMultipartUpload>" +
      session.parts
        .map(
          (part) =>
            "<Part><PartNumber>" +
            part.number +
            "</PartNumber><ETag>" +
            xmlEscape(part.etag) +
            "</ETag></Part>",
        )
        .join("") +
      "</CompleteMultipartUpload>";
    const response = await this.request(this.url(session.key, { uploadId: session.uploadId }), {
      method: "POST",
      operation: "complete_upload",
      headers: { "Content-Type": "application/xml" },
      body,
    });
    const xml = await xmlBody(response);
    if (/<Error[>\s]/.test(xml)) throw providerError("Backblaze rejected multipart completion");
    return this.getMetadata(session.key);
  }
  async openRead(location, { range, signal } = {}) {
    const metadata = await this.getMetadata(location.file_id);
    checkReadVersion(metadata, location);
    return this.request(this.url(location.file_id), {
      operation: "download",
      signal,
      headers: { "If-Match": metadata.version, ...(range ? { Range: range } : {}) },
      acceptable: [206, 416],
    });
  }
  async listChanges(cursor) {
    const response = await this.request(
        this.url("", {
          "list-type": "2",
          prefix: this.tenantId + "/events/",
          "max-keys": "1000",
          ...(cursor ? { "continuation-token": cursor } : {}),
        }),
        { operation: "inventory" },
      ),
      xml = await xmlBody(response),
      items = [];
    const fragments = xml.split("<Contents>").slice(1);
    if (fragments.length > 1000) throw providerError("Oversized object inventory");
    for (const fragment of fragments) {
      const end = fragment.indexOf("</Contents>");
      if (end < 0) throw providerError("Malformed object inventory");
      const match = [null, fragment.slice(0, end)];
      const key = xmlValue(match[1], "Key");
      this.url(key);
      items.push({
        id: key,
        version: xmlValue(match[1], "ETag"),
        bytes: Number(xmlValue(match[1], "Size")),
      });
    }
    return {
      kind: "namespace_inventory",
      items,
      nextCursor: xmlValue(xml, "NextContinuationToken") || null,
      deletionDetection: "compare-complete-inventories",
    };
  }
  async healthCheck(rootId) {
    if (rootId !== this.tenantId) throw providerError("Invalid photographer storage root");
    const response = await this.request(this.url("", { acl: "" }), { operation: "permissions" }),
      xml = await xmlBody(response);
    if (
      xml.includes("http://acs.amazonaws.com/groups/global/AllUsers") ||
      xml.includes("http://acs.amazonaws.com/groups/global/AuthenticatedUsers")
    )
      throw providerError("Choose an existing private Backblaze bucket", 409);
    if (
      !xml.includes("<AccessControlPolicy") ||
      !xml.includes("</AccessControlPolicy>") ||
      !xmlValue(xmlValue(xml, "Owner") || "", "ID")
    )
      throw providerError("Private bucket permissions could not be verified", 503);
    return { privateRoot: true, quotaSource: "application-ledger" };
  }
  async deleteFile(key) {
    await this.request(this.url(key), {
      method: "DELETE",
      operation: "cleanup",
      acceptable: [404],
    });
  }
}
