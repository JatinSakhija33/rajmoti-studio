import { assertOrigin, failure, json, requireOwner } from "../../_lib/security.js";
import { photoDigest, photoLinkToken, readPhotoLink, studioPhotoStatus, validPhotoJob, writePhotoLink } from "../../_lib/photo-intake.js";

export async function onRequestGet({ request, env }) {
  try {
    await requireOwner(request, env);
    const bucket = env.STUDIO_PRIVATE_FILES;
    if (!bucket) return json({ configured: false, status: "inactive", expiresAt: null, filePath: null });
    const jobId = new URL(request.url).searchParams.get("job");
    if (!validPhotoJob(jobId)) return failure("Choose a saved studio job", 400);
    return json(studioPhotoStatus(await readPhotoLink(bucket, jobId)));
  } catch (error) {
    return failure(error.status ? error.message : "Could not check the private upload request", error.status || 503);
  }
}

export async function onRequestPost({ request, env }) {
  try { assertOrigin(request); } catch { return failure("Request origin does not match website", 403); }
  try {
    const owner = await requireOwner(request, env);
    const bucket = env.STUDIO_PRIVATE_FILES;
    if (!bucket) return failure("Private photo storage is not connected", 503);
    const url = new URL(request.url);
    const jobId = url.searchParams.get("job");
    const action = url.searchParams.get("action");
    if (!validPhotoJob(jobId) || !["create", "revoke"].includes(action)) return failure("Choose a saved job and upload action", 400);
    const current = await readPhotoLink(bucket, jobId);
    if (action === "revoke") {
      if (!current) return json(studioPhotoStatus(null));
      const record = { ...current.record, revoked: true, updatedBy: owner };
      if (!await writePhotoLink(bucket, jobId, record, current)) return failure("This request changed. Check its status again.", 409);
      return json(studioPhotoStatus({ record }));
    }
    if (current?.record.filePath) return failure("This job has already received its customer photo", 409);
    const token = photoLinkToken();
    const record = { tokenHash: await photoDigest(token), expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, updatedBy: owner };
    if (!await writePhotoLink(bucket, jobId, record, current)) return failure("This request changed. Check its status again.", 409);

    const link = new URL("/client-photo", url);
    link.hash = new URLSearchParams({ job: jobId, token }).toString();
    return json({ ...studioPhotoStatus({ record }), link: link.href }, 201);
  } catch (error) {
    return failure(error.status ? error.message : "Could not change the private upload request", error.status || 503);
  }
}