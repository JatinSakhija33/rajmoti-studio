import seed from "../../src/features/catalogue/seed.json";
import extras from "../../src/features/catalogue/gift-extras.json";

export const catalogueProducts = [...seed.products, ...extras.products];
const productMap = new Map(catalogueProducts.map((product) => [product.id, product]));
const categories = new Set([...seed.categories, ...extras.categories].map(({ id }) => id));
const availability = new Set(["To confirm", "On request", "Made to order", "In stock", "Discontinued"]);
const listFields = ["orientation", "personalisation", "orderTypes", "packaging", "delivery", "occasions", "recipients"];
const textFields = ["name", "type", "material", "shape", "printing", "usage", "photoCapacity", "production", "description"];
const skuPattern = /^[A-Z0-9][A-Z0-9-]{1,63}$/;
const priceIsValid = (value) => value === null ||
  (Number.isSafeInteger(value) && value >= 1 && value <= 100000000);
const priceKey = "catalogue-prices/v1/variant-prices.json";

export function catalogueStore(env) {
  return env.CATALOGUE_STORE || env.STUDIO_PRIVATE_FILES || null;
}

export function publishedCatalogue(records = {}) {
  const products = new Map(productMap);
  for (const [id, record] of Object.entries(records)) {
    if (record.published === null) products.delete(id);
    else if (record.published) products.set(id, record.published);
  }
  return [...products.values()];
}

export async function readCatalogue(store) {
  const object = store && await store.get(priceKey);
  if (!object) return { revision: null, prices: {}, records: {} };
  const data = await object.json();
  const records = data.version === 2 ? data.records : {};
  const rawPrices = data.version === 2 ? data.prices : data;
  const variantIds = new Set(publishedCatalogue(records).flatMap((product) => product.variants.map(({ id }) => id)));
  const prices = Object.fromEntries(Object.entries(rawPrices).filter(([id, value]) =>
    variantIds.has(id) && priceIsValid(value)));
  return { revision: object.httpEtag, prices, records };
}

export function publicCatalogueData(state) {
  const { revision, prices, records } = state;
  const products = Object.values(records).flatMap((record) => record.published ? [record.published] : []);
  const archived = Object.entries(records).flatMap(([id, record]) => record.published === null ? [id] : []);
  return { revision, prices, ...(products.length ? { products } : {}), ...(archived.length ? { archived } : {}) };
}

export async function readCataloguePrices(store) {
  return publicCatalogueData(await readCatalogue(store));
}

export function validatePriceChanges(productId, changes, records) {
  const product = publishedCatalogue(records).find((item) => item.id === productId);
  if (!product || !changes || typeof changes !== "object" || Array.isArray(changes)) return false;
  const variants = new Set(product.variants.map(({ id }) => id));
  const entries = Object.entries(changes);
  return entries.length > 0 && entries.length <= variants.size &&
    entries.every(([id, price]) => variants.has(id) && priceIsValid(price));
}

async function commit(store, current, prices, records) {
  const { revision } = current;
  const onlyIf = new Headers(revision ? { "If-Match": revision } : { "If-None-Match": "*" });
  const saved = await store.put(priceKey, JSON.stringify({ version: 2, prices, records }), { onlyIf });
  return saved ? { revision: saved.httpEtag, prices, records } : null;
}

export async function writeCataloguePrices(store, revision, changes, productId) {
  const current = await readCatalogue(store);
  if (revision !== current.revision) return null;
  if (!validatePriceChanges(productId, changes, current.records)) return false;
  const saved = await commit(store, current, { ...current.prices, ...changes }, current.records);
  return saved && publicCatalogueData(saved);
}

