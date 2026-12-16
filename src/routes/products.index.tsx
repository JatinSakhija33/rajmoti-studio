import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Award, Search, Sparkles, Truck } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { DeityStrip } from "@/components/deity-strip";
import { giftSample } from "@/features/catalogue/GiftDiscovery";
import { minimumGiftPrice } from "@/features/catalogue/gift-pricing";
import { useProducts, type Product } from "@/features/catalogue/store";
import { absUrl, canonicalFor, templeFrameProductsJsonLd } from "@/lib/seo";
import {
  DEVOTIONAL_DEITIES,
  DEVOTIONAL_PRODUCTS,
  type DevotionalDeity,
  type DevotionalProduct,
} from "../../shared/devotional-catalogue";

type TabId =
  | "devotional-god-sant"
  | "memorial-tribute"
  | "carved-temple-18x24"
  | "wall-art-prints"
  | "personalized-gifts";

const SUBCATEGORY_TABS: { id: TabId; label: string }[] = [
  { id: "devotional-god-sant", label: "Devotional God & Sant Frames" },
  { id: "memorial-tribute", label: "Memorial & Pitru Tribute Frames (Swargiya)" },
  { id: "carved-temple-18x24", label: "18×24 Grand Carved Mandir/Temple Frames (₹5,799)" },
  { id: "wall-art-prints", label: "Wall Art, Frames & Print Editions" },
  { id: "personalized-gifts", label: "Personalized Gifts & Hampers" },
];

const WALL_ART_CATEGORIES = new Set([
  "frames",
  "acrylic",
  "canvas",
  "prints",
  "albums",
  "magazines",
  "wooden",
]);

const GIFT_FAMILIES: { label: string; productId: string }[] = [
  { label: "Ceramic & Magic Colour-Changing Mugs", productId: "MUG-001" },
  { label: "Acrylic, Wooden & Spotify-QR Keychains", productId: "KEY-001" },
  { label: "Name Keychains & Number Plates", productId: "SHP-007" },
  { label: "Sequin & Fur Photo Cushions", productId: "TEX-003" },
  { label: "Couple Photo Cushions", productId: "TEX-002" },
  { label: "Engraved Wooden Plaques", productId: "WOD-001" },
  { label: "3D LED Lamps & Translites", productId: "LED-004" },
  { label: "Photo Collages", productId: "FRM-006" },
  { label: "Photo Wall Clocks", productId: "SHP-012" },
  { label: "Personalised Bottles", productId: "MUG-006" },
  { label: "Badges & Pin Buttons", productId: "COR-004" },
  { label: "Desk Calendars", productId: "STA-003" },
  { label: "Corporate & Return Gifts", productId: "COR-005" },
  { label: "Magazines, Photobooks & Karizma / Flush-Mount Albums", productId: "ALB-001" },
];

const OCCASIONS: {
  id: string;
  label: string;
  categories: string[] | null;
}[] = [
  { id: "all", label: "All Occasions", categories: null },
  {
    id: "birthday",
    label: "Birthday",
    categories: [
      "drinkware",
      "keychains",
      "magnets",
      "led",
      "surprise",
      "games",
      "stationery",
      "textiles",
    ],
  },
  {
    id: "anniversary",
    label: "Anniversary",
    categories: ["frames", "acrylic", "albums", "magazines", "canvas", "crystal", "wooden", "led"],
  },
  {
    id: "wedding",
    label: "Wedding",
    categories: ["frames", "albums", "magazines", "canvas", "prints", "acrylic"],
  },
  {
    id: "housewarming",
    label: "Housewarming",
    categories: ["frames", "canvas", "wooden", "prints", "acrylic", "led"],
  },
  { id: "corporate", label: "Corporate & Return Gifts", categories: ["corporate"] },
  {
    id: "festive",
    label: "Festive & Return Gifts",
    categories: ["drinkware", "keychains", "surprise", "corporate", "gods-collection"],
  },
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
        {
          property: "og:image",
          content: absUrl("/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg"),
        },
      ],
      scripts: [
        { type: "application/ld+json", children: JSON.stringify(templeFrameProductsJsonLd()) },
      ],
    };
  },
  component: ProductsHub,
});

