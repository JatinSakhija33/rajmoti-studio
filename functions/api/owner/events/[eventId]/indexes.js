import { assertOrigin, json, readLimitedJson } from "../../../../_lib/security.js";
import {
  ownerCatalogue,
  EventCatalogue,
  privateFailure,
  uuid,
  deliveryError,
} from "../../../../_lib/event-catalogue.js";
import { storageForLocation } from "../../../../_lib/storage-connections.js";
import { inspectPrivateIndex, readPrivateIndex } from "../../../../_lib/private-face-index.js";
export async function onRequestPost({ request, env, params }) {
  try {
    const owner = await ownerCatalogue(request, env);
    assertOrigin(request);
    if (env.EVENT_FACE_PRIVACY_ENABLED !== "true" || env.EVENT_FACE_INDEXING_ENABLED !== "true")
      throw deliveryError("Private face indexing awaits model and staging approval.", 503);
    const eventId = uuid(params.eventId),
      body = await readLimitedJson(request, 2048),
      modelId = uuid(body.modelId);
    if (
      typeof body.providerFileId !== "string" ||
      !body.providerFileId ||
      body.providerFileId.length > 512 ||
      !Number.isSafeInteger(body.bytes) ||
      body.bytes < 12 ||
      body.bytes > 9 * 1024 * 1024 ||
      !/^([a-f0-9]{64})$/.test(body.sha256)
    )
      throw deliveryError("Invalid private index reference");
    const project = (
      await owner.request(
        "event_projects?id=eq." +
          eventId +
          "&select=tenant_id,original_connection_id,archive_folder_state,face_consent_enabled",
      )
    )[0];
    if (
      !project?.face_consent_enabled ||
      !project.tenant_id ||
      !project.original_connection_id ||
      project.archive_folder_state !== "ready"
    )
      throw deliveryError("Set validated photographer storage before registering indexes.", 409);
    const catalogue = new EventCatalogue(env),
      model = (await catalogue.request("genesis_models?id=eq." + modelId + "&select=*"))[0];
    if (!model?.commercial_approved)
      throw deliveryError("The index model has no commercial approval.", 409);
    const connection = await catalogue.connection(project.original_connection_id),
      root = (
        await catalogue.request(
          "event_storage_roots?event_id=eq." +
            eventId +
            "&connection_id=eq." +
            connection.id +
            "&setup_state=eq.ready&select=provider_folder_id",
        )
      )[0];
    if (!root) throw deliveryError("The private event folder is unavailable.", 409);
    const storage = await storageForLocation(env, catalogue, {
      provider: connection.provider,
      connection_id: connection.id,
    });
    const metadata = await storage.getMetadata(body.providerFileId);
    const contained =
      connection.provider === "b2"
        ? body.providerFileId.startsWith(root.provider_folder_id + "/indexes/")
        : metadata.parents?.includes(root.provider_folder_id);
    if (!contained || metadata.bytes !== body.bytes)
      throw deliveryError("The index belongs to a different private event folder.", 409);
    const response = await storage.openRead({
      file_id: metadata.id,
      bytes: metadata.bytes,
      provider_version: metadata.version,
    });
    if (response.status !== 200 || !response.body)
      throw deliveryError("The private index could not be verified.", 503);
    const bytes = await readPrivateIndex(response.body, body.bytes),
      index = inspectPrivateIndex(bytes, body.sha256, {
        format: "genesis-index-v1",
        tenant_id: project.tenant_id,
        event_id: eventId,
        model_sha256: model.weight_sha256,
        preprocessing: model.preprocessing,
        dimension: model.dimension,
        precision: "float32",
      });
    index.rank([1, ...Array(model.dimension - 1).fill(0)], [], 1);
    if (
      !(await catalogue.rpc("event_validate_index_assets_v3", {
        p_event: eventId,
        p_assets: [...new Set(index.assets)],
      }))
    )
      throw deliveryError("The index references photographs outside this event.", 409);
    const verifiedOwner = await fetch(owner.url + "/auth/v1/user", { headers: owner.headers });
    if (!verifiedOwner.ok) throw deliveryError("Sign in again as the studio owner.", 401);
    const actor = uuid((await verifiedOwner.json()).id);
    const id = await catalogue.rpc("event_register_face_index_v3", {
      p_event: eventId,
      p_model: modelId,
      p_connection: connection.id,
      p_file: metadata.id,
      p_version: metadata.version,
      p_sha: body.sha256,
      p_bytes: body.bytes,
      p_faces: index.header.rows,
      p_precision: "float32",
      p_actor: actor,
    });
    return json({ indexId: id, verified: true, faceCount: index.header.rows }, 201);
  } catch (error) {
    return privateFailure(error);
  }
}
