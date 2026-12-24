import { queryOptions, useQuery } from "@tanstack/react-query";
import base from "@/lib/session-packages.json";
import { supabase } from "@/integrations/supabase/client";
import { mergeSessionCatalogue, SESSION_SETTING_KEY } from "../../shared/session-catalogue.js";

export type SessionPackage = {
  id: string; name: string; category: string; price: number; features: string[];
  photo?: string; album?: string; gownPrice?: number; description?: string;
};

export const sessionCatalogueQuery = queryOptions({
  queryKey: ["settings", SESSION_SETTING_KEY],
  queryFn: async (): Promise<SessionPackage[]> => {
    const { data } = await supabase.from("settings").select("value").eq("key", SESSION_SETTING_KEY).maybeSingle();
    return mergeSessionCatalogue<SessionPackage>(base, data?.value);
  },
});

/** Published packages; the shipped list shows while loading, on error, or before the migration is applied. */
export function useSessionCatalogue(): SessionPackage[] {
  return useQuery(sessionCatalogueQuery).data ?? base;
}
