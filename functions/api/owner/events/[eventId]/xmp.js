import { json } from "../../../../_lib/security.js";
import { ownerCatalogue, privateFailure, uuid } from "../../../../_lib/event-catalogue.js";
import { buildLightroomXmp, xmpSidecarFilename } from "../../../../_lib/xmp-export.js";

export async function onRequestGet({ request, env, params }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    const eventId = uuid(params.eventId);
    const url = new URL(request.url);
    const source = url.searchParams.get("source") === "culling" ? "culling" : "selections";

    const assets = await catalogue.request(
      "event_media_assets?" +
        new URLSearchParams({
          event_id: "eq." + eventId,
          select: "id,filename,sha256",
          limit: "2000",
        }),
    );
    const assetById = new Map(assets.map((a) => [a.id, a]));

    const sidecars = [];
    if (source === "selections") {
      const selections = await catalogue.request(
        "guest_album_selections?" +
          new URLSearchParams({
            event_id: "eq." + eventId,
            select: "asset_id,rating,note",
            limit: "2000",
          }),
      );
      for (const row of selections) {
        const asset = assetById.get(row.asset_id);
        if (!asset) continue;
        sidecars.push({
          assetId: asset.id,
          originalFilename: asset.filename,
          xmpFilename: xmpSidecarFilename(asset.filename),
          xmp: buildLightroomXmp({
            filename: asset.filename,
            assetId: asset.id,
            sha256: asset.sha256,
            rating: row.rating,
            label: "Green",
            subjects: ["Customer-Selected", ...(row.note ? ["Has-Customer-Note"] : [])],
          }),
        });
      }
    } else {
      const analysis = await catalogue.request(
        "event_analysis_results?" +
          new URLSearchParams({
            event_id: "eq." + eventId,
            select: "asset_id,metrics",
            limit: "2000",
          }),
      );
      for (const row of analysis) {
        const asset = assetById.get(row.asset_id);
        if (!asset) continue;
        const lap = Number(row.metrics?.laplacian || 0);
        const rating = lap >= 80 ? 5 : lap >= 30 ? 3 : 1;
        const label = rating === 5 ? "Green" : rating === 3 ? "Yellow" : "Red";
        sidecars.push({
          assetId: asset.id,
          originalFilename: asset.filename,
          xmpFilename: xmpSidecarFilename(asset.filename),
          xmp: buildLightroomXmp({
            filename: asset.filename,
            assetId: asset.id,
            sha256: asset.sha256,
            rating,
            label,
            subjects: [rating === 5 ? "Genesis-Pick" : rating === 3 ? "Genesis-Alternate" : "Genesis-Review-Blur"],
          }),
        });
      }
    }

    return json({ eventId, source, count: sidecars.length, sidecars });
  } catch (error) {
    return privateFailure(error);
  }
}
