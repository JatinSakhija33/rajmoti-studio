import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MessageCircle, Search } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { GIFT_FAMILIES } from "@/features/catalogue/families";
import { ProductPhoto } from "@/features/catalogue/ProductPhoto";
import { minimumGiftPrice } from "@/features/catalogue/gift-pricing";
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
import "@/features/catalogue/shop.css";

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

function isGiftProduct(product: Product) {
  return product.id !== "DEVOTIONAL-FRAMES" && product.category !== "gods-collection";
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
  const [open, setOpen] = useState<string[]>([]);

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
  // A search or the gifts tab is narrow enough to show more; "All" stays short.
  const preview = 4;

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
    <div className="editorial gift-store shop">
      <SiteNav />
      <main className="ed-wrap ed-section space-y-10">
        <header className="shop-hero">
          <p className="ed-kicker">The studio shop · Jetpur</p>
          <h1>
            Frames &amp; gifts, <em>made with your photo.</em>
          </h1>
          <p className="ed-copy">
            Devotional and memorial frames, mugs, cushions, lamps and more. Open a product to choose
            a size and order online or on WhatsApp.
          </p>
          <div className="shop-hero__actions">
            <button type="button" className="ed-button" onClick={() => selectTab("devotional-god-sant")}>
              God &amp; Sant frames
            </button>
            <button type="button" className="ed-button outline" onClick={() => selectTab("personalized-gifts")}>
              Photo gifts
            </button>
          </div>
        </header>

        <div className="space-y-3">
          <div className="hub-toolbar">
            <div role="group" aria-label="Product categories" className="ps-tabs shop-scroll">
              {SUBCATEGORY_TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={tab === item.id}
                  aria-selected={tab === item.id}
                  onClick={() => selectTab(item.id)}
                  className="ps-tab"
                >
                  {item.short}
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
                  placeholder="Search mug, memorial, cushion…"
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
            <p className="text-xs text-[#6d685f]" role="status">
              {totalDevotionalCount + totalGiftCount}{" "}
              {totalDevotionalCount + totalGiftCount === 1 ? "result" : "results"}
              {normalizedQuery ? ` for “${urlQuery}”` : ""}{" "}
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
            </p>
          )}
        </div>

        {showDeityStrip && (
          <section aria-labelledby="hub-deity-heading">
            <div className="shop-head">
              <h2 id="hub-deity-heading">Shop by deity</h2>
              <Link to="/products/$slug" params={{ slug: builderSlug }} className="ed-text-button text-xs">
                Build your frame <ArrowRight size={14} aria-hidden />
              </Link>
            </div>
            <div className="shop-deities">
              {deities.map((deity) => (
                <Link
                  key={deity.id}
                  to="/products/$slug"
                  params={{ slug: builderSlug }}
                  search={{ deity: deity.id }}
                  className="hub-deity__card"
                  aria-label={`${deity.name} photo frame`}
                >
                  <span className="hub-deity__thumb">
                    {deity.image_url ? (
                      <img src={deity.image_url} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <span aria-hidden="true">{deityMonogram(deity.name)}</span>
                    )}
                  </span>
                  <span className="hub-deity__name">{shortDeityName(deity.name)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {showDevotionalSection && (
          <section aria-labelledby="hub-devotional-heading">
            <div className="shop-head">
              <h2 id="hub-devotional-heading">God, memorial &amp; temple frames</h2>
            </div>
            <div className="shop-grid">
              {devotionalCards.map((item) => (
                <Link key={item.id} to="/products/$slug" params={{ slug: item.id }} className="shop-card">
                  <span className="shop-card__media">
                    <img className="shop-photo" src={item.image_url} alt={item.alt_text} loading="lazy" decoding="async" />
                  </span>
                  <span className="shop-card__body">
                    <strong>{item.title}</strong>
                    <span className="shop-card__note">{item.tagline}</span>
                    <span className="shop-card__price">
                      From ₹{devotionalFromPrice(item, pricing).toLocaleString("en-IN")}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {showGiftsSection && (
          <section className="space-y-10" aria-labelledby="hub-gifts-heading">
            <div>
              <div className="shop-head">
                <h2 id="hub-gifts-heading">Personalised photo gifts</h2>
                <Link to="/gifts" className="ed-text-button text-xs">
                  Preview your photo on a gift <ArrowRight size={14} aria-hidden />
                </Link>
              </div>
              <nav className="shop-chips shop-scroll" aria-label="Gift groups">
                {giftFamilies.map((family) => (
                  <a key={family.id} href={`#${family.id}`} className="hub-chip">
                    {family.title}
                  </a>
                ))}
              </nav>
            </div>
            {giftFamilies.map((family) => {
              const expanded = Boolean(normalizedQuery) || open.includes(family.id);
              const shown = expanded ? family.products : family.products.slice(0, preview);
              return (
                <div key={family.id} id={family.id} className="shop-group">
                  <div className="shop-head">
                    <h3>{family.title}</h3>
                    <span className="hub-gift-group__count">{family.products.length}</span>
                  </div>
                  <div className="shop-grid">
                    {shown.map((product) => {
                      const min = minimumGiftPrice(product);
                      return (
                        <Link key={product.id} to="/products/$slug" params={{ slug: product.id }} className="shop-card">
                          <span className="shop-card__media">
                            <ProductPhoto product={product} />
                          </span>
                          <span className="shop-card__body">
                            <strong>{product.name}</strong>
                            <span className="shop-card__price">
                              {min != null ? `From ₹${min.toLocaleString("en-IN")}` : "Price on request"}
                            </span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                  {!normalizedQuery && family.products.length > preview && (
                    <button
                      type="button"
                      className="ed-button outline shop-more"
                      aria-expanded={expanded}
                      onClick={() =>
                        setOpen((list) => expanded ? list.filter((id) => id !== family.id) : [...list, family.id])
                      }
                    >
                      {expanded ? "Show fewer" : `Show all ${family.products.length}`}
                    </button>
                  )}
                </div>
              );
            })}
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
