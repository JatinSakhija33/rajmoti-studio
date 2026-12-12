import {
  EventCatalogue,
  deliveryError,
  hashSecret,
  ownerCatalogue,
  uuid,
} from "./event-catalogue.js";
import { validateMetrics, VISION_VERSION } from "./vision-quality.js";
export const MEDIA_RECIPE = "genesis-media-v1";
export const WORKER_PROTOCOL = "rajmoti-event-worker-v1";
export const LEASE_SECONDS = 90;

export async function ensureCloudWorkerSession(catalogue, eventId, secret, touch = false) {
  const tokenHash = await hashSecret("cloud:" + eventId + ":" + secret);
  const existing = await catalogue.request(
    "event_worker_sessions?" +
      new URLSearchParams({
        event_id: "eq." + eventId,
        token_hash: "eq." + tokenHash,
        revoked_at: "is.null",
        expires_at: "gt." + new Date().toISOString(),
        select: "id,event_id,owner_id,mode,expires_at,last_seen_at",
        limit: "1",
      }),
  );
  if (existing[0]) {
    if (touch) {
      await catalogue
        .request(
          "event_worker_sessions?id=eq." + existing[0].id,
          "PATCH",
          { last_seen_at: new Date().toISOString() },
        )
        .catch(() => {});
    }
    return existing[0];
  }

  const admins = await catalogue.request("user_roles?role=eq.admin&select=user_id&limit=1");
  if (!admins[0]?.user_id) {
    throw deliveryError("No approved studio administrator role found for cloud processing", 403);
  }
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const created = await catalogue.request(
    "event_worker_sessions",
    "POST",
    {
      event_id: eventId,
      owner_id: admins[0].user_id,
      token_hash: tokenHash,
      mode: "quality-only",
      expires_at: expiresAt,
      last_seen_at: new Date().toISOString(),
    },
    "return=representation",
  );
  return created[0];
}
export async function ownerEvent(request, env, eventId) {
  const owner = await ownerCatalogue(request, env),
    id = uuid(eventId);
  const rows = await owner.request(
    "event_projects?" + new URLSearchParams({ id: "eq." + id, select: "id,lifecycle", limit: "1" }),
  );
  if (!rows[0]) throw deliveryError("Event unavailable", 404);
  return { event: rows[0], catalogue: new EventCatalogue(env) };
}
export async function activeWorker(request, env, eventId) {
  const id = uuid(eventId),
    token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
  if (!token || !/^[a-f0-9]{64}$/.test(token))
    throw deliveryError("An event-scoped worker pairing is required", 401);
  const catalogue = new EventCatalogue(env);
  const rows = await catalogue.request(
    "event_worker_sessions?" +
      new URLSearchParams({
        event_id: "eq." + id,
        token_hash: "eq." + (await hashSecret(token)),
        select: "id,event_id,owner_id,mode,expires_at,revoked_at",
        limit: "1",
      }),
  );
  const session = rows[0];
  if (
    !session ||
    session.mode !== "quality-only" ||
    session.revoked_at ||
    Date.parse(session.expires_at) <= Date.now()
  )
    throw deliveryError("Worker pairing expired or was revoked", 403);
  if (!(await catalogue.rpc("event_worker_scope_v1", { p_event: id, p_worker: session.id })))
    throw deliveryError("Worker owner no longer has studio access", 403);
  return { id, session, catalogue };
}
function integer(value, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw deliveryError("Invalid media dimensions or byte budget");
  return value;
}
function fields(value, allowed) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  )
    throw deliveryError("Unsupported analysis fields");
}
export function safeMediaResult(value) {
  fields(value, [
    "schemaVersion",
    "recipe",
    "metricsSchema",
    "eventId",
    "assetId",
    "sha256",
    "metrics",
    "metadata",
    "preview",
    "modelVersions",
  ]);
  if (
    value.schemaVersion !== MEDIA_RECIPE ||
    value.recipe !== MEDIA_RECIPE ||
    value.metricsSchema !== VISION_VERSION ||
    !/^[a-f0-9]{64}$/.test(value.sha256)
  )
    throw deliveryError("Unsupported media result version");
  fields(value.metrics, [
    "dhash",
    "laplacian",
    "regional",
    "tenengrad",
    "texture",
    "shadow",
    "highlight",
    "median",
    "contrast",
  ]);
  const metrics = validateMetrics(value.metrics);
  fields(value.metadata, ["format", "width", "height", "orientation", "exifDatetimeOriginal"]);
  if (!["JPEG", "PNG", "WEBP"].includes(value.metadata.format))
    throw deliveryError("Unsupported original format");
  const width = integer(value.metadata.width, 3, 40000000),
    height = integer(value.metadata.height, 3, 40000000);
  if (width * height > 40000000) throw deliveryError("Original pixel budget exceeded");
  const metadata = {
    format: value.metadata.format,
    width,
    height,
    orientation: integer(value.metadata.orientation, 1, 8),
  };
  if (value.metadata.exifDatetimeOriginal !== undefined) {
    if (
      typeof value.metadata.exifDatetimeOriginal !== "string" ||
      !/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(value.metadata.exifDatetimeOriginal)
    )
      throw deliveryError("Invalid capture-time metadata");
    metadata.exifDatetimeOriginal = value.metadata.exifDatetimeOriginal;
  }
  fields(value.preview, ["recipe", "sha256", "bytes", "width", "height", "mime"]);
  if (
    value.preview.recipe !== "genesis-preview-jpeg-480-v1" ||
    value.preview.mime !== "image/jpeg" ||
    !/^[a-f0-9]{64}$/.test(value.preview.sha256)
  )
    throw deliveryError("Unsupported processed preview");
  const preview = {
    recipe: value.preview.recipe,
    sha256: value.preview.sha256,
    mime: "image/jpeg",
    bytes: integer(value.preview.bytes, 1, 307200),
    width: integer(value.preview.width, 1, 480),
    height: integer(value.preview.height, 1, 480),
  };
  fields(value.modelVersions, ["quality", "decoder", "pretrainedModels"]);
  if (
    value.modelVersions.quality !== VISION_VERSION ||
    !/^Pillow-[0-9.]{3,20}$/.test(value.modelVersions.decoder) ||
    !Array.isArray(value.modelVersions.pretrainedModels) ||
    value.modelVersions.pretrainedModels.length !== 0
  )
    throw deliveryError("Only the permitted quality recipe is supported");
  return {
    schemaVersion: MEDIA_RECIPE,
    recipe: MEDIA_RECIPE,
    metricsSchema: VISION_VERSION,
    eventId: uuid(value.eventId),
    assetId: uuid(value.assetId),
    sha256: value.sha256,
    metrics,
    metadata,
    preview,
    modelVersions: {
      quality: VISION_VERSION,
      decoder: value.modelVersions.decoder,
      pretrainedModels: [],
    },
  };
}
