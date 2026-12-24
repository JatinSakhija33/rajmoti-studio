import { assertOrigin, failure, json, readLimitedJson, requireOwner } from "../../_lib/security.js";
import { EventCatalogue, privateFailure } from "../../_lib/event-catalogue.js";

function cleanId(value) {
  if (typeof value !== "string" || !/^[a-z0-9-]{2,64}$/.test(value.trim())) {
    throw Object.assign(new Error("Invalid identifier (use lowercase letters, numbers, hyphens)."), { status: 400 });
  }
  return value.trim();
}

export async function onRequestPost({ request, env }) {
  try {
    assertOrigin(request);
    await requireOwner(request, env);
    const catalogue = new EventCatalogue(env);
    const body = await readLimitedJson(request, 32768);

    if (body.action === "upsert_deity") {
      const id = cleanId(body.id);
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
      const regionGroup = body.region_group === "all_india" ? "all_india" : "saurashtra";
      const subtitle = typeof body.subtitle === "string" ? body.subtitle.trim().slice(0, 80) : "";
      const imageUrl = typeof body.image_url === "string" && body.image_url.trim().startsWith("/")
        ? body.image_url.trim().slice(0, 240)
        : null;
      if (name.length < 2) return failure("Deity name is required.", 400);

      const saved = await catalogue.request(
        "devotional_deities?on_conflict=id",
        "POST",
        [{
          id,
          name,
          region_group: regionGroup,
          subtitle,
          image_url: imageUrl,
          sort_order: Number.isSafeInteger(body.sort_order) ? body.sort_order : 50,
          active: body.active !== false,
          updated_at: new Date().toISOString(),
        }],
        "resolution=merge-duplicates,return=representation",
      );
      return json({ deity: saved[0] ?? null });
    }

    if (body.action === "delete_deity") {
      const id = cleanId(body.id);
      await catalogue.request(`devotional_deities?id=eq.${id}`, "PATCH", {
        active: false,
        updated_at: new Date().toISOString(),
      });
      return json({ removed: id });
    }

    if (body.action === "upsert_pricing") {
      const id = cleanId(body.id);
      const priceInr = Number(body.price_inr);
      if (!Number.isSafeInteger(priceInr) || priceInr < 1 || priceInr > 500000) {
        return failure("Price must be a valid rupee amount.", 400);
      }
      const saved = await catalogue.request(
        "devotional_frame_pricing?on_conflict=id",
        "POST",
        [{
          id,
          size_code: typeof body.size_code === "string" ? body.size_code.trim().slice(0, 20) : "18x24",
          size_label: typeof body.size_label === "string" ? body.size_label.trim().slice(0, 40) : "18 x 24 Inch",
          finish_code: typeof body.finish_code === "string" ? body.finish_code.trim().slice(0, 20) : "simple",
          finish_label: typeof body.finish_label === "string" ? body.finish_label.trim().slice(0, 140) : "Simple Frame",
          price_inr: priceInr,
          sku: typeof body.sku === "string" ? body.sku.trim().slice(0, 40) : id.toUpperCase(),
          sort_order: Number.isSafeInteger(body.sort_order) ? body.sort_order : 50,
          active: body.active !== false,
          updated_at: new Date().toISOString(),
        }],
        "resolution=merge-duplicates,return=representation",
      );
      return json({ pricing: saved[0] ?? null });
    }

    return failure("Unsupported devotional catalogue action.", 400);
  } catch (error) {
    return privateFailure(error);
  }
}
