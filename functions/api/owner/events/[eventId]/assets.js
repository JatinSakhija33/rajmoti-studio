import { trustedProcessorOrigin } from "../../../../_lib/cloud-dispatch.js";
import { assertOrigin, json, readLimitedJson } from "../../../../_lib/security.js";
import {
  ownerCatalogue,
  uuid,
  deliveryError,
  privateFailure,
} from "../../../../_lib/event-catalogue.js";
export async function onRequestGet({ request, env, params }) {
  try {
    const owner = await ownerCatalogue(request, env),
      id = uuid(params.eventId);
    const search = new URL(request.url).searchParams;
    const limit = Number(search.get("limit") || 48);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      throw deliveryError("Page size must be 1–100.", 400);
    const cursor = search.get("cursor");
    if (cursor) uuid(cursor);
    const query = new URLSearchParams({
      event_id: "eq." + id,
      select: "id,filename,bytes,mime,review_state,ingestion_state",
      order: "id",
      limit: String(limit + 1),
      ...(cursor ? { id: "gt." + cursor } : {}),
    });
    const rows = await owner.request("event_media_assets?" + query);
    const assets = rows.slice(0, limit);
    return json({ assets, cursor: rows.length > limit ? assets.at(-1).id : null });
  } catch (error) {
    return privateFailure(error);
  }
}
export async function onRequestPost({ request, env, params }) {
  try {
    const owner = await ownerCatalogue(request, env);
    assertOrigin(request);
    const id = uuid(params.eventId),
      body = await readLimitedJson(request, 2048),
      operationId = uuid(body.requestId);
    if (
      typeof body.filename !== "string" ||
      !body.filename.trim() ||
      body.filename.length > 255 ||
      !["image/jpeg", "image/png", "image/webp"].includes(body.mime) ||
      !Number.isSafeInteger(body.bytes) ||
      body.bytes < 1 ||
      !Number.isSafeInteger(body.previewBytes) ||
      body.previewBytes < 1 ||
      body.previewBytes > 307200 ||
      !/^([a-f0-9]{64})$/.test(body.sha256) ||
      !/^([a-f0-9]{64})$/.test(body.previewSha256)
    )
      throw deliveryError("Use a supported photograph and a JPEG or WebP preview up to 300 KiB.");
    if (body.bytes > 25 * 1024 * 1024) throw deliveryError("Choose an original up to 25 MiB.", 413);
    if (
      body.bytes > 10 * 1024 * 1024 &&
      (!trustedProcessorOrigin(env) || env.CLOUD_PROCESSOR_SECRET.length < 32)
    )
      throw deliveryError("Originals over 10 MiB need a configured cloud quality worker.", 413);
    if (body.previewMime && !["image/jpeg", "image/webp"].includes(body.previewMime))
      throw deliveryError("Use a processed JPEG or WebP preview.");
    const project = (
      await owner.request(
        "event_projects?id=eq." +
          id +
          "&select=id,lifecycle,original_connection_id,archive_folder_state&limit=1",
      )
    )[0];
    if (project?.lifecycle === "archived")
      throw deliveryError("Restore the archived event before adding photographs.", 409);
    if (!project?.original_connection_id || project.archive_folder_state !== "ready")
      throw deliveryError("Choose private storage and finish its folder setup first.", 409);
    await owner.rpc(
      env.GENESIS_QUOTAS_ENABLED === "true" ? "event_prepare_upload_v3" : "event_prepare_upload_v2",
      {
        p_id: operationId,
        p_event: id,
        p_connection: project.original_connection_id,
        p_hash: body.sha256,
        p_bytes: body.bytes,
        p_filename: body.filename,
        p_mime: body.mime,
        p_preview_hash: body.previewSha256,
        p_preview_bytes: body.previewBytes,
        p_preview_mime: body.previewMime || "image/jpeg",
      },
    );
    const canonical = await owner.rpc("event_link_shared_upload_v1", { p_session: operationId });
    return json(
      {
        uploadId: operationId,
        assetId: canonical.asset_id,
        statusUrl: "/api/owner/events/" + id + "/uploads/" + operationId,
      },
      201,
    );
  } catch (error) {
    return privateFailure(error);
  }
}
