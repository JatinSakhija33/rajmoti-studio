import { deliveryError } from "./event-catalogue.js";
import { inspectPrivateIndex, readPrivateIndex } from "./private-face-index.js";
export async function verifyIndexUpload(upload, completed, { checkpoint, lease }) {
  const { session, catalogue, storage } = upload;
  const project = (
    await catalogue.request("event_projects?id=eq." + session.event_id + "&select=tenant_id")
  )[0];
  const model = (
    await catalogue.request("genesis_models?id=eq." + session.model_id + "&select=*")
  )[0];
  if (!model?.commercial_approved || project?.tenant_id !== session.tenant_id)
    throw deliveryError("Index model or photographer scope changed.", 409);
  const metadata = completed.metadata,
    response = await storage.openRead({
      file_id: metadata.id,
      bytes: Number(session.expected_bytes),
      provider_version: metadata.version,
    });
  if (response.status !== 200 || !response.body)
    throw deliveryError("The private index is unavailable.", 503);
  const bytes = await readPrivateIndex(response.body, Number(session.expected_bytes)),
    index = inspectPrivateIndex(bytes, session.expected_sha256, {
      format: "genesis-index-v1",
      tenant_id: session.tenant_id,
      event_id: session.event_id,
      model_sha256: model.weight_sha256,
      preprocessing: model.preprocessing,
      dimension: model.dimension,
      precision: "float32",
    });
  index.rank([1, ...Array(model.dimension - 1).fill(0)], [], 1);
  if (
    !(await catalogue.rpc("event_validate_index_assets_v3", {
      p_event: session.event_id,
      p_assets: [...new Set(index.assets)],
    }))
  )
    throw deliveryError("The index references another event.", 409);
  await checkpoint({ state: "verified" });
  return catalogue.rpc("event_commit_index_upload_v3", {
    p_upload: session.id,
    p_lease: lease,
    p_file: metadata.id,
    p_version: metadata.version,
    p_faces: index.header.rows,
  });
}
