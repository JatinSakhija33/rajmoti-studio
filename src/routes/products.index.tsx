import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  MessageCircle,
  Search,
  Sparkles,
  Truck,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { giftSample } from "@/features/catalogue/GiftDiscovery";
import { giftPrice, minimumGiftPrice } from "@/features/catalogue/gift-pricing";
import { useProducts, type Product } from "@/features/catalogue/store";
import { absUrl, canonicalFor, templeFrameProductsJsonLd } from "@/lib/seo";
import { whatsappLink } from "@/lib/site";
import {
  DEVOTIONAL_CATEGORIES,
  DEVOTIONAL_DEITIES,
  DEVOTIONAL_PRICING_MATRIX,
  DEVOTIONAL_PRODUCTS,
  type DevotionalDeity,
  type DevotionalPricingRow,
  type DevotionalProduct,
} from "../../shared/devotional-catalogue";
import "@/features/editorial/storefront.css";

type TabId =
  | "all"
  | "devotional-god-sant"
  | "memorial-tribute"
  | "carved-temple-18x24"
  | "personalized-gifts";

type SortKey = "featured" | "price-asc" | "price-desc" | "name";

type HubSearch = {
  tab?: TabId;
  q?: string;
  sort?: SortKey;
};

const SUBCATEGORY_TABS: { id: TabId; label: string; short: string }[] = [
  { id: "all", label: "All Products", short: "All" },
  { id: "devotional-god-sant", label: "Devotional God & Sant Frames", short: "God & Sant" },
  { id: "memorial-tribute", label: "Memorial & Pitru Tribute Frames", short: "Memorial" },
  { id: "carved-temple-18x24", label: "Grand Carved Temple Frames (18×24)", short: "Temple 18×24" },
  { id: "personalized-gifts", label: "Personalized Photo Gifts", short: "Gifts" },
];

const TAB_IDS: TabId[] = [
  "all",
  "devotional-god-sant",
  "memorial-tribute",
  "carved-temple-18x24",
  "personalized-gifts",
];

const SORT_KEYS: SortKey[] = ["featured", "price-asc", "price-desc", "name"];

const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: "featured", label: "Featured / default order" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "name", label: "Name: A to Z" },
];

type GiftFamily = {
  id: string;
  title: string;
  description: string;
  categories: string[];
};

/** Every gift category in seed.json + gift-extras.json belongs to exactly one family. */
const GIFT_FAMILIES: GiftFamily[] = [
  {
    id: "mugs-drinkware",
    title: "Photo Mugs, Bottles & Drinkware",
    description:
      "Ceramic, magic colour-changing and inner-colour photo mugs, plus personalised bottles and sippers.",
    categories: ["drinkware"],
  },
  {
    id: "keychains-magnets",
    title: "Photo Keychains & Fridge Magnets",
    description:
      "Acrylic, wooden and metal keychains — single or double-sided, Spotify/QR, name keychains and photo rakhi — plus fridge magnets.",
    categories: ["keychains", "magnets"],
  },
  {
    id: "cushions-textiles",
    title: "Photo Cushions & Textiles",
    description:
      "Sequin magic, fur and couple-photo cushions, along with photo blankets, bedsheets and personalised towels.",
    categories: ["textiles"],
  },
  {
    id: "led-wooden-crystal",
    title: "LED Photo Lamps, Engraved Wooden Plaques & Crystal",
    description:
      "LED photo lamps, 3D acrylic lamps, magic mirrors, engraved wooden plaques & clocks, name boards and 3D crystal keepsakes.",
    categories: ["led", "wooden", "crystal"],
  },
  {
    id: "collages-frames-wall",
    title: "Photo Collages, Frames, Acrylic & Wall Decor",
    description:
      "Multi-photo collage frames, hexagon acrylic collages, photo wall clocks, glass & floating frames, canvas prints and enlargements.",
    categories: ["frames", "acrylic", "canvas", "prints"],
  },
  {
    id: "albums-stationery",
    title: "Photo Albums, Diaries & Desk Calendars",
    description:
      "Lay-flat albums, photobooks, couple magazines, photo diaries, notebooks, bookmarks and personalised desk calendars.",
    categories: ["albums", "stationery"],
  },
  {
    id: "tech-wearables",
    title: "Photo Tech, Bags & Wearables",
    description:
      "Personalised phone covers, mousepads, car photo accessories, photo T-shirts, caps, tote bags and wallets.",
    categories: ["tech", "wearables"],
  },
  {
    id: "puzzles-surprise",
    title: "Photo Puzzles, Hampers & Surprise Gifts",
    description:
      "Photo jigsaw puzzles, personalised playing cards, explosion boxes, scrapbooks, keepsake boxes and pop-up cards.",
    categories: ["games", "surprise"],
  },
  {
    id: "corporate-return",
    title: "Corporate & Return Gifts",
    description:
      "Logo mugs, employee welcome gifts, branded hampers, name plates, personalised badges/pins, custom logo bottles and desk calendars.",
    categories: ["corporate"],
  },
];

