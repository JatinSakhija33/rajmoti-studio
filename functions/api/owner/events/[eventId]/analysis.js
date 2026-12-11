import { json } from "../../../../_lib/security.js";
import { privateFailure, uuid, deliveryError } from "../../../../_lib/event-catalogue.js";
import { ownerEvent, MEDIA_RECIPE } from "../../../../_lib/event-worker.js";
export async function onRequestGet({ request, env, params }) {
  try {
    const { event, catalogue } = await ownerEvent(request, env, params.eventId);
    const query = new URL(request.url).searchParams,
      limit = Number(query.get("limit") || 24);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50)
      throw deliveryError("Choose 1–50 analysis records");
    const filter = new URLSearchParams({
      event_id: "eq." + event.id,
      kind: "eq.quality",
      recipe_version: "eq." + MEDIA_RECIPE,
      select: "asset_id,source_sha256,metrics,metadata,preview,model_versions,processed_at",
      order: "asset_id",
      limit: String(limit + 1),
    });
    if (query.has("after")) filter.set("asset_id", "gt." + uuid(query.get("after")));
    const rows = await catalogue.request("event_analysis_results?" + filter);
    return json({
      items: rows.slice(0, limit),
      nextCursor: rows.length > limit ? rows[limit - 1].asset_id : null,
      biometrics: false,
    });
  } catch (error) {
    return privateFailure(error);
  }
}
