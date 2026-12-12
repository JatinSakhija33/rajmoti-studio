import { assertOrigin, json, readLimitedJson } from "../../_lib/security.js";
import { EventCatalogue, deliveryError, privateFailure, uuid } from "../../_lib/event-catalogue.js";
import { guestContext } from "../../_lib/guest-delivery.js";

const MAX_SELECTIONS = 200;

export async function onRequestGet({ request, env }) {
  try {
    const catalogue = new EventCatalogue(env);
    const { context } = await guestContext(request, env, catalogue);
    const rows = await catalogue.request(
      "guest_album_selections?" +
        new URLSearchParams({
          event_id: "eq." + context.event_id,
          session_id: "eq." + context.session_id,
          select: "asset_id,rating,note,created_at",
          order: "created_at.asc,asset_id.asc",
          limit: String(MAX_SELECTIONS),
        }),
    );
    return json({ selections: rows, eventId: context.event_id });
  } catch (error) {
    return privateFailure(error);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    assertOrigin(request);
    const catalogue = new EventCatalogue(env);
    const { context } = await guestContext(request, env, catalogue);
    const body = await readLimitedJson(request, 8192);
    const assetId = uuid(body.assetId);
    const action = body.action === "remove" ? "remove" : "select";

    if (action === "remove") {
      await catalogue.request(
        "guest_album_selections?" +
          new URLSearchParams({
            event_id: "eq." + context.event_id,
            session_id: "eq." + context.session_id,
            asset_id: "eq." + assetId,
          }),
        "DELETE",
      );
      return json({ assetId, selected: false });
    }

    // Ensure the requested asset is actually granted to this guest session.
    const grants = await catalogue.request(
      "guest_asset_grants?" +
        new URLSearchParams({
          event_id: "eq." + context.event_id,
          session_id: "eq." + context.session_id,
          asset_id: "eq." + assetId,
          select: "asset_id",
          limit: "1",
        }),
    );
    if (!grants[0]) {
      throw deliveryError("This photograph is not authorized for your gallery session.", 403);
    }

    const rating = Number.isInteger(body.rating) && body.rating >= 1 && body.rating <= 5 ? body.rating : 5;
    const note =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim().slice(0, 200)
        : null;

    const existing = await catalogue.request(
      "guest_album_selections?" +
        new URLSearchParams({
          event_id: "eq." + context.event_id,
          session_id: "eq." + context.session_id,
          asset_id: "eq." + assetId,
          select: "asset_id",
          limit: "1",
        }),
    );

    if (existing[0]) {
      await catalogue.request(
        "guest_album_selections?" +
          new URLSearchParams({
            event_id: "eq." + context.event_id,
            session_id: "eq." + context.session_id,
            asset_id: "eq." + assetId,
          }),
        "PATCH",
        { rating, note },
      );
    } else {
      await catalogue.request(
        "guest_album_selections",
        "POST",
        {
          event_id: context.event_id,
          session_id: context.session_id,
          asset_id: assetId,
          rating,
          note,
        },
        "return=minimal",
      );
    }
    return json({ assetId, selected: true, rating });
  } catch (error) {
    return privateFailure(error);
  }
}