function isGiftProduct(product: Product) {
  return product.id !== "DEVOTIONAL-FRAMES" && product.category !== "gods-collection";
}

function giftImage(product: Product) {
  const source = product.image || "";
  if (source.startsWith("/products/") || source.startsWith("/editorial/")) return source;
  return giftSample(product.category, product.id);
}

function shortDeityName(name: string) {
  return name.replace(/^Shree\s+/i, "").replace(/\s*\(.*\)\s*$/, "").trim();
}

function deityMonogram(name: string) {
  const clean = name.replace(/^Shree\s+/i, "").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2 && words[1].length > 2 && !/^(maa|bapa|bapa|bapa)$/i.test(words[1])) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function devotionalFromPrice(product: DevotionalProduct, pricing: DevotionalPricingRow[]) {
  const rows = product.is_temple_edition
    ? pricing.filter((row) => row.finish_code === "temple")
    : pricing;
  const effective = rows.length ? rows : pricing;
  return Math.min(...effective.map((row) => row.price_inr));
}

function sortGifts(list: Product[], sort: SortKey) {
  if (sort === "featured") return list;
  const copy = [...list];
  if (sort === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  const value = (product: Product) => minimumGiftPrice(product);
  return copy.sort((a, b) => {
    const pa = value(a);
    const pb = value(b);
    if (pa == null && pb == null) return 0;
    if (pa == null) return 1;
    if (pb == null) return -1;
    return sort === "price-asc" ? pa - pb : pb - pa;
  });
}

function sortDevotional(
  list: DevotionalProduct[],
  sort: SortKey,
  pricing: DevotionalPricingRow[],
) {
  if (sort === "featured") {
    return [...list].sort((a, b) => (a.sort_order ?? 10) - (b.sort_order ?? 10));
  }
  const copy = [...list];
  if (sort === "name") return copy.sort((a, b) => a.title.localeCompare(b.title));
  return copy.sort((a, b) => {
    const pa = devotionalFromPrice(a, pricing);
    const pb = devotionalFromPrice(b, pricing);
    return sort === "price-asc" ? pa - pb : pb - pa;
  });
}

function optString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export const Route = createFileRoute("/products/")({
  validateSearch: (search: Record<string, unknown>): HubSearch => {
    const tab = optString(search.tab) as TabId | undefined;
    const sort = optString(search.sort) as SortKey | undefined;
    return {
      tab: tab && TAB_IDS.includes(tab) ? tab : undefined,
      q: optString(search.q)?.slice(0, 80),
      sort: sort && SORT_KEYS.includes(sort) ? sort : undefined,
    };
  },
  head: () => {
    const canonical = canonicalFor("/products");
    const title = "Devotional God Photo Frames, Memorial Frames & Personalized Photo Gifts | Rajmoti Studio Jetpur";
    const description =
      "Shop custom God photo frames in 17+ deities, Swargiya memorial frames with free photo restoration, 18×24 carved temple frames with canopy spotlights & brass ghanti, and personalized photo mugs, keychains, cushions, LED lamps & corporate gifts. Starting at ₹399 with Pan-India shipping.";
    return {
      links: canonical.links,
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        canonical.ogUrl,
        { property: "og:image", content: absUrl("/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg") },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      scripts: [
        { type: "application/ld+json", children: JSON.stringify(templeFrameProductsJsonLd()) },
      ],
    };
  },
  component: ProductsHub,
});

function ProductsHub() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [products] = useProducts();

  const tab: TabId = search.tab ?? "all";
  const sort: SortKey = search.sort ?? "featured";
  const urlQuery = search.q ?? "";
  const [query, setQuery] = useState(urlQuery);

  function updateSearch(patch: Partial<HubSearch>) {
    navigate({
      to: "/products",
      search: (prev: HubSearch) => ({ ...prev, ...patch }),
      replace: true,
      resetScroll: false,
    });
  }

  const { data } = useQuery({
    queryKey: ["devotional-catalogue"],
    queryFn: async () => {
      const res = await fetch("/api/devotional-catalogue");
      if (!res.ok) throw new Error("Failed to load devotional catalogue");
      return (await res.json()) as {
        categories?: typeof DEVOTIONAL_CATEGORIES;
        deities: DevotionalDeity[];
        pricing: DevotionalPricingRow[];
        products: DevotionalProduct[];
      };
    },
    initialData: {
      categories: DEVOTIONAL_CATEGORIES,
      deities: DEVOTIONAL_DEITIES,
      pricing: DEVOTIONAL_PRICING_MATRIX,
      products: DEVOTIONAL_PRODUCTS,
    },
    staleTime: 60_000,
  });

  const deities = data.deities.length ? data.deities : DEVOTIONAL_DEITIES;
  const pricing = data.pricing.length ? data.pricing : DEVOTIONAL_PRICING_MATRIX;
  const devotionalProducts = data.products.length ? data.products : DEVOTIONAL_PRODUCTS;
  // Deity deep links open the generic custom frame builder when the backend has it,
  // otherwise the first non-memorial God frame product (every deity is selectable there).
  const builderSlug =
    devotionalProducts.find((item) => item.id === "devotional-god-frame")?.id ??
    devotionalProducts.find((item) => !item.is_memorial && !item.is_temple_edition)?.id ??
    devotionalProducts[0]?.id ??
    "devotional-god-frame";

  const normalizedQuery = urlQuery.trim().toLowerCase();

  const deityMatches = useMemo(() => {
    if (!normalizedQuery) return false;
    return deities.some(
      (deity) =>
        deity.name.toLowerCase().includes(normalizedQuery) ||
        deity.subtitle.toLowerCase().includes(normalizedQuery) ||
        deity.id.includes(normalizedQuery),
    );
  }, [deities, normalizedQuery]);

  const devotionalCards = useMemo(() => {
    const matchesTab = (item: DevotionalProduct) =>
      tab === "all" || (tab !== "personalized-gifts" && item.category_id === tab);
    const filtered = devotionalProducts.filter((item) => {
      if (!matchesTab(item)) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        item.title,
        item.tagline,
        item.description,
        item.category_id,
        ...(deityMatches && item.category_id === "devotional-god-sant" ? [normalizedQuery] : []),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
    return sortDevotional(filtered, sort, pricing);
  }, [devotionalProducts, tab, normalizedQuery, deityMatches, sort, pricing]);

  const giftProducts = useMemo(() => products.filter(isGiftProduct), [products]);

  const giftFamilies = useMemo(() => {
    if (tab !== "all" && tab !== "personalized-gifts") return [];
    return GIFT_FAMILIES.map((family) => {
      const items = giftProducts.filter((product) => {
        if (!family.categories.includes(product.category)) return false;
        if (!normalizedQuery) return true;
        const haystack = [
          product.name,
          product.type,
          product.description,
          product.material,
          product.category,
          family.title,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(normalizedQuery);
      });
      return { ...family, products: sortGifts(items, sort) };
    }).filter((family) => family.products.length > 0);
  }, [giftProducts, tab, normalizedQuery, sort]);

  const showDevotionalSection = (tab === "all" || tab !== "personalized-gifts") && devotionalCards.length > 0;
  const showDeityStrip = (tab === "all" || tab === "devotional-god-sant") && !normalizedQuery;
  const showGiftsSection = (tab === "all" || tab === "personalized-gifts") && giftFamilies.length > 0;
  const showEmpty = !showDevotionalSection && !showGiftsSection;

  const totalGiftCount = giftFamilies.reduce((sum, family) => sum + family.products.length, 0);
  const totalDevotionalCount = devotionalCards.length;

  function selectTab(next: TabId) {
    updateSearch({ tab: next === "all" ? undefined : next });
  }

  function onSearchChange(value: string) {
    setQuery(value);
    updateSearch({ q: value.trim() ? value : undefined });
  }

  return (
    <div className="editorial gift-store">
      <SiteNav />
      <main className="ed-wrap ed-section space-y-10">
        <header className="hub-hero">
          <div>
            <p className="ed-kicker">
              Trusted since 1982 · Jetpur &amp; Junagadh · Pan-India shipping
            </p>
            <h1 className="mt-2 font-display text-4xl leading-[1.08] text-[#203e2c] sm:text-5xl">
              Devotional frames, memorial tributes &amp; <em>personalized photo gifts.</em>
            </h1>
            <p className="ed-copy mt-4 max-w-2xl">
              Every frame and keepsake is handcrafted in Jetpur. Choose a size and finish on any
              product page to see live pricing (starting at ₹399), a wall-scale preview, and instant
              online checkout or WhatsApp ordering with your photo.
            </p>
            <div className="hub-hero__chips">
              <span className="hub-chip">
                <Award size={14} aria-hidden /> Handcrafted by Rajmoti Studio (Since 1982)
              </span>
              <span className="hub-chip">
                <Sparkles size={14} aria-hidden /> Unbreakable glassless acrylic options
              </span>
              <span className="hub-chip">
                <Truck size={14} aria-hidden /> Bubble-box shipping across India
              </span>
            </div>
          </div>
          <div className="hub-hero__stats" aria-label="Store highlights">
            <div className="hub-hero__stat">
              <strong>{deities.length}+</strong>
              <span>Deities available for custom frames</span>
            </div>
            <div className="hub-hero__stat">
              <strong>₹399</strong>
              <span>Starting price · 8×12 Simple Frame</span>
            </div>
            <div className="hub-hero__stat">
              <strong>{giftProducts.length}</strong>
              <span>Personalised gift options across 18 categories</span>
            </div>
          </div>
        </header>

        <div className="space-y-4">
          <div className="hub-toolbar">
            <div role="tablist" aria-label="Product subcategories" className="ps-tabs">
              {SUBCATEGORY_TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => selectTab(item.id)}
                  className="ps-tab"
                >
                  <span className="hidden lg:inline">{item.label}</span>
                  <span className="lg:hidden">{item.short}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="hub-search">
                <Search size={14} className="text-stone-500" aria-hidden />
                <span className="sr-only">Search products</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => onSearchChange(event.target.value)}
                  placeholder="Search Dwarkadhish, Memorial, Mug, Clock, Bottle…"
                />
              </label>
              <label className="sr-only" htmlFor="hub-sort">
                Sort products
              </label>
              <select
                id="hub-sort"
                className="hub-sort"
                value={sort}
                onChange={(event) =>
                  updateSearch({
                    sort: event.target.value === "featured" ? undefined : (event.target.value as SortKey),
                  })
                }
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {(normalizedQuery || tab !== "all" || sort !== "featured") && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6d685f]">
              <span>
                Showing{" "}
                <strong className="text-[#203e2c]">
                  {totalDevotionalCount + totalGiftCount} {totalDevotionalCount + totalGiftCount === 1 ? "result" : "results"}
                </strong>
                {normalizedQuery ? (
                  <>
                    {" "}
                    for “<strong className="text-[#203e2c]">{urlQuery}</strong>”
                  </>
                ) : null}
              </span>
              {(normalizedQuery || tab !== "all" || sort !== "featured") && (
                <button
                  type="button"
                  className="ed-text-button text-xs"
                  onClick={() => {
                    setQuery("");
                    updateSearch({ q: undefined, tab: undefined, sort: undefined });
                  }}
                >
                  Reset filters
                </button>
              )}
            </div>
          )}
        </div>

        {showDeityStrip && (
          <section className="hub-deity" aria-labelledby="hub-deity-heading">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="ed-kicker">Shop by deity · from ₹399</p>
                <h2 id="hub-deity-heading" className="mt-1 font-display text-2xl text-[#203e2c] sm:text-3xl">
                  17+ deities, one unified custom frame page.
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#6d685f]">
                  Pick your ishta devata to open the custom frame builder with that deity selected —
                  then choose size, Simple / Glassless Acrylic / Carved Temple finish and nameplate
                  language.
                </p>
              </div>
              <Link
                to="/products/$slug"
                params={{ slug: builderSlug }}
                className="ed-text-button text-xs"
              >
                Open custom god frame builder <ArrowRight size={14} aria-hidden />
              </Link>
            </div>
            <div className="hub-deity__grid">
              {deities.map((deity) => (
                <Link
                  key={deity.id}
                  to="/products/$slug"
                  params={{ slug: builderSlug }}
                  search={{ deity: deity.id }}
                  className="hub-deity__card"
                  aria-label={`Order ${deity.name} photo frame starting at ₹399`}
                >
                  <span className="hub-deity__thumb">
                    {deity.image_url ? (
                      <img
                        src={deity.image_url}
                        alt={`${deity.name} devotional portrait`}
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                      />
                    ) : (
                      <span aria-hidden="true">{deityMonogram(deity.name)}</span>
                    )}
                  </span>
                  <span className="hub-deity__name">{shortDeityName(deity.name)}</span>
                  <span className="hub-deity__sub">{deity.subtitle}</span>
                  <span className="hub-deity__cta">From ₹399 →</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {showDevotionalSection && (
          <section className="space-y-4" aria-labelledby="hub-devotional-heading">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="ed-kicker">
                  {tab === "all" ? "Devotional · Memorial · Temple" : "Selected frame category"}
                </p>
                <h2 id="hub-devotional-heading" className="mt-1 font-display text-2xl text-[#203e2c] sm:text-3xl">
                  Devotional God, Memorial &amp; Carved Temple Frames
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#6d685f]">
                  One product page per frame with every size and finish on the same page — live
                  price, finish-specific preview, wall-scale comparison and a full specification sheet.
                </p>
              </div>
            </div>
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
              {devotionalCards.map((item) => {
                const from = devotionalFromPrice(item, pricing);
                const categoryName = DEVOTIONAL_CATEGORIES.find((cat) => cat.id === item.category_id)?.name;
                return (
                  <article
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
                  >
                    <div className="relative bg-[#f5efe4] p-4">
                      <span
                        className={`bs-slide__badge ${item.is_temple_edition ? "bs-slide__badge--gold" : ""}`}
                      >
                        {item.is_temple_edition
                          ? `₹${from.toLocaleString("en-IN")} · Complete Mandir Edition`
                          : item.is_memorial
                            ? `Free Restoration · From ₹${from.toLocaleString("en-IN")}`
                            : `Starting at ₹${from.toLocaleString("en-IN")}`}
                      </span>
                      <img
                        src={item.image_url}
                        alt={item.alt_text}
                        loading="lazy"
                        decoding="async"
                        className="mx-auto mt-4 aspect-[4/5] w-full max-w-[260px] rounded-lg object-contain"
                        draggable={false}
                      />
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-5">
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#8b6d3f]">
                        {categoryName || "Devotional frame"}
                      </p>
                      <h3 className="font-display text-xl leading-snug text-[#203e2c]">{item.title}</h3>
                      <p className="text-xs leading-relaxed text-stone-600">{item.tagline}</p>
                      <ul className="mt-1 grid gap-1.5 text-[11px] leading-snug text-[#555149]">
                        {item.is_memorial && (
                          <li className="flex items-start gap-1.5">
                            <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[#8b6d3f]" aria-hidden />
                            Free old photo restoration, retouching &amp; name + Tithi plate
                          </li>
                        )}
                        {item.is_temple_edition && (
                          <li className="flex items-start gap-1.5">
                            <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[#8b6d3f]" aria-hidden />
                            Dual canopy spotlights + hanging brass ghanti
                          </li>
                        )}
                        {!item.is_memorial && (
                          <li className="flex items-start gap-1.5">
                            <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[#8b6d3f]" aria-hidden />
                            {pricing.length} size &amp; finish variants from ₹
                            {devotionalFromPrice({ ...item, is_temple_edition: false }, pricing).toLocaleString("en-IN")}
                          </li>
                        )}
                      </ul>
                      <Link
                        to="/products/$slug"
                        params={{ slug: item.id }}
                        className="ed-button mt-auto w-full justify-center"
                      >
                        Configure size &amp; finish <ArrowRight size={15} aria-hidden />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {showGiftsSection && (
          <section className="space-y-5" aria-labelledby="hub-gifts-heading">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="ed-kicker">Personalized Photo Gifts · {totalGiftCount} items</p>
                <h2 id="hub-gifts-heading" className="mt-1 font-display text-2xl text-[#203e2c] sm:text-3xl">
                  Mugs, keychains, cushions, LED lamps, plaques, collages, clocks &amp; corporate gifts
                </h2>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[#6d685f]">
                  Every gift opens on the unified product page where you can choose a variant, upload
                  your photo (free old-photo restoration included), add custom text in Gujarati, Hindi
                  or English, and order online or on WhatsApp. Prices marked “Custom quote” are
                  confirmed by the studio on WhatsApp before printing.
                </p>
              </div>
              <Link to="/gifts" className="ed-text-button text-xs">
                Occasion &amp; recipient gift finder <ArrowRight size={14} aria-hidden />
              </Link>
            </div>

            {giftFamilies.map((family) => (
              <div key={family.id} id={family.id} className="hub-gift-group">
                <div className="hub-gift-group__head">
                  <div>
                    <h3 className="hub-gift-group__title">{family.title}</h3>
                    <p className="hub-gift-group__desc">{family.description}</p>
                  </div>
                  <span className="hub-gift-group__count">
                    {family.products.length} {family.products.length === 1 ? "product" : "products"}
                  </span>
                </div>
                <div className="hub-gift-grid">
                  {family.products.map((product) => {
                    const minPrice = minimumGiftPrice(product);
                    const image = giftImage(product);
                    const pricedCount = product.variants.filter((variant) => giftPrice(product, variant) != null).length;
                    return (
                      <Link
                        key={product.id}
                        to="/products/$slug"
                        params={{ slug: product.id }}
                        className="hub-gift-card"
                      >
                        <div className="hub-gift-card__media">
                          <span
                            className={`hub-gift-card__badge ${minPrice != null ? "" : "hub-gift-card__badge--quote"}`}
                          >
                            {minPrice != null
                              ? `Starting at ₹${minPrice.toLocaleString("en-IN")}`
                              : "Custom quote · WhatsApp"}
                          </span>
                          <img
                            src={image}
                            alt={`${product.name} — personalised photo gift by Rajmoti Studio`}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                          />
                        </div>
                        <div className="hub-gift-card__body">
                          <p className="hub-gift-card__type">{product.type}</p>
                          <h4 className="hub-gift-card__name">{product.name}</h4>
                          <p className="hub-gift-card__meta">
                            {product.variants.length} {product.variants.length === 1 ? "variant" : "variants"}
                            {pricedCount > 0 ? ` · ${pricedCount} priced live` : " · photo + custom text"}
                          </p>
                          <span className="hub-gift-card__link">
                            Personalize &amp; order <ArrowRight size={14} aria-hidden />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        )}

        {showEmpty && (
          <section className="rounded-2xl border border-dashed border-[#203e2c]/25 bg-[#faf7f1] p-8 text-center">
            <p className="ed-kicker">No matches</p>
            <h2 className="mt-2 font-display text-2xl text-[#203e2c]">
              We couldn&apos;t find a product for “{urlQuery}”. Nothing is missing — just ask.
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#5f5a51]">
              We craft custom devotional frames, memorial portraits, photo gifts and bulk corporate
              orders to your size and budget. Tell us what you need on WhatsApp.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <a
                href={whatsappLink(
                  `Hello Rajmoti Studio, I'm looking for "${urlQuery || "a custom frame or gift"}" and would like a quote.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="ed-button"
              >
                <MessageCircle size={15} aria-hidden /> Ask on WhatsApp
              </a>
              <button
                type="button"
                className="ed-button outline"
                onClick={() => {
                  setQuery("");
                  updateSearch({ q: undefined, tab: undefined, sort: undefined });
                }}
              >
                Show all products
              </button>
            </div>
          </section>
        )}

        <section className="hub-deity" aria-labelledby="hub-help-heading">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <p className="ed-kicker">Need help choosing?</p>
              <h2 id="hub-help-heading" className="mt-1 font-display text-2xl text-[#203e2c]">
                Unsure about size, finish or the right photo?
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6d685f]">
                Send us a photo of your wall or mandir and the occasion. We will suggest the right
                size (compare 8×12, 12×18 and 18×24 next to a sofa on each product page), finish and
                nameplate layout — and confirm shipping timelines for your pincode.
              </p>
            </div>
            <a
              href={whatsappLink(
                "Hello Rajmoti Studio, please help me choose a devotional frame / personalised gift. Here is my occasion and budget:",
              )}
              target="_blank"
              rel="noreferrer"
              className="ed-button"
            >
              <MessageCircle size={15} aria-hidden /> Ask the studio on WhatsApp
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
