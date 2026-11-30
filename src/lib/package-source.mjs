/**
 * A package catalogue must come from exactly one authoritative source per view.
 * Never display stale bundled prices while a live query is pending or failing.
 */
export function resolvePackageCatalogue({ connected, pending, error, live, reference }) {
  if (!connected) return {
    status: "reference",
    // Non-live reference descriptions must never masquerade as current prices.
    packages: reference.map((p) => ({ ...p, price: null })),
  };
  if (pending) return { status: "loading", packages: [] };
  if (error || !Array.isArray(live) || live.length === 0) {
    return { status: "unavailable", packages: [] };
  }
  const seen = new Set();
  return {
    status: "live",
    packages: live.filter((item) => {
      if (!item || typeof item.slug !== "string" || !item.slug.trim() || seen.has(item.slug)) return false;
      seen.add(item.slug);
      return true;
    }),
  };
}
