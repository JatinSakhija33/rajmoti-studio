import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PublishedCatalogue } from "./catalogue-merge";
import type { Product } from "./store";

export type PublishedProducts = PublishedCatalogue & { configured: boolean; revision: string | null };

const endpoint = "/api/catalogue-products";
export const catalogueProductsQuery = queryOptions({
  queryKey: ["catalogue-products"],
  staleTime: 15000,
  retry: false,
  queryFn: async (): Promise<PublishedProducts> => {
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error("The published catalogue is temporarily unavailable.");
    return response.json();
  },
});

export async function publishCatalogueProducts(
  revision: string | null,
  change: { product?: Product; order?: string[] },
): Promise<PublishedProducts> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in as studio admin to publish products.");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ revision, ...change }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not publish the product.");
  return result;
}
