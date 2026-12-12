import {
  EventCatalogue,
  deliveryError,
  randomSecret,
  hashSecret,
  uuid,
} from "./event-catalogue.js";
import { guestContext } from "./guest-delivery.js";
import { storageForLocation } from "./storage-connections.js";
import { inspectPrivateIndex, readPrivateIndex, unitEmbedding } from "./private-face-index.js";
export async function searchGuestFaces(
  request,
  env,
  body,
  { catalogue = new EventCatalogue(env), openStorage = storageForLocation } = {},
) {
  if (
    env.EVENT_FACE_PRIVACY_ENABLED !== "true" ||
    env.EVENT_FACE_SEARCH_ENABLED !== "true" ||
    env.FACE_MODEL_COMMERCIAL_APPROVED !== "true"
  )
    throw deliveryError("Face discovery awaits model approval and staging validation.", 503);
  if (body.consent !== true || body.consentVersion !== "face-search-v1")
    throw deliveryError("Explicit face-search consent is required.");
  const { hash, context } = await guestContext(request, env, catalogue);
  const project = (
    await catalogue.request(
      "event_projects?id=eq." + uuid(context.event_id) + "&select=tenant_id,face_consent_enabled",
    )
  )[0];
  if (!project?.face_consent_enabled)
    throw deliveryError("Face search is disabled for this event.", 403);
  if (!project?.tenant_id)
    throw deliveryError("This event has no validated photographer tenant.", 503);
  const tenant = (
    await catalogue.request(
      "photographer_tenants?id=eq." + uuid(project.tenant_id) + "&select=search_enabled",
    )
  )[0];
  if (!tenant?.search_enabled)
    throw deliveryError("Face discovery is disabled for this photographer.", 503);
  const model = (
    await catalogue.request("genesis_models?id=eq." + uuid(body.modelId) + "&select=*")
  )[0];
  if (
    !model?.commercial_approved ||
    !model.recognition_calibrated ||
    !Number.isFinite(model.threshold) ||
    body.modelSha256 !== model.weight_sha256 ||
    body.preprocessing !== model.preprocessing
  )
    throw deliveryError("This model is unavailable or needs recognition calibration.", 503);
  const query = unitEmbedding(body.embedding, model.dimension);
  const budget = await catalogue.rpc("event_claim_face_search_v3", { p_hash: hash });
  if (!budget) throw deliveryError("Guest access ended.", 403);
  if (budget.limited) throw deliveryError("Search limit reached. Try again shortly.", 429, 60);
  if (!(await catalogue.rpc("event_claim_tenant_search_v3", { p_tenant: project.tenant_id })))
    throw deliveryError("This photographer reached the daily search allowance.", 429, 3600);
  const shards = await catalogue.request(
    "event_face_index_shards?event_id=eq." +
      context.event_id +
      "&tenant_id=eq." +
      project.tenant_id +
      "&model_id=eq." +
      model.id +
      "&publication_version=eq." +
      context.access_version +
      "&retired_at=is.null&expires_at=gt." +
      encodeURIComponent(new Date().toISOString()) +
      "&select=*&order=id&limit=17",
  );
  const rowBudget = Number(env.FACE_SEARCH_MAX_ROWS || 8192);
  if (
    !Number.isSafeInteger(rowBudget) ||
    rowBudget < 1 ||
    rowBudget > 65536 ||
    !shards.length ||
    shards.length > 16 ||
    shards.reduce((sum, row) => sum + row.face_count, 0) > rowBudget
  )
    throw deliveryError("This event needs a benchmarked trusted matching capacity setting.", 503);
  const matches = new Map();
  for (const shard of shards) {
    // Reduced precision needs separate labelled accuracy evidence and model approval.
    if (!shard.model_version || shard.model_version !== model.revision)
      throw deliveryError("The index needs a reviewed model revision.", 503);
    if (shard.precision !== "float32")
      throw deliveryError("This index precision requires recognition accuracy approval.", 503);
    const storage = await openStorage(env, catalogue, {
      provider: shard.provider,
      connection_id: shard.connection_id,
    });
    const response = await storage.openRead({
      file_id: shard.provider_file_id,
      bytes: shard.bytes,
      provider_version: shard.provider_version,
    });
    if (response.status !== 200 || !response.body)
      throw deliveryError("The private event index is unavailable.", 503);
    const bytes = await readPrivateIndex(response.body, Number(shard.bytes));
    const index = inspectPrivateIndex(bytes, shard.sha256, {
      format: "genesis-index-v1",
      tenant_id: project.tenant_id,
      event_id: context.event_id,
      model_sha256: model.weight_sha256,
      preprocessing: model.preprocessing,
      dimension: model.dimension,
      precision: shard.precision,
    });
    if (index.header.rows !== shard.face_count)
      throw deliveryError("Index row count changed.", 503);
    const allowed = await catalogue.rpc("event_guest_allowed_assets_v3", {
      p_hash: hash,
      p_assets: [...new Set(index.assets)],
    });
    if (!allowed) throw deliveryError("Guest access ended.", 403);
    for (const [id, score] of index.rank(query, allowed, model.threshold))
      matches.set(id, Math.max(matches.get(id) || -1, score));
  }
  const assets = [...matches]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 100)
    .map((row) => row[0]);
  const token = randomSecret();
  if (
    !(await catalogue.rpc("event_save_face_search_v3", {
      p_hash: hash,
      p_token: await hashSecret(token),
      p_assets: assets,
    }))
  )
    throw deliveryError("The gallery changed during search. Start again.", 409);
  // No scores, vectors, folder IDs or index capabilities leave the trusted matcher.
  return { search: token, count: assets.length, expiresIn: 300, discoveryOnly: true };
}
