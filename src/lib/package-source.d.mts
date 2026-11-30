export function resolvePackageCatalogue<T extends {slug: string; price: number | null}>(options: {
  connected: boolean;
  pending: boolean;
  error: boolean;
  live?: T[] | null;
  reference: T[];
}): {status: "reference" | "loading" | "unavailable" | "live";packages:T[]};
