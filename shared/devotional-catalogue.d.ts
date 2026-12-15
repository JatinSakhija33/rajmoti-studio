export type DevotionalCategory = {
  id: string;
  name: string;
  description: string;
  sort_order: number;
};

export type DevotionalDeity = {
  id: string;
  name: string;
  region_group: "saurashtra" | "all_india";
  subtitle: string;
  image_url: string | null;
  sort_order: number;
};

export type DevotionalPricingRow = {
  id: string;
  size_code: string;
  size_label: string;
  finish_code: string;
  finish_label: string;
  price_inr: number;
  sku: string;
  sort_order: number;
};

export type DevotionalProduct = {
  id: string;
  sku: string;
  category_id: string;
  title: string;
  tagline: string;
  description: string;
  image_url: string;
  alt_text: string;
  default_deity_id: string | null;
  is_memorial: boolean;
  is_temple_edition: boolean;
  starting_badge: string;
  specs: { label: string; value: string }[];
};

export const DEVOTIONAL_CATEGORIES: DevotionalCategory[];
export const DEVOTIONAL_DEITIES: DevotionalDeity[];
export const DEVOTIONAL_PRICING_MATRIX: DevotionalPricingRow[];
export const DEVOTIONAL_PRODUCTS: DevotionalProduct[];
