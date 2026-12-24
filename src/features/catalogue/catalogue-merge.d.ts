import type { Product } from "./store";
export type PublishedCatalogue = { products?: Record<string, Product>; order?: string[] };
export const DEFAULT_HIDDEN: Set<string>;
export function mergeCatalogue(seed: Product[], published?: PublishedCatalogue | null): Product[];
export function productPhoto(product: { image?: string }): string | null;
