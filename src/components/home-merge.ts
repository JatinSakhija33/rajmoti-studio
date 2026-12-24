/** Saved site_content text over built-in defaults. Pure, so it is unit-testable. */
const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

const blank = (v: unknown): unknown =>
  typeof v === "string"
    ? ""
    : isRecord(v)
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, blank(x)]))
      : v;

export function mergeContent<T>(fallback: T, saved: unknown): T {
  if (Array.isArray(fallback)) {
    if (!Array.isArray(saved) || !saved.length) return fallback;
    const shape = blank(fallback[0]);
    return saved.map((item) => mergeContent(shape, item)) as T;
  }
  if (isRecord(fallback)) {
    const source = isRecord(saved) ? saved : {};
    return Object.fromEntries(
      Object.entries(fallback).map(([k, v]) => [k, mergeContent(v, source[k])]),
    ) as T;
  }
  if (typeof fallback === "string")
    return (typeof saved === "string" && saved.trim() ? saved : fallback) as T;
  return (typeof saved === typeof fallback ? saved : fallback) as T;
}

/** Keep only what differs from the defaults, so prices quoted in default copy stay current. */
export function pruneContent(fallback: unknown, value: unknown): unknown {
  if (JSON.stringify(fallback) === JSON.stringify(value)) return undefined;
  if (!isRecord(fallback) || !isRecord(value)) return value;
  const out = Object.fromEntries(
    Object.entries(value)
      .map(([k, v]) => [k, pruneContent(fallback[k], v)])
      .filter(([, v]) => v !== undefined),
  );
  return Object.keys(out).length ? out : undefined;
}
