export const photoLimitBytes = 20 * 1024 * 1024;
export const photoTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const jobIdFormat = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const tokenFormat = /^[a-f0-9]{64}$/;

export function validPhotoJob(value) {
  return typeof value === "string" && jobIdFormat.test(value);
}

export function photoLinkToken() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

function hex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function photoDigest(value) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

const recordPath = (jobId) => "photo-intake/" + jobId + ".json";

export async function readPhotoLink(bucket, jobId) {
  const object = await bucket.get(recordPath(jobId));
  return object ? { revision: object.httpEtag, record: await object.json() } : null;
}

export async function writePhotoLink(bucket, jobId, record, previous) {
  const onlyIf = new Headers(previous ? { "If-Match": previous.revision } : { "If-None-Match": "*" });
  return bucket.put(recordPath(jobId), JSON.stringify(record), { onlyIf });
}

export async function authorizePhotoLink(bucket, jobId, token) {
  if (!validPhotoJob(jobId) || !tokenFormat.test(token)) return null;
  const link = await readPhotoLink(bucket, jobId);
  if (!link || link.record.revoked || link.record.expiresAt <= Date.now() ||
    link.record.tokenHash !== await photoDigest(token)) return null;
  return link;
}

export async function boundedPhoto(request) {
  if (Number(request.headers.get("Content-Length") || 0) > photoLimitBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > photoLimitBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const photo = new Uint8Array(length);
  let offset = 0;
  for (const bytes of chunks) {
    photo.set(bytes, offset);
    offset += bytes.byteLength;
  }
  return photo.buffer;
}

export function studioPhotoStatus(link) {
  const record = link?.record;
  return {
    configured: true,
    status: record?.filePath ? "received" : record?.revoked || !record ? "inactive"
      : record.expiresAt <= Date.now() ? "expired" : "waiting",
    expiresAt: record?.expiresAt ?? null,
    filePath: record?.filePath ?? null,
  };
}