import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Award, Search, Sparkles, Truck } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { giftSample } from "@/features/catalogue/GiftDiscovery";
import { minimumGiftPrice } from "@/features/catalogue/gift-pricing";
import { useProducts } from "@/features/catalogue/store";
import { absUrl, canonicalFor, templeFrameProductsJsonLd } from "@/lib/seo";
import {
  DEVOTIONAL_DEITIES,
  DEVOTIONAL_PRODUCTS,
  type DevotionalDeity,
  type DevotionalProduct,
} from "../../shared/devotional-catalogue";

type TabId =
  | "all"
  | "devotional-god-sant"
  | "memorial-tribute"
  | "carved-temple-18x24"
  | "personalized-gifts";

const SUBCATEGORY_TABS: { id: TabId; label: string }[] = [
  { id: "all", label: "All Products" },
  { id: "devotional-god-sant", label: "Devotional God & Sant Frames" },
  { id: "memorial-tribute", label: "Memorial & Pitru Tribute Frames" },
  { id: "carved-temple-18x24", label: "Grand Carved Temple Frames (18×24)" },
  { id: "personalized-gifts", label: "Personalized Photo Gifts" },
];

export const Route = createFileRoute("/products/")({
  head: () => {
    const canonical = canonicalFor("/products");
    const title = "Devotional Frames, Memorial Portraits & Personalized Gifts | Rajmoti Studio";
    const description =
      "Custom God Photo Frame Jetpur, Shrinathji & Dwarkadhish Temple Frame with Ghanti, Glassless Acrylic Photo Frame Online, Memorial Swargiya Photo Frame with Restoration, Mugs, Keychains & Cushions.";
    return {
      links: canonical.links,
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        canonical.ogUrl,
        { property: "og:image", content: absUrl("/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg") },
      ],
      scripts: [
        { type: "application/ld+json", children: JSON.stringify(templeFrameProductsJsonLd()) },
      ],
    };
  },
  component: ProductsHub,
});

function ProductsHub() {
  const [tab, setTab] = useState<TabId>("all");
  const [search, setSearch] = useState("");
  const [products] = useProducts();

  const { data } = useQuery({
    queryKey: ["devotional-catalogue"],
    queryFn: async () => {
      const res = await fetch("/api/devotional-catalogue");
      if (!res.ok) throw new Error("Failed");
      return (await res.json()) as {
        deities: DevotionalDeity[];
        products: DevotionalProduct[];
      };
    },
    initialData: { deities: DEVOTIONAL_DEITIES, products: DEVOTIONAL_PRODUCTS },
    staleTime: 60_000,
  });

  const devotionalCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products.filter((item) => {
      const tabMatch = tab === "all" || item.category_id === tab;
      const qMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.tagline.toLowerCase().includes(q);
      return tabMatch && qMatch;
    });
  }, [data.products, tab, search]);

  const giftItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => p.id !== "DEVOTIONAL-FRAMES")
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.type.toLowerCase().includes(q))
      .slice(0, 16);
  }, [products, search]);

  return (
    <div className="editorial gift-store">
      <SiteNav />
      <main className="ed-wrap ed-section space-y-10">
        <header className="space-y-4">
          <p className="ed-kicker">
            Custom God Photo Frame Jetpur · Glassless Acrylic Photo Frame Online
          </p>
          <h1 className="font-display text-4xl sm:text-5xl">
            Devotional Frames, Memorial Tributes &amp; <em>Personalized Gifts.</em>
          </h1>
          <p className="ed-copy max-w-3xl">
            Every frame and keepsake is handcrafted in Jetpur since 1982. Choose a size and finish
            on any product page to see live pricing (starting at ₹399), scale comparison, and
            instant online checkout or WhatsApp ordering.
          </p>
          <div className="flex flex-wrap gap-2 text-xs font-medium text-[#203e2c]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/20 bg-[#faf7f1] px-3 py-1.5">
              <Award size={14} aria-hidden /> Handcrafted by Rajmoti Studio (Since 1982)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/20 bg-[#faf7f1] px-3 py-1.5">
              <Sparkles size={14} aria-hidden /> Unbreakable Glassless Acrylic Options
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/20 bg-[#faf7f1] px-3 py-1.5">
              <Truck size={14} aria-hidden /> Safe Bubble-Box Shipping Across Gujarat &amp; India
            </span>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-onyx/10 pb-4">
          <div role="tablist" aria-label="Product subcategories" className="flex flex-wrap gap-2">
            {SUBCATEGORY_TABS.map((item) => (
              <button
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                  tab === item.id
                    ? "bg-[#203e2c] text-white"
                    : "border border-onyx/15 bg-white text-onyx hover:bg-stone-100"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 rounded-full border border-onyx/15 bg-white px-3.5 py-2 text-xs">
            <Search size={14} className="text-stone-500" aria-hidden />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Dwarkadhish, Memorial, Mug, Lamp..."
              className="w-56 bg-transparent outline-none"
            />
          </label>
        </div>

        {(tab === "all" || tab !== "personalized-gifts") && devotionalCards.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl text-[#203e2c]">
              Devotional God, Memorial &amp; Carved Temple Frames
            </h2>
            <div className="grid gap-6 md:grid-cols-3">
              {devotionalCards.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
                >
                  <div className="bg-[#f5efe4] p-4">
                    <span className="inline-block rounded-full bg-[#203e2c] px-3 py-1 text-[11px] font-semibold text-white">
                      {item.starting_badge}
                    </span>
                    <img
                      src={item.image_url}
                      alt={item.alt_text}
                      loading="lazy"
                      className="mx-auto mt-2 aspect-[3/4] w-full max-w-[260px] rounded-lg object-contain"
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-5">
                    <h3 className="font-display text-xl text-[#203e2c]">{item.title}</h3>
                    <p className="text-xs text-stone-600">{item.tagline}</p>
                    <Link
                      to="/products/$slug"
                      params={{ slug: item.id }}
                      className="ed-button mt-auto w-full justify-center"
                    >
                      Customize &amp; Select Size <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {(tab === "all" || tab === "personalized-gifts") && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl text-[#203e2c]">
                  Personalized Photo Gifts (Mugs, Keychains, Cushions &amp; LED Lamps)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Open any gift to choose sizes, upload photos, and order online or via WhatsApp.
                </p>
              </div>
              <Link to="/gifts" className="ed-text-button">
                Full interactive gift directory <ArrowRight size={15} />
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {giftItems.map((p) => {
                const minPrice = minimumGiftPrice(p);
                const img = p.imageKind === "Illustrative product image" && p.image
                  ? p.image
                  : giftSample(p.category, p.id);
                return (
                  <article
                    key={p.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
                  >
                    <div className="bg-[#f5efe4] p-3">
                      <span className="inline-block rounded-full bg-[#203e2c] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        {minPrice != null ? `Starting at ₹${minPrice}` : "Custom Quote"}
                      </span>
                      {img && (
                        <img
                          src={img}
                          alt={p.name}
                          loading="lazy"
                          className="mx-auto mt-2 aspect-[4/3] w-full rounded-lg object-cover"
                        />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                        {p.type}
                      </p>
                      <h3 className="font-display text-lg text-[#203e2c]">{p.name}</h3>
                      <Link
                        to="/products/$slug"
                        params={{ slug: p.id }}
                        className="ed-text-button mt-auto pt-2"
                      >
                        Configure &amp; order <ArrowRight size={15} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