function GiftCard({ product, minPrice }: { product: Product; minPrice: number | null }) {
  const img =
    product.imageKind === "Illustrative product image" && product.image
      ? product.image
      : giftSample(product.category, product.id);
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-[#b8860b]/15 bg-white shadow-sm transition hover:border-[#b8860b]/40 hover:shadow-md">
      <div className="bg-[#f2ece1] p-3">
        <span className="inline-block rounded-full bg-[#1c1917] px-2.5 py-0.5 text-[11px] font-semibold text-[#faf7f2]">
          {minPrice != null ? `Starting at ₹${minPrice}` : "Custom Quote"}
        </span>
        {img && (
          <img
            src={img}
            alt={product.name}
            loading="lazy"
            className="mx-auto mt-2 aspect-[4/3] w-full rounded-lg object-cover"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#736d62]">
          {product.type}
        </p>
        <h3 className="font-display text-lg text-[#1c1917]">{product.name}</h3>
        <Link
          to="/products/$slug"
          params={{ slug: product.id }}
          className="ed-text-button mt-auto pt-2"
        >
          Configure &amp; order <ArrowRight size={15} />
        </Link>
      </div>
    </article>
  );
}

function ProductsHub() {
  const [tab, setTab] = useState<TabId>("devotional-god-sant");
  const [search, setSearch] = useState("");
  const [occasion, setOccasion] = useState("all");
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
      const tabMatch = item.category_id === tab;
      const qMatch =
        !q || item.title.toLowerCase().includes(q) || item.tagline.toLowerCase().includes(q);
      return tabMatch && qMatch;
    });
  }, [data.products, tab, search]);

  const giftItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const activeOccasion = OCCASIONS.find((item) => item.id === occasion);
    return products
      .filter((p) => p.id !== "DEVOTIONAL-FRAMES")
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.type.toLowerCase().includes(q))
      .filter((p) => !activeOccasion?.categories || activeOccasion.categories.includes(p.category));
  }, [products, search, occasion]);

  const wallArtItems = useMemo(
    () => giftItems.filter((p) => WALL_ART_CATEGORIES.has(p.category)),
    [giftItems],
  );

  const visibleGifts = tab === "wall-art-prints" ? wallArtItems : giftItems;
  const showDeities = tab === "devotional-god-sant";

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
          <div className="flex flex-wrap gap-2 text-xs font-medium text-[#1c1917]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#b8860b]/25 bg-[#faf7f2] px-3 py-1.5">
              <Award size={14} aria-hidden /> Handcrafted by Rajmoti Studio (Since 1982)
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#b8860b]/25 bg-[#faf7f2] px-3 py-1.5">
              <Sparkles size={14} aria-hidden /> Unbreakable Glassless Acrylic Options
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#b8860b]/25 bg-[#faf7f2] px-3 py-1.5">
              <Truck size={14} aria-hidden /> Safe Bubble-Box Shipping Across Gujarat &amp; India
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#15803d]/25 bg-[#15803d]/10 px-3 py-1.5 text-[#15803d]">
              <Award size={14} aria-hidden /> 4.8★ Google Reviews · 61 Reviews
            </span>
          </div>
        </header>

        <DeityStrip />

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1c1917]/10 pb-4">
          <div role="tablist" aria-label="Product subcategories" className="flex flex-wrap gap-2">
            {SUBCATEGORY_TABS.map((item) => (
              <button
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                  tab === item.id
                    ? "bg-[#1c1917] text-[#faf7f2]"
                    : "border border-[#1c1917]/15 bg-white text-[#1c1917] hover:bg-[#f2ece1]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 rounded-full border border-[#1c1917]/15 bg-white px-3.5 py-2 text-xs">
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

        {showDeities && (
          <section aria-labelledby="deity-products-heading" className="space-y-4">
            <div>
              <h2 id="deity-products-heading" className="font-display text-2xl text-[#1c1917]">
                Devotional God &amp; Sant Frames
              </h2>
              <p className="text-xs text-[#736d62]">
                Select a deity above, or open a frame to choose size and finish in real time.
              </p>
            </div>
            {devotionalCards.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-3">
                {devotionalCards.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#b8860b]/20 bg-white shadow-sm"
                  >
                    <div className="bg-[#f2ece1] p-4">
                      <span className="inline-block rounded-full bg-[#1c1917] px-3 py-1 text-[11px] font-semibold text-[#faf7f2]">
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
                      <h3 className="font-display text-xl text-[#1c1917]">{item.title}</h3>
                      <p className="text-xs text-[#736d62]">{item.tagline}</p>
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
            ) : (
              <p className="rounded-xl border border-[#b8860b]/20 bg-white p-5 text-sm text-[#736d62]">
                No frames match this search. Try “Jalaram”, “Shrinathji” or clear the search.
              </p>
            )}
          </section>
        )}

        {tab === "memorial-tribute" && (
          <section aria-labelledby="memorial-heading" className="space-y-4">
            <div>
              <h2 id="memorial-heading" className="font-display text-2xl text-[#1c1917]">
                Memorial &amp; Pitru Tribute Frames (Swargiya)
              </h2>
              <p className="text-xs text-[#736d62]">
                Free old-photo restoration and background retouching included, with Gujarati, Hindi
                or English name and Tithi plate.
              </p>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              {devotionalCards.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#b8860b]/20 bg-white shadow-sm"
                >
                  <div className="bg-[#f2ece1] p-4">
                    <span className="inline-block rounded-full bg-[#15803d] px-3 py-1 text-[11px] font-semibold text-white">
                      Free Restoration Included
                    </span>
                    <img
                      src={item.image_url}
                      alt={item.alt_text}
                      loading="lazy"
                      className="mx-auto mt-2 aspect-[3/4] w-full max-w-[260px] rounded-lg object-contain"
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-5">
                    <h3 className="font-display text-xl text-[#1c1917]">{item.title}</h3>
                    <p className="text-xs text-[#736d62]">{item.tagline}</p>
                    <Link
                      to="/products/$slug"
                      params={{ slug: item.id }}
                      className="ed-button mt-auto w-full justify-center"
                    >
                      Customize &amp; Upload Photo <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === "carved-temple-18x24" && (
          <section aria-labelledby="temple-heading" className="space-y-4">
            <div>
              <h2 id="temple-heading" className="font-display text-2xl text-[#1c1917]">
                18×24 Grand Carved Mandir/Temple Frames (₹5,799)
              </h2>
              <p className="text-xs text-[#736d62]">
                Ornate gold cornices, dual warm-white overhead canopy spotlights and twin hanging
                brass ghanti bells.
              </p>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              {devotionalCards.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#b8860b]/20 bg-white shadow-sm"
                >
                  <div className="bg-[#f2ece1] p-4">
                    <span className="inline-block rounded-full bg-[#b8860b] px-3 py-1 text-[11px] font-semibold text-[#1c1917]">
                      ₹5,799 — Complete Mandir Edition
                    </span>
                    <img
                      src={item.image_url}
                      alt={item.alt_text}
                      loading="lazy"
                      className="mx-auto mt-2 aspect-[3/4] w-full max-w-[260px] rounded-lg object-contain"
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-2 p-5">
                    <h3 className="font-display text-xl text-[#1c1917]">{item.title}</h3>
                    <p className="text-xs text-[#736d62]">{item.tagline}</p>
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

        {tab === "wall-art-prints" && (
          <section aria-labelledby="wall-art-heading" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="wall-art-heading" className="font-display text-2xl text-[#1c1917]">
                  Wall Art, Frames &amp; Print Editions
                </h2>
                <p className="text-xs text-[#736d62]">
                  Frames, canvas, acrylic prints, magazines, photobooks and Karizma / flush-mount
                  albums for your walls and shelves.
                </p>
              </div>
              <Link to="/gifts" hash="directory" className="ed-text-button">
                Full gift directory <ArrowRight size={15} />
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleGifts.map((p) => (
                <GiftCard key={p.id} product={p} minPrice={minimumGiftPrice(p)} />
              ))}
            </div>
            {visibleGifts.length === 0 && (
              <p className="rounded-xl border border-[#b8860b]/20 bg-white p-5 text-sm text-[#736d62]">
                No wall art matches this filter. Try another occasion or clear the search.
              </p>
            )}
          </section>
        )}

        {tab === "personalized-gifts" && (
          <section aria-labelledby="gifts-heading" className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="gifts-heading" className="font-display text-2xl text-[#1c1917]">
                  Personalized Gifts &amp; Hampers
                </h2>
                <p className="text-xs text-[#736d62]">
                  All {giftItems.length} personalised gifts and gift families — open any item to
                  choose sizes, upload photos, and order online or via WhatsApp.
                </p>
              </div>
              <Link to="/gifts" className="ed-text-button">
                Full interactive gift directory <ArrowRight size={15} />
              </Link>
            </div>

            <div>
              <h3 className="mb-3 font-display text-xl text-[#1c1917]">All Gift Families</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {GIFT_FAMILIES.map((family) => (
                  <Link
                    key={family.label}
                    to="/gifts"
                    search={{ product: family.productId }}
                    className="rounded-xl border border-[#b8860b]/20 bg-[#f2ece1] px-4 py-3 text-sm font-semibold text-[#1c1917] transition hover:border-[#b8860b] hover:bg-white"
                  >
                    {family.label}
                  </Link>
                ))}
              </div>
            </div>

            <div
              className="flex flex-wrap items-center gap-2"
              aria-label="Filter gifts by occasion"
            >
              {OCCASIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={occasion === item.id}
                  onClick={() => setOccasion(item.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    occasion === item.id
                      ? "bg-[#15803d] text-white"
                      : "border border-[#1c1917]/15 bg-white text-[#1c1917] hover:bg-[#f2ece1]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleGifts.map((p) => (
                <GiftCard key={p.id} product={p} minPrice={minimumGiftPrice(p)} />
              ))}
            </div>
            {visibleGifts.length === 0 && (
              <p className="rounded-xl border border-[#b8860b]/20 bg-white p-5 text-sm text-[#736d62]">
                No gifts match “{search}”. Try another keyword or occasion.
              </p>
            )}
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
