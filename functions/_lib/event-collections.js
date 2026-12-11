import { uuid, deliveryError } from "./event-catalogue.js";
export function collectionPage(params) {
  const raw = params.get("limit");
  const limit = raw === null ? 24 : Number(raw);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 48) throw deliveryError("Choose a page size from 1 to 48.");
  return { limit, after: params.has("cursor") ? uuid(params.get("cursor")) : null };
}
export function collectionName(value) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 120 || /[\x00-\x1f\x7f]/.test(value)) throw deliveryError("Choose a collection name up to 120 characters.");
  return value.trim();
}
export function associationBatch(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 500 || new Set(value).size !== value.length) throw deliveryError("Choose up to 500 distinct photographs.");
  return value.map(uuid);
}
