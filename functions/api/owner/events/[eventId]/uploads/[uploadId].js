import { verifyIndexUpload } from "../../../../../_lib/index-upload.js";
import { ensureCloudWorkerSession } from "../../../../../_lib/event-worker.js";
import { assertOrigin, json } from "../../../../../_lib/security.js";
import { privateFailure, deliveryError } from "../../../../../_lib/event-catalogue.js";
import {
  ownerUpload,
  withUploadLease,
  inspectVariant,
  readChunk,
  verifyUploadedVariant,
} from "../../../../../_lib/event-uploads.js";
export async function onRequestGet({ request, env, params }) {
  try {
    const upload = await ownerUpload(request, env, params.eventId, params.uploadId);
    if (upload.session.state === "committed")
      return json({
        state: "verified",
        ...(upload.session.upload_kind === "index"
          ? { indexId: upload.session.canonical_index_id }
          : { assetId: upload.session.canonical_asset_id }),
      });
    return await withUploadLease(upload, env, async ({ transfer, save }) => {
      if (upload.session.upload_kind === "index") {
        const index = await inspectVariant(upload, "index", transfer, save, false);
        return json({
          state: "transferring",
          indexOffset: index.offset,
          chunkBytes:
            upload.storage.getCapabilities().chunkMultiple *
            (upload.storage.getCapabilities().chunkRequestMultiple || 5),
        });
      }
      const original = await inspectVariant(upload, "original", transfer, save, false),
        preview = await inspectVariant(upload, "preview", transfer, save, false);
      return json({
        state: "transferring",
        originalOffset: original.offset,
        previewOffset: preview.offset,
        chunkBytes:
          upload.storage.getCapabilities().chunkMultiple *
          (upload.storage.getCapabilities().chunkRequestMultiple || 5),
      });
    });
  } catch (error) {
    return privateFailure(error);
  }
}
export async function onRequestPut({ request, env, params }) {
  try {
    assertOrigin(request);
    const upload = await ownerUpload(request, env, params.eventId, params.uploadId),
      url = new URL(request.url),
      variant = url.searchParams.get("variant"),
      offset = Number(url.searchParams.get("offset"));
    if (
      !["original", "preview", "index"].includes(variant) ||
      !/^\d+$/.test(url.searchParams.get("offset") || "") ||
      !Number.isSafeInteger(offset)
    )
      throw deliveryError("Invalid upload chunk");
    if (
      upload.session.upload_kind === "index" &&
      (env.EVENT_FACE_INDEXING_ENABLED !== "true" || env.GENESIS_QUOTAS_ENABLED !== "true")
    )
      throw deliveryError("Index processing is paused.", 503);
    if (upload.session.state === "committed") {
      await request.body?.cancel();
      return json({
        state: "verified",
        ...(upload.session.upload_kind === "index"
          ? { indexId: upload.session.canonical_index_id }
          : { assetId: upload.session.canonical_asset_id }),
      });
    }
    if (upload.archived) {
      await request.body?.cancel();
      throw deliveryError(
        "Restore the archived event before transferring more bytes. Existing progress is preserved.",
        409,
      );
    }
    return await withUploadLease(upload, env, async ({ transfer, save }) => {
      const current = await inspectVariant(upload, variant, transfer, save);
      if (current.complete || offset < current.offset) {
        await request.body?.cancel();
        return json({ offset: current.offset, complete: current.complete });
      }
      if (offset !== current.offset)
        throw deliveryError("Refresh confirmed upload progress before retrying.", 409);
      const length = Number(request.headers.get("Content-Length")),
        max =
          upload.storage.getCapabilities().chunkMultiple *
          (upload.storage.getCapabilities().chunkRequestMultiple || 5);
      if (offset + length > current.details.bytes)
        throw deliveryError("Upload exceeds the expected size", 413);
      const bytes = await readChunk(request, length, max),
        result = await upload.storage.uploadChunk(current.transfer, bytes, offset, length);
      await save();
      const acknowledged = /^bytes=0-(\d+)$/.exec(result.received || "");
      const next = result.complete
        ? current.details.bytes
        : acknowledged
          ? Number(acknowledged[1]) + 1
          : Number(result.nextExpectedRanges?.[0]?.split("-")[0]);
      if (!Number.isSafeInteger(next) || next <= offset || next > offset + length)
        throw deliveryError("Provider did not acknowledge this chunk. Refresh its progress.", 409);
      return json({ offset: next, complete: result.complete });
    });
  } catch (error) {
    return privateFailure(error);
  }
}
export async function onRequestPost({ request, env, params, waitUntil }) {
  try {
    assertOrigin(request);
    const upload = await ownerUpload(request, env, params.eventId, params.uploadId);
    if (upload.session.state === "committed")
      return json({
        state: "verified",
        ...(upload.session.upload_kind === "index"
          ? { indexId: upload.session.canonical_index_id }
          : { assetId: upload.session.canonical_asset_id }),
        reused: true,
      });
    return await withUploadLease(upload, env, async ({ transfer, save, checkpoint, lease }) => {
      if (upload.session.upload_kind === "index") {
        if (env.EVENT_FACE_INDEXING_ENABLED !== "true" || env.GENESIS_QUOTAS_ENABLED !== "true")
          throw deliveryError("Index processing is paused.", 503);
        const index = await inspectVariant(upload, "index", transfer, save);
        if (!index.complete)
          throw deliveryError("Upload every index chunk before verification.", 409);
        const indexId = await verifyIndexUpload(upload, index, { checkpoint, lease });
        return json({ state: "verified", indexId }, 201);
      }
      const original = await inspectVariant(upload, "original", transfer, save),
        preview = await inspectVariant(upload, "preview", transfer, save);
      if (!original.complete || !preview.complete)
        throw deliveryError("Upload every confirmed chunk before verification.", 409);
      const archived = await verifyUploadedVariant(upload, original, "original"),
        thumbnail = await verifyUploadedVariant(upload, preview, "preview");
      await checkpoint({ state: "verified" });
      const assetId = await upload.catalogue.rpc(
        upload.session.use_shared_objects
          ? "event_commit_shared_asset_v1"
          : upload.session.quota_reservation_id
            ? "event_commit_processed_asset_v3"
            : "event_commit_processed_asset_v2",
        {
          p_session: upload.session.id,
          p_original: archived,
          p_preview: thumbnail,
          p_lease: lease,
        },
      );

      // Ensure persistent quality processing job exists, coalesce notifications, and report honest dispatch state.
      let processingState = "queued";
      await upload.catalogue
        .rpc("event_enqueue_quality_v1", { p_event: params.eventId, p_limit: 500 })
        .catch(() => {});

      if (env.CLOUD_PROCESSOR_URL && env.CLOUD_PROCESSOR_SECRET) {
        try {
          const target = new URL(env.CLOUD_PROCESSOR_URL);
          if (target.protocol === "https:") {
            // Coalesce per-event notifications so 5,000 uploads don't trigger 5,000 executions.
            const active = await upload.catalogue
              .request(
                "event_worker_sessions?" +
                  new URLSearchParams({
                    event_id: "eq." + params.eventId,
                    revoked_at: "is.null",
                    last_seen_at: "gt." + new Date(Date.now() - 15_000).toISOString(),
                    select: "id",
                    limit: "1",
                  }),
              )
              .catch(() => []);

            if (Array.isArray(active) && active.length > 0) {
              processingState = "queued_coalesced";
            } else {
              const dispatchRes = await fetch(target.origin + "/process-event", {
                method: "POST",
                headers: {
                  Authorization: "Bearer " + env.CLOUD_PROCESSOR_SECRET,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  eventId: params.eventId,
                  assetId,
                  reason: "verified_upload",
                  biometrics: false,
                }),
                signal: AbortSignal.timeout(2500),
              });
              if (dispatchRes.ok) {
                processingState = "dispatched";
                await ensureCloudWorkerSession(
                  upload.catalogue,
                  params.eventId,
                  env.CLOUD_PROCESSOR_SECRET,
                  true,
                ).catch(() => {});
              } else {
                processingState = "queued_dispatch_failed";
              }
            }
          }
        } catch {
          // Never report dispatched if the handshake failed or timed out; job stays persistently queued.
          processingState = "queued_dispatch_failed";
        }
      }

      return json(
        { assetId, state: "verified", publication: "unreviewed", processing: processingState },
        201,
      );
    });
  } catch (error) {
    return privateFailure(error);
  }
}
