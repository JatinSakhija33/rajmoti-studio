export function favoriteStore(eventCode, storage) {
  if (!/^[a-f0-9]{32}$/.test(eventCode)) throw Error("Invalid event reference.");
  const valid = (value) =>
    typeof value === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
  const key = "rajmoti-event-favorites:" + eventCode;
  const saved = new Set();
  try {
    const raw = storage?.getItem(key);
    if (raw && raw.length <= 25000) {
      const values = JSON.parse(raw);
      if (Array.isArray(values))
        for (const id of values.slice(0, 500)) if (valid(id)) saved.add(id);
    }
  } catch {
    /* Tab storage may be unavailable. */
  }
  const persist = () => {
    try {
      storage?.setItem(key, JSON.stringify([...saved]));
    } catch {
      /* Keep memory fallback. */
    }
  };
  return {
    has: (id) => saved.has(id),
    toggle(id) {
      if (!valid(id)) throw Error("Invalid photo reference.");
      if (saved.has(id)) saved.delete(id);
      else {
        if (saved.size >= 500) throw Error("Choose up to 500 favorites.");
        saved.add(id);
      }
      persist();
      return saved.has(id);
    },
    clear() {
      saved.clear();
      persist();
    },
  };
}
