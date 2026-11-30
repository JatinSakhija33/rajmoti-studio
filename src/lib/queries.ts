import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  hybridPublicCategories,
  hybridCategoryBySlug,
  hybridSubcategories,
  hybridPublicCounts,
  hybridImagePage,
} from "@/lib/hybrid-portfolio";

/** Public taxonomy: only published, non-archived categories. */
export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  queryFn: async () => {
    return hybridPublicCategories();
  },
});

/** Admin taxonomy: everything, including hidden and archived rows. */
export const adminCategoriesQuery = queryOptions({
  queryKey: ["categories", "admin"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .order("display_order")
      .order("name");
    if (error) throw error;
    return data ?? [];
  },
});

export const adminSubcategoriesQuery = queryOptions({
  queryKey: ["subcategories", "admin"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("subcategories")
      .select("*")
      .order("display_order")
      .order("name");
    if (error) throw error;
    return data ?? [];
  },
});

/** How many photographs live in each category / subcategory. */
export const taxonomyCountsQuery = queryOptions({
  queryKey: ["taxonomy", "counts"],
  queryFn: async () => {
    return hybridPublicCounts();
  },
});

export const subcategoriesQuery = (categoryId: string) =>
  queryOptions({
    queryKey: ["subcategories", categoryId],
    queryFn: async () => {
      return hybridSubcategories(categoryId);
    },
  });

export const categoryBySlugQuery = (slug: string) =>
  queryOptions({
    queryKey: ["category", slug],
    queryFn: async () => {
      return hybridCategoryBySlug(slug);
    },
  });

/** Old portfolio URLs keep working after a slug is renamed. */
export async function lookupSlugRedirect(kind: "category" | "subcategory", oldSlug: string, categorySlug?: string) {
  let q = supabase
    .from("slug_redirects")
    .select("new_slug")
    .eq("kind", kind)
    .eq("old_slug", oldSlug);
  if (categorySlug) q = q.eq("category_slug", categorySlug);
  const { data } = await q.maybeSingle();
  return data?.new_slug ?? null;
}


/** Only the columns the public gallery actually renders — keeps payloads small. */
export const GALLERY_FIELDS =
  "id,title,description,alt_text,short_id,theme,image_url,thumbnail_url,variants,width,height,dominant_color,display_order,created_at,category_id,subcategory_id";

export const GALLERY_PAGE_SIZE = 24;

/** Public single-photo page — resolved by the short, non-guessable public id. */
export const photoByShortIdQuery = (shortId: string) =>
  queryOptions({
    queryKey: ["photo", shortId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("images")
        .select(`${GALLERY_FIELDS}, categories(name,slug), subcategories(name,slug)`)
        .eq("short_id", shortId)
        .eq("hidden", false)
        .maybeSingle();
      if (error) throw error;
      return data as
        | (Record<string, any> & {
            title: string | null;
            alt_text: string | null;
            description: string | null;
            width: number | null;
            height: number | null;
          })
        | null;
    },
  });


