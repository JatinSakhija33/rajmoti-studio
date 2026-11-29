import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { seedProducts, type Product } from "./store";
import type { CataloguePrices } from "./catalogue-prices";

export type CatalogueAction = "draft" | "publish" | "archive" | "discard";
type CatalogueRecord = { published?: Product | null; draft?: Product };
type OwnerCatalogue = CataloguePrices & { records: Record<string, CatalogueRecord> };

async function manage(method: "GET" | "POST", body?: object): Promise<OwnerCatalogue> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in as studio admin to manage products.");
  const response = await fetch("/api/owner/catalogue", {
    method, cache: "no-store", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not open the catalogue.");
  return result;
}

export const catalogueManagementQuery = queryOptions({
  queryKey: ["catalogue-management"],
  queryFn: () => manage("GET"),
  retry: false,
  staleTime: 20_000,
});

export function saveCatalogueProduct(action: CatalogueAction, product: Product, revision: string | null) {
  return manage("POST", { action, productId: product.id, product, revision });
}

export function catalogueProductsForAdmin(data?: OwnerCatalogue) {
  const base = new Map(seedProducts.map((product) => [product.id, product]));
  const records = data?.records ?? {};
  const prices = data?.prices ?? {};
  return [...new Set([...base.keys(), ...Object.keys(records)])].flatMap((id) => {
    const record = records[id];
    const published = record?.published === undefined ? base.get(id) : record.published;
    const active = published ? {
      ...published,
      variants: published.variants.map((variant) => {
        const paise = prices[variant.id];
        return Object.hasOwn(prices, variant.id)
          ? { ...variant, price: paise === null ? null : paise / 100 }
          : variant;
      }),
    } : null;
    const product = record?.draft ?? active;
    if (!product) return [];
    const state = record?.published === null ? "Archived" : record?.draft
      ? active ? "Live · unpublished edits" : "Draft" : "Live";
    return [{ product, active, state }];
  });
}