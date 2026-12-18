import { assertOrigin, json, readLimitedJson } from "../../../../_lib/security.js";
import {
  ownerCatalogue,
  uuid,
  privateFailure,
  deliveryError,
} from "../../../../_lib/event-catalogue.js";
export async function onRequestPost({ request, env, params }) {
  try {
    const owner = await ownerCatalogue(request, env);
    assertOrigin(request);
    if (env.EVENT_FACE_PRIVACY_ENABLED !== "true" || env.EVENT_FACE_INDEXING_ENABLED !== "true" || env.GENESIS_QUOTAS_ENABLED !== "true")
      throw deliveryError(
        "Private index uploads await validated model, tenant quotas and staging configuration.",
        503,
      );
    const body = await readLimitedJson(request, 2048),
      eventId = uuid(params.eventId),
      id = uuid(body.requestId),
      model = uuid(body.modelId);
    if (
      !/^([a-f0-9]{64})$/.test(body.sha256) ||
      !Number.isSafeInteger(body.bytes) ||
      body.bytes < 12 ||
      body.bytes > 9 * 1024 * 1024 ||
      typeof body.filename !== "string" ||
      !body.filename ||
      body.filename.length > 255
    )
      throw deliveryError("Use a bounded verified-index manifest");
    const [project] = await owner.request("event_projects?id=eq." + eventId + "&select=face_consent_enabled");
    if (!project?.face_consent_enabled) throw deliveryError("Event consent is disabled.", 403);
    await owner.rpc("event_prepare_index_upload_v3", {
      p_id: id,
      p_event: eventId,
      p_model: model,
      p_hash: body.sha256,
      p_bytes: body.bytes,
      p_filename: body.filename,
    });
    return json(
      { uploadId: id, statusUrl: "/api/owner/events/" + eventId + "/uploads/" + id },
      201,
    );
  } catch (error) {
    return privateFailure(error);
  }
}