export const imagesByCategoryQuery = (categoryId: string, subcategoryId?: string) =>
  queryOptions({
    queryKey: ["images", categoryId, subcategoryId ?? "all"],
    queryFn: async () => {
      let q = supabase
        .from("images")
        .select(GALLERY_FIELDS)
        .eq("hidden", false)
        .eq("category_id", categoryId)
        .order("display_order")
        .order("created_at", { ascending: false })
        .order("id");
      if (subcategoryId) q = q.eq("subcategory_id", subcategoryId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

/** Paged gallery reads — hybrid provider loads bundled public manifest or live Supabase. */
export const imagesByCategoryInfiniteQuery = (categoryId: string, subcategoryId?: string) =>
  infiniteQueryOptions({
    queryKey: ["images", "paged", categoryId, subcategoryId ?? "all"],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      return hybridImagePage(
        categoryId,
        subcategoryId,
        pageParam as number,
        GALLERY_PAGE_SIZE,
        GALLERY_FIELDS,
      );
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < GALLERY_PAGE_SIZE ? undefined : allPages.length,
  });


export const featuredImagesQuery = queryOptions({
  queryKey: ["images", "featured"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("images")
      .select(GALLERY_FIELDS)
      .eq("hidden", false)
      .eq("featured", true)
      .order("display_order")
      .limit(12);
    if (error) throw error;
    return data ?? [];
  },
});


const fallbackPackages = [
  {
    id: "pkg-baby",
    name: "Baby & Milestone Story",
    description: "Gentle natural-light baby portraiture, multiple theme sets and high-resolution keepsakes.",
    price: 3500,
    categories: { name: "Baby & milestones", slug: "baby" },
    display_order: 0,
    package_features: [
      { id: "f-1", feature: "Up to 90-minute studio session with infant breaks", display_order: 0 },
      { id: "f-2", feature: "2 handcrafted theme setups and costume changes", display_order: 1 },
      { id: "f-3", feature: "15 master-retouched portraits in high resolution", display_order: 2 },
      { id: "f-4", feature: "Archival tabletop framed keepsake included", display_order: 3 },
    ],
  },
  {
    id: "pkg-maternity",
    name: "Maternity Grace Collection",
    description: "Timeless maternal portraits celebrating motherhood with elegant silhouettes and family frames.",
    price: 4500,
    categories: { name: "Maternity", slug: "maternity" },
    display_order: 1,
    package_features: [
      { id: "f-5", feature: "Couple and maternity gown styling guidance", display_order: 0 },
      { id: "f-6", feature: "Studio indoor warm lighting and optional outdoor dusk", display_order: 1 },
      { id: "f-7", feature: "20 high-resolution editorial retouched portraits", display_order: 2 },
      { id: "f-8", feature: "Special inclusion: early booking credit for newborn session", display_order: 3 },
    ],
  },
  {
    id: "pkg-family",
    name: "Heritage Family Legacy",
    description: "Multi-generational family portraiture preserving relationships and elder blessings in Jetpur.",
    price: 6500,
    categories: { name: "Family", slug: "family" },
    display_order: 2,
    package_features: [
      { id: "f-9", feature: "Grandparents, parents and children grouped portraits", display_order: 0 },
      { id: "f-10", feature: "Individual couple and child milestone vignettes", display_order: 1 },
      { id: "f-11", feature: "25 high-resolution calibrated digital files", display_order: 2 },
      { id: "f-12", feature: "Large 16×24 teak or gold framed wall heirloom", display_order: 3 },
    ],
  },
  {
    id: "pkg-wedding",
    name: "Pre-Wedding & Ceremony Story",
    description: "Saurashtra traditional lagan, mandap ceremonies, candid rituals, and golden-hour couple coverage.",
    price: 15000,
    categories: { name: "Wedding & Ceremonies", slug: "wedding" },
    display_order: 3,
    package_features: [
      { id: "f-13", feature: "Full traditional ceremony or pre-wedding outdoor shoot", display_order: 0 },
      { id: "f-14", feature: "Dual senior camera coverage for rituals and candids", display_order: 1 },
      { id: "f-15", feature: "Cinematic vertical 4K video teaser reel included", display_order: 2 },
      { id: "f-16", feature: "Handcrafted 30-page flush-mount lay-flat wedding album", display_order: 3 },
    ],
  },
];

const fallbackTestimonials = [
  {
    id: "t-1",
    author: "Bhavik & Pooja Dave",
    role: "Jetpur, Gujarat",
    content: "Rajmoti Studio photographed my parents' wedding 32 years ago. When our daughter was born, there was only one place we trusted. The patience they showed with our 3-week-old was remarkable.",
    featured: true,
    display_order: 0,
  },
  {
    id: "t-2",
    author: "Kishan Patel",
    role: "Gondal / Jetpur",
    content: "The flush-mount wedding album is an absolute masterpiece. Our entire family gathered to turn the heavyweight pages. Truly Rajmoti's craftsmanship is unmatched in Saurashtra.",
    featured: true,
    display_order: 1,
  },
];

export const packagesQuery = queryOptions({
  queryKey: ["packages"],
  queryFn: async () => {
    try {
      const { data, error } = await supabase
        .from("packages")
        .select("*, package_features(*), categories(name, slug)")
        .order("display_order");
      if (error || !data || data.length === 0) return fallbackPackages;
      return data;
    } catch {
      return fallbackPackages;
    }
  },
});

export const testimonialsQuery = queryOptions({
  queryKey: ["testimonials"],
  queryFn: async () => {
    try {
      const { data, error } = await supabase
        .from("testimonials")
        .select("*")
        .eq("featured", true)
        .order("display_order");
      if (error || !data || data.length === 0) return fallbackTestimonials;
      return data;
    } catch {
      return fallbackTestimonials;
    }
  },
});

export const inquiriesQuery = queryOptions({
  queryKey: ["inquiries"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("inquiries")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },
});

export const allImagesQuery = queryOptions({
  queryKey: ["images", "all"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("images")
      .select("*, categories(name, slug), subcategories(name, slug)")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data ?? [];
  },
});

export const mapsEmbedQuery = queryOptions({
  queryKey: ["settings", "maps_embed_url"],
  queryFn: async () => {
    const { data } = await supabase
      .from("settings")
      .select("value")
      .eq("key", "maps_embed_url")
      .maybeSingle();
    const v = data?.value;
    return typeof v === "string" ? v : "";
  },
});

export const settingsQuery = queryOptions({
  queryKey: ["settings", "all"],
  queryFn: async () => {
    const { data, error } = await supabase.from("settings").select("*");
    if (error) throw error;
    return data ?? [];
  },
});

export const siteContentQuery = queryOptions({
  queryKey: ["site_content", "all"],
  queryFn: async () => {
    const { data, error } = await supabase.from("site_content").select("*");
    if (error) throw error;
    const map: Record<string, any> = {};
    for (const row of data ?? []) map[(row as any).section_key] = (row as any).data ?? {};
    return map;
  },
});

/** Studio Google Business profile URL, configured once in Admin → Settings. */
export const googleProfileQuery = queryOptions({
  queryKey: ["settings", "google_profile_share_url"],
  queryFn: async (): Promise<string> => {
    const { data } = await supabase
      .from("settings")
      .select("value")
      .eq("key", "google_profile_share_url")
      .maybeSingle();
    const v = data?.value;
    return typeof v === "string" ? v : "";
  },
});
