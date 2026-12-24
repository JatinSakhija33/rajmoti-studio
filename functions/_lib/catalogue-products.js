import { mergeCatalogue } from "../../src/features/catalogue/catalogue-merge.js";
import seed from "../../src/features/catalogue/seed.json";
import extras from "../../src/features/catalogue/gift-extras.json";

export const seedCatalogue = [...seed.products, ...extras.products];
const categoryIds = new Set([...seed.categories, ...extras.categories].map(({ id }) => id));
export const productsKey = "catalogue-products/v1/overrides.json";
const MAX_PRODUCTS = 600;

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Returns a clean copy of one product, or null if anything about it is unacceptable. */
export function cleanProduct(raw) {
  let ok = isObject(raw);
  if (!ok) return null;
  const text = (value, max, required = false) => {
    const result = typeof value === "string" ? value.trim() : "";
    if ((value != null && typeof value !== "string") || result.length > max || (required && !result)) ok = false;
    return result;
  };
  const list = (value) => {
    if (value == null) return [];
    if (!Array.isArray(value) || value.length > 30) { ok = false; return []; }
    return value.map((item) => text(item, 120, true));
  };
  const id = text(raw.id, 40, true);
  if (!/^[A-Z0-9][A-Z0-9-]*$/.test(id) || id === "DEVOTIONAL-FRAMES") ok = false;
  const image = text(raw.image, 500);
  // Site path or https URL only; no javascript:, data: or protocol-relative addresses.
  if (image && !/^(https:\/\/[^\s"'<>\\]+|\/(?!\/)[^\s"'<>\\]*)$/.test(image)) ok = false;
  const rows = Array.isArray(raw.variants) && raw.variants.length <= 60 ? raw.variants : [];
  const variants = rows.map((v) => {
    if (!isObject(v)) { ok = false; return null; }
    const variantId = text(v.id, 60, true);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(variantId)) ok = false;
    if (v.price != null && !(Number.isFinite(v.price) && v.price > 0 && v.price <= 1000000)) ok = false;
    return {
      id: variantId, size: text(v.size, 120, true), metric: text(v.metric, 120) || null,
      thickness: text(v.thickness, 120), finish: text(v.finish, 120),
      price: v.price ?? null, status: text(v.status, 160),
    };
  });
  const product = {
    id, category: text(raw.category, 40, true), name: text(raw.name, 120, true),
    type: text(raw.type, 120), material: text(raw.material, 120), shape: text(raw.shape, 120),
    printing: text(raw.printing, 120), usage: text(raw.usage, 160), photoCapacity: text(raw.photoCapacity, 60),
    orientation: list(raw.orientation), finishes: list(raw.finishes), personalisation: list(raw.personalisation),
    orderTypes: list(raw.orderTypes), packaging: list(raw.packaging), delivery: list(raw.delivery),
    occasions: list(raw.occasions), recipients: list(raw.recipients),
    availability: text(raw.availability, 60), production: text(raw.production, 300),
    description: text(raw.description, 2000), image, imageKind: text(raw.imageKind, 80),
    variants, visible: raw.visible !== false,
  };
  if (!categoryIds.has(product.category) || !variants.length ||
    !product.personalisation.length || !product.packaging.length || !product.orderTypes.length) ok = false;
  return ok ? product : null;
}

/** Stored overrides. Anything that no longer validates falls back to the built-in product. */
export async function readPublished(store) {
  const object = store && await store.get(productsKey);
  const data = object ? await object.json() : null;
  const products = {};
  for (const raw of Object.values(isObject(data?.products) ? data.products : {})) {
    const product = cleanProduct(raw);
    if (product) products[product.id] = product;
  }
  const order = Array.isArray(data?.order) ? data.order.filter((id) => typeof id === "string") : [];
  return { revision: object ? object.httpEtag : null, products, order };
}

export async function readCatalogue(store) {
  return mergeCatalogue(seedCatalogue, await readPublished(store));
}

/** Apply one change to the stored document; returns { error } when it is not acceptable. */
export function applyCatalogueChange(current, change) {
  const next = { products: { ...current.products }, order: current.order };
  if (change.product === undefined && change.order === undefined) return { error: "Nothing to publish" };
  if (change.product !== undefined) {
    const product = cleanProduct(change.product);
    if (!product) return { error: "Check the product: name, family, photo address and at least one variant with a size are required" };
    const others = mergeCatalogue(seedCatalogue, next).filter((p) => p.id !== product.id);
    const used = new Set(others.flatMap((p) => p.variants.map((v) => v.id)));
    for (const v of product.variants) {
      if (used.has(v.id)) return { error: "Variant code " + v.id + " is already in use" };
      used.add(v.id);
    }
    next.products[product.id] = product;
    if (Object.keys(next.products).length > MAX_PRODUCTS) return { error: "The catalogue is full" };
  }
  if (change.order !== undefined) {
    const known = new Set(mergeCatalogue(seedCatalogue, next).map((p) => p.id));
    const order = change.order;
    if (!Array.isArray(order) || order.length > known.size || new Set(order).size !== order.length ||
      !order.every((id) => known.has(id))) return { error: "Invalid product order" };
    next.order = order;
  }
  return { next };
}
