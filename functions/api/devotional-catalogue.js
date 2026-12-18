import { json } from "../_lib/security.js";
import {
  DEVOTIONAL_CATEGORIES,
  DEVOTIONAL_DEITIES,
  DEVOTIONAL_PRICING_MATRIX,
  DEVOTIONAL_PRODUCTS,
} from "../../shared/devotional-catalogue.js";

async function querySupabase(url, key, table) {
  const res = await fetch(`${url}/rest/v1/${table}?active=eq.true&order=sort_order.asc,id.asc`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`Supabase ${table} ${res.status}`);
  return res.json();
}

export async function onRequestGet({ env }) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (url && key) {
    try {
      const [categories, deities, pricing, products] = await Promise.all([
        querySupabase(url, key, "devotional_catalogue_categories"),
        querySupabase(url, key, "devotional_deities"),
        querySupabase(url, key, "devotional_frame_pricing"),
        querySupabase(url, key, "devotional_frame_products"),
      ]);
      if (Array.isArray(deities) && deities.length && Array.isArray(pricing) && pricing.length) {
        return json({
          source: "supabase",
          categories: categories.length ? categories : DEVOTIONAL_CATEGORIES,
          deities,
          pricing,
          products: products.length ? products : DEVOTIONAL_PRODUCTS,
        });
      }
    } catch {
      // Fall back to authoritative seeded defaults until migration is applied.
    }
  }

  return json({
    source: "seed",
    categories: DEVOTIONAL_CATEGORIES,
    deities: DEVOTIONAL_DEITIES,
    pricing: DEVOTIONAL_PRICING_MATRIX,
    products: DEVOTIONAL_PRODUCTS,
  });
}
