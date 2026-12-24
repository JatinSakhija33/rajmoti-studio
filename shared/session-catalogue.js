/** Owner edits to the session packages, stored in settings under this key and laid over session-packages.json. */
export const SESSION_SETTING_KEY = "session_packages";

const price = (value) => Number.isInteger(value) && value > 0 && value <= 1_000_000;
const text = (value, max) => (typeof value === "string" && value.trim() && value.length <= max ? value.trim() : "");

/** Only name, description, prices and inclusions can change; anything invalid keeps the shipped value. */
export function mergeSessionCatalogue(base, overrides) {
  const list = Array.isArray(overrides) ? overrides : [];
  return base.map((item) => {
    const edit = list.find((entry) => entry?.id === item.id);
    if (!edit) return item;
    const features = Array.isArray(edit.features) ? edit.features.map((f) => text(f, 200)).filter(Boolean) : [];
    const description = text(edit.description, 300);
    return {
      ...item,
      name: text(edit.name, 80) || item.name,
      price: price(edit.price) ? edit.price : item.price,
      ...(item.gownPrice && price(edit.gownPrice) ? { gownPrice: edit.gownPrice } : {}),
      ...(features.length ? { features: features.slice(0, 12) } : {}),
      ...(description ? { description } : {}),
    };
  });
}
