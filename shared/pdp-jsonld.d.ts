export type ProductJsonLdOffer = {
  name: string;
  price: number;
  sku: string;
  url?: string;
  availability?: string;
};

export function absoluteUrl(siteUrl: string, path: string): string;

export function buildProductJsonLd(input: {
  siteUrl?: string;
  slug: string;
  title: string;
  description: string;
  images?: string[];
  sku?: string;
  category?: string;
  brandName?: string;
  offers?: ProductJsonLdOffer[];
  urlPath?: string;
}): Record<string, unknown>;