function text(value, limit) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function imageUrl(value) {
  if (!value) return "";
  if (/^\/(?:products|portfolio|editorial|deities)\/[a-z0-9_./%-]+$/i.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch { /* The editor displays a validation error. */ }
  return null;
}

function productFrom(input, id, records) {
  if (!input || input.id !== id || !categories.has(input.category) ||
      !availability.has(input.availability) || !Array.isArray(input.variants) ||
      input.variants.length < 1 || input.variants.length > 120) return null;
  const lists = Object.fromEntries(listFields.map((field) => [
    field, Array.isArray(input[field]) ? [...new Set(input[field].slice(0, 30).map((value) => text(value, 120)).filter(Boolean))] : [],
  ]));
  if (["personalisation", "orderTypes", "packaging"].some((field) => !lists[field].length)) return null;
  const details = Object.fromEntries(textFields.map((field) => [field, text(input[field], field === "description" ? 2200 : 240)]));
  const image = imageUrl(text(input.image, 2200));
  if (!details.name || !details.description || image === null) return null;

  const otherVariants = new Set([
    ...catalogueProducts,
    ...Object.values(records).flatMap((record) => [record.published, record.draft].filter(Boolean)),
  ].filter((product) => product.id !== id).flatMap((product) => product.variants.map((variant) => variant.id)));
  const ids = new Set();
  const variants = [];
  for (const inputVariant of input.variants) {
    if (!inputVariant || !skuPattern.test(inputVariant.id ?? "") || otherVariants.has(inputVariant.id) || ids.has(inputVariant.id)) return null;
    const price = inputVariant.price;
    if (price !== null && (typeof price !== "number" || !priceIsValid(Math.round(price * 100)) ||
      Math.abs(price * 100 - Math.round(price * 100)) > 0.00001)) return null;
    const size = text(inputVariant.size, 120);
    const finish = text(inputVariant.finish, 120);
    if (!size || !finish) return null;
    ids.add(inputVariant.id);
    variants.push({ id: inputVariant.id, size, finish, price, metric: text(inputVariant.metric, 120) || null,
      thickness: text(inputVariant.thickness, 120) || "Not specified", status: text(inputVariant.status, 160) });
  }
  const imageKind = image && ["Studio product photograph", "Illustrative product image", "Illustrative collection image"].includes(input.imageKind)
    ? input.imageKind : image ? "Illustrative product image" : "No product photograph supplied";
  return { id, category: input.category, availability: input.availability, ...details, ...lists,
    finishes: [...new Set(variants.map(({ finish }) => finish))], image, imageKind, variants };
}

export async function saveCatalogueProduct(store, input, actor) {
  if (!input || typeof input !== "object" || !Object.hasOwn(input, "revision")) return { invalid: true };
  const current = await readCatalogue(store);
  if (input.revision !== current.revision) return { conflict: true };
  const id = input.productId;
  const action = input.action;
  if (typeof id !== "string" || !skuPattern.test(id) ||
      !["draft", "publish", "archive", "discard"].includes(action)) return { invalid: true };
  const previous = current.records[id] ?? {};
  const record = { ...previous, updatedAt: new Date().toISOString(), updatedBy: actor };
  const prices = { ...current.prices };
  if (action === "archive") {
    const published = previous.published === undefined ? productMap.get(id) : previous.published;
    if (!published) return { invalid: true };
    record.draft ??= { ...published, variants: published.variants.map((variant) => {
      if (!Object.hasOwn(prices, variant.id)) return variant;
      const paise = prices[variant.id];
      return { ...variant, price: paise === null ? null : paise / 100 };
    }) };
    record.published = null;
  } else if (action === "discard") {
    delete record.draft;
  } else {
    const product = productFrom(input.product, id, current.records);
    if (!product) return { invalid: true };
    if (action === "draft") record.draft = product;
    else {
      record.published = product;
      delete record.draft;
      for (const variant of (previous.published || productMap.get(id))?.variants ?? []) delete prices[variant.id];
      for (const variant of product.variants) delete prices[variant.id];
    }
  }
  const records = { ...current.records, [id]: record };
  if (!record.draft && record.published === undefined) delete records[id];
  const saved = await commit(store, current, prices, records);
  return saved ? { saved } : { conflict: true };
}