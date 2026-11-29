import { assertOrigin, failure, json, sniffMedia } from "../_lib/security.js";
import { authorizePhotoLink, boundedPhoto, photoDigest, photoTypes, readPhotoLink, writePhotoLink } from "../_lib/photo-intake.js";

function linkRequest(request, env) {
  const bucket = env.STUDIO_PRIVATE_FILES;
  const jobId = new URL(request.url).searchParams.get("job");
  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "") || "";
  return { bucket, jobId, link: bucket ? authorizePhotoLink(bucket, jobId, token) : Promise.resolve(null) };
}

export async function onRequestGet({ request, env }) {
  try {
    const { bucket, link } = linkRequest(request, env);
    if (!bucket) return failure("Photo uploads are temporarily unavailable", 503);
    const access = await link;
    if (!access) return failure("This upload link has expired or is no longer available", 404);
    return json({ expiresAt: access.record.expiresAt, received: Boolean(access.record.filePath) });
  } catch {
    return failure("Could not open the private upload link", 503);
  }
}

export async function onRequestPost({ request, env }) {
  try { assertOrigin(request); } catch { return failure("Request origin does not match website", 403); }
  try {
    const { bucket, jobId, link } = linkRequest(request, env);
    if (!bucket) return failure("Photo uploads are temporarily unavailable", 503);
    const access = await link;
    if (!access) return failure("This upload link has expired or is no longer available", 404);
    const mime = request.headers.get("Content-Type");
    if (!photoTypes.has(mime)) return failure("Choose a JPG, PNG or WebP photograph", 415);
    const bytes = await boundedPhoto(request);
    if (!bytes?.byteLength) return failure("Choose a photograph no larger than 20 MB", 413);
    const extension = sniffMedia(bytes, mime);
    if (!extension) return failure("This file is not a supported photograph", 415);
    const digest = await photoDigest(bytes);
    if (access.record.filePath) return access.record.digest === digest ? json({ received: true })
      : failure("This link has already received its photograph", 409);
    const key = "studio-jobs/" + jobId + "/original/" + crypto.randomUUID() + extension;
    await bucket.put(key, bytes, {
      httpMetadata: { contentType: mime },
      customMetadata: { jobId, kind: "original", source: "client-photo" },
    });
    const record = { ...access.record, filePath: "r2://" + key, digest };
    let saved;
    try {
      saved = await writePhotoLink(bucket, jobId, record, access);
    } catch (error) {
      const latest = await readPhotoLink(bucket, jobId).catch(() => null);
      if (latest?.record.filePath === record.filePath) return json({ received: true }, 201);
      // A failed response can follow a successful write. Preserve the original unless
      // a later record proves this object never became the accepted photograph.
      if (latest && latest.revision !== access.revision) await bucket.delete(key);
      throw error;
    }
    if (!saved) await bucket.delete(key);
    return saved ? json({ received: true }, 201) : failure("This upload request changed. Reopen the link and check its status.", 409);
  } catch {
    return failure("Could not confirm the photo upload. Try the same file again.", 503);
  }
}