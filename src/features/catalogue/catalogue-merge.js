// Shared by the browser and Pages Functions: built-in seed + what the owner published.

/** Hidden until the owner switches them on in Admin → Catalogue (clocks, Spotify keychain). */
export const DEFAULT_HIDDEN = new Set(["SHP-012", "WOD-004", "KEY-012"]);

export function mergeCatalogue(seed, published) {
  const map = new Map(seed.map((p) => [p.id, { ...p, visible: !DEFAULT_HIDDEN.has(p.id) }]));
  for (const p of Object.values(published?.products ?? {})) map.set(p.id, p);
  const ordered = [];
  for (const id of published?.order ?? []) {
    if (map.has(id)) ordered.push(map.get(id));
    map.delete(id);
  }
  return [...ordered, ...map.values()];
}

/** A real photo of the product, or null. The shared illustration and sample artwork do not count. */
export function productPhoto(product) {
  const src = product.image || "";
  return /gift-still-life|-sample/.test(src) ? null : src || null;
}
