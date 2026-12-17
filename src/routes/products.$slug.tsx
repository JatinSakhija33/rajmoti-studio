import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  CheckCircle2,
  Crown,
  Frame,
  ImagePlus,
  Info,
  MessageCircle,
  Package,
  Ruler,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Weight,
  X,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { FrameMockup, WallScalePreview, type FrameFinish } from "@/components/frame-mockup";
import { GiftCart } from "@/features/catalogue/GiftCart";
import { attachCartPhotos } from "@/features/catalogue/gift-design";
import { giftSample } from "@/features/catalogue/GiftDiscovery";
import { giftPrice, minimumGiftPrice } from "@/features/catalogue/gift-pricing";
import { seedProducts, useProducts, useQuote, type Product, type QuoteLine } from "@/features/catalogue/store";
import { breadcrumbJsonLd, SITE_URL, absUrl } from "@/lib/seo";
import { whatsappLink } from "@/lib/site";
import {
  DEVOTIONAL_CATEGORIES,
  DEVOTIONAL_DEITIES,
  DEVOTIONAL_PRICING_MATRIX,
  DEVOTIONAL_PRODUCTS,
  DEVOTIONAL_VARIANT_SPECS,
  type DevotionalCategory,
  type DevotionalDeity,
  type DevotionalPricingRow,
  type DevotionalProduct,
} from "../../shared/devotional-catalogue";
import { buildProductJsonLd } from "../../shared/pdp-jsonld";
import "@/features/editorial/storefront.css";

type DevotionalCatalogueData = {
  categories?: DevotionalCategory[];
  deities: DevotionalDeity[];
  pricing: DevotionalPricingRow[];
  products?: DevotionalProduct[];
};

type PdpSearch = { deity?: string; finish?: string; size?: string };

const DEVOTIONAL_CATALOGUE_FALLBACK: DevotionalCatalogueData = {
  categories: DEVOTIONAL_CATEGORIES,
  deities: DEVOTIONAL_DEITIES,
  pricing: DEVOTIONAL_PRICING_MATRIX,
  products: DEVOTIONAL_PRODUCTS,
};

function useDevotionalCatalogue() {
  return useQuery({
    queryKey: ["devotional-catalogue"],
    queryFn: async () => {
      const res = await fetch("/api/devotional-catalogue");
      if (!res.ok) throw new Error("Failed to load devotional catalogue");
      return (await res.json()) as DevotionalCatalogueData;
    },
    initialData: DEVOTIONAL_CATALOGUE_FALLBACK,
    staleTime: 60_000,
  });
}

function devotionalOffers(pricing: DevotionalPricingRow[], slug: string) {
  return pricing.map((row) => ({
    name: `${row.size_label} — ${row.finish_label}`,
    price: row.price_inr,
    sku: row.sku,
    url: `/products/${slug}?variant=${row.id}&size=${row.size_code}&finish=${row.finish_code}`,
  }));
}

function giftImage(product: Product) {
  const source = product.image || "";
  if (source.includes("gift-still-life")) return "/editorial/gift-still-life.webp";
  if (source.startsWith("/products/")) return source;
  return giftSample(product.category, product.id);
}

function devotionalHeadJsonLd(product: DevotionalProduct, slug: string, pricing = DEVOTIONAL_PRICING_MATRIX) {
  const category = DEVOTIONAL_CATEGORIES.find((item) => item.id === product.category_id)?.name;
  return buildProductJsonLd({
    siteUrl: SITE_URL,
    slug,
    title: product.title,
    description: product.description,
    images: [product.image_url],
    sku: product.sku,
    category,
    offers: devotionalOffers(pricing, slug),
  });
}

function giftHeadJsonLd(product: Product, slug: string) {
  const offers = product.variants
    .filter((variant) => typeof variant.price === "number" && Number.isFinite(variant.price) && variant.price > 0)
    .map((variant) => ({
      name: `${variant.size} — ${variant.finish}`,
      price: variant.price as number,
      sku: variant.id,
      url: `/products/${slug}?variant=${variant.id}`,
    }));
  return buildProductJsonLd({
    siteUrl: SITE_URL,
    slug,
    title: product.name,
    description: product.description,
    images: [giftImage(product)],
    sku: product.id,
    category: product.type,
    offers,
  });
}

/** Keep the Product JSON-LD in sync with live catalogue pricing (KV prices / API pricing). */
function useLiveProductJsonLd(payload: Record<string, unknown>) {
  const json = JSON.stringify(payload);
  useEffect(() => {
    const scripts = Array.from(document.head.querySelectorAll('script[type="application/ld+json"]'));
    const target = scripts.find((script) => (script.textContent || "").includes('"@type":"Product"'));
    if (target) {
      target.textContent = json;
      return;
    }
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.dataset.livePdp = "true";
    script.textContent = json;
    document.head.appendChild(script);
    return () => {
      if (script.dataset.livePdp) script.remove();
    };
  }, [json]);
}

export const Route = createFileRoute("/products/$slug")({
  validateSearch: (search: Record<string, unknown>): PdpSearch => ({
    deity: typeof search.deity === "string" && search.deity ? search.deity : undefined,
    finish: typeof search.finish === "string" && search.finish ? search.finish : undefined,
    size: typeof search.size === "string" && search.size ? search.size : undefined,
  }),
  loader: ({ params }) => {
    const devotional = DEVOTIONAL_PRODUCTS.find((product) => product.id === params.slug);
    if (devotional) return { kind: "devotional" as const, devotional };
    const gift = seedProducts.find((product) => product.id === params.slug);
    if (gift) return { kind: "gift" as const, gift };
    throw notFound();
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    if (loaderData.kind === "devotional") {
      const product = loaderData.devotional;
      const canonical = absUrl(`/products/${params.slug}`);
      const productJsonLd = devotionalHeadJsonLd(product, params.slug);
      const breadcrumbs = breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Products", path: "/products" },
        { name: product.title, path: `/products/${params.slug}` },
      ]);
      return {
        links: [{ rel: "canonical", href: canonical }],
        meta: [
          { title: `${product.title} | Rajmoti Studio` },
          { name: "description", content: `${product.tagline} Starting at ₹399 with Pan-India shipping.` },
          { property: "og:title", content: product.title },
          { property: "og:description", content: product.tagline },
          { property: "og:type", content: "product" },
          { property: "og:url", content: canonical },
          { property: "og:image", content: absUrl(product.image_url) },
          { name: "twitter:card", content: "summary_large_image" },
        ],
        scripts: [
          { type: "application/ld+json", children: JSON.stringify(productJsonLd) },
          { type: "application/ld+json", children: JSON.stringify(breadcrumbs) },
        ],
      };
    }
    const gift = loaderData.gift;
    const canonical = absUrl(`/products/${params.slug}`);
    const productJsonLd = giftHeadJsonLd(gift, params.slug);
    const breadcrumbs = breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Products", path: "/products" },
      { name: gift.name, path: `/products/${params.slug}` },
    ]);
    const priced = gift.variants.some((variant) => typeof variant.price === "number" && (variant.price as number) > 0);
    const description = `${gift.description} ${priced ? "Order online or on WhatsApp." : "Personalised price confirmed by the studio on WhatsApp."}`;
    return {
      links: [{ rel: "canonical", href: canonical }],
      meta: [
        { title: `${gift.name} | Rajmoti Studio` },
        { name: "description", content: description },
        { property: "og:title", content: gift.name },
        { property: "og:description", content: gift.description },
        { property: "og:type", content: "product" },
        { property: "og:url", content: canonical },
        { property: "og:image", content: absUrl(giftImage(gift)) },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      scripts: [
        { type: "application/ld+json", children: JSON.stringify(productJsonLd) },
        { type: "application/ld+json", children: JSON.stringify(breadcrumbs) },
      ],
    };
  },
  component: DynamicProductPage,
});

function DynamicProductPage() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const [quote, setQuote] = useQuote();
  const [cartOpen, setCartOpen] = useState(false);

  function addToCartAndCheckout(line: QuoteLine) {
    setQuote([...quote, line]);
    setCartOpen(true);
  }

  const currentTitle = data.kind === "devotional" ? data.devotional.title : data.gift.name;

  return (
    <div className="editorial gift-store pdp-has-sticky">
      <SiteNav />
      <main className="ed-wrap ed-section space-y-8">
        <div className="pdp-topbar">
          <nav className="pdp-crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link to="/products">All products</Link>
            <span aria-hidden="true">/</span>
            <span className="truncate max-w-[240px] sm:max-w-[420px]" aria-current="page">
              {currentTitle}
            </span>
          </nav>
          <button type="button" className="ed-button outline" onClick={() => setCartOpen(true)}>
            <ShoppingBag size={15} aria-hidden /> Your Cart <span className="count-pill">{quote.length}</span>
          </button>
        </div>

        {data.kind === "devotional" ? (
          <DevotionalPdp
            product={data.devotional}
            initialDeity={search.deity}
            initialSize={search.size}
            initialFinish={search.finish}
            onBuyNow={addToCartAndCheckout}
          />
        ) : (
          <GiftPdp seedProduct={data.gift} onBuyNow={addToCartAndCheckout} />
        )}
      </main>
      <GiftCart open={cartOpen} onOpenChange={setCartOpen} />
      <SiteFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Devotional / Memorial / Temple Frames PDP                          */
/* ------------------------------------------------------------------ */

type ScriptCode = "gujarati" | "hindi" | "english";

const SCRIPT_COPY: Record<
  ScriptCode,
  {
    tab: string;
    lang: string;
    godNameLabel: string;
    godNamePlaceholder: string;
    memorialNameLabel: string;
    memorialNamePlaceholder: string;
    tithiLabel: string;
    tithiPlaceholder: string;
    blessingLabel: string;
    blessingPlaceholder: string;
  }
> = {
  gujarati: {
    tab: "ગુજરાતી",
    lang: "gu",
    godNameLabel: "Nameplate / Mantra (ગુજરાતી)",
    godNamePlaceholder: "|| જય શ્રી કૃષ્ણ ||  કે  જય જલારામ",
    memorialNameLabel: "Swargiya Name (ગુજરાતી)",
    memorialNamePlaceholder: "સ્વર્ગસ્થ શ્રી ...",
    tithiLabel: "Date & Tithi (ગુજરાતી)",
    tithiPlaceholder: "સ્વ. તા. ૦૬-૧૧-૨૦૨૩, આસો વદ ૯",
    blessingLabel: "Blessing / Family Line (ગુજરાતી)",
    blessingPlaceholder: "|| ૐ શાંતિ ||",
  },
  hindi: {
    tab: "हिन्दी",
    lang: "hi",
    godNameLabel: "Nameplate / Mantra (हिन्दी)",
    godNamePlaceholder: "|| जय श्री कृष्ण ||  या  जय जलाराम",
    memorialNameLabel: "Swargiya Name (हिन्दी)",
    memorialNamePlaceholder: "स्वर्गीय श्री ...",
    tithiLabel: "Date & Tithi (हिन्दी)",
    tithiPlaceholder: "स्व. दि. ०६-११-२०२३, आश्विन कृष्ण ९",
    blessingLabel: "Blessing / Family Line (हिन्दी)",
    blessingPlaceholder: "|| ॐ शांति ||",
  },
  english: {
    tab: "English",
    lang: "en",
    godNameLabel: "Nameplate / Mantra (English)",
    godNamePlaceholder: "Jai Shree Krishna  /  Jai Jalaram",
    memorialNameLabel: "Swargiya Name (English)",
    memorialNamePlaceholder: "Late Shri ...",
    tithiLabel: "Date & Tithi (English)",
    tithiPlaceholder: "06-11-2023 · Aaso Vad 9",
    blessingLabel: "Blessing / Family Line (English)",
    blessingPlaceholder: "Om Shanti",
  },
};

function shortDeityName(name: string) {
  return name.replace(/^Shree\s+/i, "").replace(/\s*\(.*\)\s*$/, "").trim();
}

function finishMeta(code: string) {
  if (code === "temple") {
    return {
      name: "Carved Temple Frame (Mandir Edition)",
      desc: "Dual overhead canopy spotlights + hanging brass ghanti",
      Icon: Crown,
    };
  }
  if (code === "acrylic") {
    return {
      name: "Glassless Acrylic Frame",
      desc: "Unbreakable, frameless, moisture-resistant acrylic",
      Icon: ShieldCheck,
    };
  }
  return {
    name: "Simple Frame",
    desc: "Classic wood-look frame with protective laminate",
    Icon: Frame,
  };
}

function DevotionalPdp({
  product,
  initialDeity,
  initialSize,
  initialFinish,
  onBuyNow,
}: {
  product: DevotionalProduct;
  initialDeity?: string;
  initialSize?: string;
  initialFinish?: string;
  onBuyNow: (line: QuoteLine) => void;
}) {
  const { data } = useDevotionalCatalogue();
  const pricing = data.pricing.length ? data.pricing : DEVOTIONAL_PRICING_MATRIX;
  const deities = data.deities.length ? data.deities : DEVOTIONAL_DEITIES;
  const sizeCodes = useMemo(() => [...new Set(pricing.map((row) => row.size_code))], [pricing]);

  // A deity deep link (e.g. /products/...?deity=shrinathji from the 17-deity strip)
  // opens on the entry 8×12 Simple variant unless the link also names a size/finish.
  const deityDeepLink = Boolean(initialDeity && deities.some((deity) => deity.id === initialDeity));
  const explicitSize = initialSize && sizeCodes.includes(initialSize) ? initialSize : null;
  const firstSize = explicitSize || (product.is_temple_edition && !deityDeepLink ? "18x24" : "8x12");
  const [sizeCode, setSizeCode] = useState(firstSize);
  const finishesForSize = useMemo(
    () => pricing.filter((row) => row.size_code === sizeCode),
    [pricing, sizeCode],
  );
  const initialFinishValid =
    initialFinish && finishesForSize.some((row) => row.finish_code === initialFinish) ? initialFinish : null;
  const [finishCode, setFinishCode] = useState(
    initialFinishValid ||
      (product.is_temple_edition && !deityDeepLink && finishesForSize.some((row) => row.finish_code === "temple")
        ? "temple"
        : finishesForSize.some((row) => row.finish_code === "simple")
          ? "simple"
          : finishesForSize[0]?.finish_code || "simple"),
  );

  useEffect(() => {
    if (!finishesForSize.some((row) => row.finish_code === finishCode) && finishesForSize[0]) {
      setFinishCode(finishesForSize[0].finish_code);
    }
  }, [finishesForSize, finishCode]);

  const activeVariant =
    finishesForSize.find((row) => row.finish_code === finishCode) || finishesForSize[0] || pricing[0];
  const activeSpec = DEVOTIONAL_VARIANT_SPECS[activeVariant.id] || DEVOTIONAL_VARIANT_SPECS["8x12-simple"];
  const activeFinish = activeVariant.finish_code as FrameFinish;
  const activeMeta = finishMeta(activeFinish);

  const [view, setView] = useState<"photo" | "finish" | "wall">(product.is_temple_edition ? "photo" : "finish");
  const [deityQuery, setDeityQuery] = useState("");
  const [deityId, setDeityId] = useState(() => {
    if (initialDeity && deities.some((deity) => deity.id === initialDeity)) return initialDeity;
    if (product.default_deity_id) return product.default_deity_id;
    return product.is_memorial ? "custom-upload" : "dwarkadhish";
  });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [script, setScript] = useState<ScriptCode>("gujarati");
  const [nameText, setNameText] = useState("");
  const [tithiText, setTithiText] = useState("");
  const [blessingText, setBlessingText] = useState("");
  const [cartBusy, setCartBusy] = useState(false);

  useEffect(() => {
    if (initialDeity && deities.some((deity) => deity.id === initialDeity)) setDeityId(initialDeity);
    // Only react to a changed deep-link parameter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDeity]);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const selectedDeity = deities.find((deity) => deity.id === deityId);
  const customDeity =
    !product.is_memorial && !photoFile && selectedDeity && product.default_deity_id !== selectedDeity.id
      ? selectedDeity
      : null;
  const displayTitle = customDeity
    ? `${shortDeityName(customDeity.name)} Devotional Photo Frame with Custom Nameplate`
    : product.title;
  const filteredDeities = useMemo(() => {
    const query = deityQuery.trim().toLowerCase();
    if (!query) return deities;
    return deities.filter(
      (deity) =>
        deity.name.toLowerCase().includes(query) ||
        deity.subtitle.toLowerCase().includes(query) ||
        deity.region_group.toLowerCase().includes(query),
    );
  }, [deities, deityQuery]);

  const copy = SCRIPT_COPY[script];

  const previewImage = product.is_memorial
    ? photoPreviewUrl || product.image_url
    : photoFile && photoPreviewUrl
      ? photoPreviewUrl
      : (selectedDeity?.image_url && !photoFile ? selectedDeity.image_url : product.image_url);
  // The stock memorial photo is itself a temple-frame product shot; for Simple and
  // Glassless Acrylic mockups use its portrait crop so the preview doesn't show a
  // frame inside a frame. Uploaded photos and the Temple finish use the original.
  const mockupImage =
    product.is_memorial && !photoPreviewUrl && activeFinish !== "temple"
      ? "/products/temple-frames/memorial-portrait-crop.jpg"
      : previewImage;

  const subjectLabel = product.is_memorial
    ? photoFile
      ? `Uploaded Memorial Photo (${photoFile.name})`
      : "Custom Memorial Portrait (Free Old Photo Restoration Included)"
    : photoFile
      ? `Custom Uploaded Photo (${photoFile.name})`
      : selectedDeity?.name || product.title;

  const nameplateText = [nameText.trim(), tithiText.trim()].filter(Boolean).join(" · ") || undefined;
  const customSummary = product.is_memorial
    ? [
        nameText.trim() ? `Name: ${nameText.trim()}` : null,
        tithiText.trim() ? `Date & Tithi: ${tithiText.trim()}` : null,
        blessingText.trim() ? `Blessing: ${blessingText.trim()}` : null,
      ]
        .filter(Boolean)
        .join(" | ")
    : nameText.trim();

  const waHref = whatsappLink(
    [
      "Hello Rajmoti Studio, I want to order:",
      `*${displayTitle}*`,
      `• Subject / Photo: ${subjectLabel}`,
      `• Size: ${activeVariant.size_label}`,
      `• Frame Finish: ${activeVariant.finish_label}`,
      `• SKU: ${activeVariant.sku}`,
      `• Price: ₹${activeVariant.price_inr.toLocaleString("en-IN")}`,
      customSummary ? `• Custom Text (${copy.tab}): ${customSummary}` : null,
      `• Script: ${copy.tab}`,
      photoFile ? `• Photo File: ${photoFile.name} (I will send it here on WhatsApp)` : null,
      product.is_memorial ? "• Please include free old photo restoration & background retouching." : null,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  const liveJsonLd = useMemo(
    () =>
      buildProductJsonLd({
        siteUrl: SITE_URL,
        slug: product.id,
        title: displayTitle,
        description: product.description,
        images: [product.image_url, selectedDeity?.image_url || ""].filter(Boolean),
        sku: product.sku,
        category: DEVOTIONAL_CATEGORIES.find((item) => item.id === product.category_id)?.name,
        offers: devotionalOffers(pricing, product.id),
      }),
    [product, pricing, selectedDeity, displayTitle],
  );
  useLiveProductJsonLd(liveJsonLd);

  function chooseSize(code: string) {
    setSizeCode(code);
    setView("finish");
  }

  function chooseFinish(code: string) {
    setFinishCode(code);
    setView("finish");
  }

  function buyNow() {
    if (cartBusy) return;
    setCartBusy(true);
    try {
      const optionProduct = seedProducts.find((item) => item.id === "DEVOTIONAL-FRAMES");
      const designId = crypto.randomUUID();
      if (photoFile) attachCartPhotos(designId, [photoFile]);
      onBuyNow({
        productId: "DEVOTIONAL-FRAMES",
        variantId: activeVariant.id,
        quantity: 1,
        personalisation: optionProduct?.personalisation[0] || "Deity portrait or uploaded memorial photo",
        packaging: optionProduct?.packaging[0] || "Safe Bubble-Box Shipping",
        orderType: optionProduct?.orderTypes[0] || "Finished",
        quoteOnly: false,
        design: {
          id: designId,
          kind: "frame",
          settings: {
            productId: product.id,
            subject: subjectLabel,
            deityId: product.is_memorial ? null : deityId,
            deityName: product.is_memorial ? null : selectedDeity?.name || null,
            script,
            size: activeVariant.size_label,
            sizeCode: activeVariant.size_code,
            finish: activeVariant.finish_label,
            finishCode: activeVariant.finish_code,
            sku: activeVariant.sku,
            customText: customSummary || "",
            nameText: nameText.trim(),
            tithiDate: tithiText.trim(),
            blessing: blessingText.trim(),
            restorationIncluded: product.is_memorial,
          },
          photoSlots: photoFile
            ? [{ source: "upload", index: 0 }]
            : [{ source: "sample", path: product.image_url }],
          photoCount: photoFile ? 1 : 0,
        },
      });
    } finally {
      // Re-enable after the cart dialog has opened.
      window.setTimeout(() => setCartBusy(false), 600);
    }
  }

  const ActiveIcon = activeMeta.Icon;

  return (
    <>
      <div className="pdp-grid">
        {/* ---------------- Gallery ---------------- */}
        <div className="pdp-gallery">
          <div className="pdp-gallery__stage">
            <div className="pdp-gallery__badges">
              <span className={`pdp-pill ${activeFinish === "temple" ? "pdp-pill--gold" : "pdp-pill--green"}`}>
                {activeFinish === "temple"
                  ? `₹${activeVariant.price_inr.toLocaleString("en-IN")} · Complete Mandir Edition`
                  : `₹${activeVariant.price_inr.toLocaleString("en-IN")} · ${activeVariant.size_label}`}
              </span>
              <button
                type="button"
                className="pdp-pill pdp-pill--light"
                onClick={() => setView((current) => (current === "wall" ? "finish" : "wall"))}
                aria-pressed={view === "wall"}
              >
                <Ruler size={13} aria-hidden /> {view === "wall" ? "Back to frame preview" : "Wall scale preview"}
              </button>
            </div>

            {view === "photo" && (
              <div className="w-full max-w-md pt-8">
                <img
                  src={product.image_url}
                  alt={product.alt_text}
                  width={819}
                  height={1024}
                  className="mx-auto aspect-[4/5] w-full rounded-2xl object-contain"
                  draggable={false}
                  onContextMenu={(event) => event.preventDefault()}
                />
                <p className="mt-3 text-center text-[11px] text-[#7a756c]">
                  Actual studio craft · {product.is_temple_edition ? "18×24 Temple Frame with canopy spotlights & brass ghanti" : "finished frame reference"}
                </p>
              </div>
            )}

            {view === "finish" && (
              <div className="w-full pt-10 pb-6">
                <div className="mx-auto w-full max-w-[300px]">
                  <FrameMockup
                    image={mockupImage}
                    alt={`${product.title} — ${activeVariant.size_label} ${activeMeta.name} preview`}
                    finish={activeFinish}
                    sizeCode={activeVariant.size_code}
                    nameplate={nameplateText || (product.is_memorial ? undefined : "|| જય શ્રી કૃષ્ણ ||")}
                    label={`${activeVariant.size_label} · ${activeMeta.name}`}
                  />
                </div>
                <p className="mx-auto mt-7 max-w-sm text-center text-[11px] leading-relaxed text-[#7a756c]">
                  Visual mockup of your selection — click the thumbnails below to see the real studio
                  craft, or open the wall scale preview to compare sizes next to a sofa.
                </p>
              </div>
            )}

            {view === "wall" && (
              <div className="w-full pt-12">
                <WallScalePreview
                  image={mockupImage}
                  alt={`${shortDeityName(subjectLabel)} ${activeMeta.name}`}
                  activeSize={activeVariant.size_code}
                  activeFinish={activeFinish}
                  onSelectSize={(code) => {
                    if (sizeCodes.includes(code)) {
                      chooseSize(code);
                      setView("wall");
                    }
                  }}
                />
              </div>
            )}
          </div>

          <div className="pdp-gallery__thumbs" role="group" aria-label="Product gallery views">
            <button
              type="button"
              className="pdp-thumb"
              aria-pressed={view === "photo"}
              onClick={() => setView("photo")}
            >
              <Sparkles size={16} aria-hidden />
              Real studio photo
            </button>
            <button
              type="button"
              className="pdp-thumb"
              aria-pressed={view === "finish"}
              onClick={() => setView("finish")}
            >
              <ActiveIcon size={16} aria-hidden />
              {activeMeta.name}
              <span>{activeVariant.size_label.replace(" Inches", "")} · {activeFinish}</span>
            </button>
            <button
              type="button"
              className="pdp-thumb"
              aria-pressed={view === "wall"}
              onClick={() => setView("wall")}
            >
              <Ruler size={16} aria-hidden />
              Wall scale
              <span>Next to a 3-seater sofa</span>
            </button>
          </div>
        </div>

        {/* ---------------- Buy box ---------------- */}
        <div className="pdp-buybox">
          <div>
            <p className="ed-kicker">
              Rajmoti Studio · Jetpur · {product.is_memorial ? "Memorial & Pitru Tribute" : "Devotional & Mandir Frames"}
            </p>
            <h1 className="pdp-buybox__title">{displayTitle}</h1>
            <p className="pdp-buybox__tagline">{product.tagline}</p>
            <div className="pdp-price-row">
              <span key={activeVariant.id} className="pdp-price pdp-price--animate" aria-live="polite">
                ₹{activeVariant.price_inr.toLocaleString("en-IN")}
              </span>
              <span className="pdp-price-note">
                {activeVariant.size_label} · {activeMeta.name} · SKU {activeVariant.sku}
              </span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-[#555149]">{activeSpec.description}</p>
          </div>

          {/* 1. Size */}
          <div>
            <p className="pdp-section-label">
              1. Choose size <small>Same unified page — price updates live</small>
            </p>
            <div className="pdp-size-grid" role="group" aria-label="Choose frame size">
              {sizeCodes.map((code) => {
                const rows = pricing.filter((row) => row.size_code === code);
                const from = Math.min(...rows.map((row) => row.price_inr));
                return (
                  <button
                    key={code}
                    type="button"
                    className="pdp-size-btn"
                    aria-pressed={sizeCode === code}
                    onClick={() => chooseSize(code)}
                  >
                    <strong>{code.replace("x", " × ")} in</strong>
                    <span>from ₹{from.toLocaleString("en-IN")}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Finish */}
          <div>
            <p className="pdp-section-label">
              2. Choose frame finish <small>{finishesForSize.length} options at this size</small>
            </p>
            <div className="pdp-finish-list" role="group" aria-label="Choose frame finish">
              {finishesForSize.map((row) => {
                const meta = finishMeta(row.finish_code);
                const Icon = meta.Icon;
                return (
                  <button
                    key={row.id}
                    type="button"
                    className="pdp-finish-btn"
                    aria-pressed={finishCode === row.finish_code}
                    onClick={() => chooseFinish(row.finish_code)}
                  >
                    <span className="pdp-finish-btn__name">
                      <Icon size={17} aria-hidden />
                      <span>
                        {meta.name}
                        <span className="pdp-finish-btn__desc">{meta.desc}</span>
                      </span>
                    </span>
                    <span className="pdp-finish-btn__price">₹{row.price_inr.toLocaleString("en-IN")}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Customisation */}
          <div className="pdp-custom">
            <p className="pdp-section-label !mb-0">
              3. {product.is_memorial ? "Memorial portrait & nameplate" : "Deity, photo & nameplate"}
              <small>{product.is_memorial ? "Free restoration included" : "17+ deities"}</small>
            </p>

            {product.is_memorial ? (
              <p className="pdp-custom__badge">
                <Sparkles size={15} aria-hidden />
                <span>
                  <strong>Free Old Photo Restoration Included</strong> — we repair scratches, fading,
                  stains and replace the background before printing your memorial portrait.
                </span>
              </p>
            ) : (
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 rounded-[10px] border border-[rgba(48,46,41,0.18)] bg-white px-2.5 py-2 text-xs">
                  <Search size={13} className="text-stone-500" aria-hidden />
                  <input
                    type="text"
                    value={deityQuery}
                    onChange={(event) => setDeityQuery(event.target.value)}
                    placeholder="Search deity (Dwarkadhish, Shrinathji, Jalaram, Khodiyar...)"
                    className="w-full bg-transparent outline-none"
                    aria-label="Search deity"
                  />
                </label>
                <div className="pdp-deity-chips" role="group" aria-label="Choose deity">
                  {filteredDeities.map((deity) => (
                    <button
                      key={deity.id}
                      type="button"
                      className="pdp-chip"
                      aria-pressed={deityId === deity.id && !photoFile}
                      title={`${deity.name} · ${deity.subtitle}`}
                      onClick={() => {
                        setDeityId(deity.id);
                        setPhotoFile(null);
                        setView("finish");
                      }}
                    >
                      {shortDeityName(deity.name)}
                    </button>
                  ))}
                  {filteredDeities.length === 0 && (
                    <span className="text-[11px] text-stone-500">
                      No deity matches “{deityQuery}”. Upload a custom photo below and we will craft it.
                    </span>
                  )}
                </div>
                {selectedDeity && !photoFile && (
                  <p className="text-[11px] leading-relaxed text-[#6d685f]">
                    Selected: <strong className="text-[#203e2c]">{selectedDeity.name}</strong> ·{" "}
                    {selectedDeity.subtitle} ({selectedDeity.region_group === "saurashtra" ? "Saurashtra" : "All-India"})
                  </p>
                )}
                <select
                  aria-label="Deity (full list)"
                  value={deityId}
                  onChange={(event) => {
                    setDeityId(event.target.value);
                    if (event.target.value !== "custom-upload") setPhotoFile(null);
                    setView("finish");
                  }}
                  className="pdp-select"
                >
                  {deities.map((deity) => (
                    <option key={deity.id} value={deity.id}>
                      {deity.name} — {deity.subtitle}
                    </option>
                  ))}
                  <option value="custom-upload">Other / Upload a custom portrait</option>
                </select>
              </div>
            )}

            <div>
              <span className="pdp-field-label">
                {product.is_memorial
                  ? "Upload the photo for restoration (optional here — you can also send it on WhatsApp)"
                  : "Or upload your own deity / family photo (optional)"}
              </span>
              <div className="pdp-upload-row">
                <label className="pdp-upload-btn">
                  <ImagePlus size={15} aria-hidden />
                  <span>{photoFile ? "Change photo" : "Upload photo"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      setPhotoFile(file);
                      if (file) {
                        if (!product.is_memorial) setDeityId("custom-upload");
                        setView("finish");
                      }
                    }}
                  />
                </label>
                {photoFile && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600"
                    onClick={() => {
                      setPhotoFile(null);
                      if (product.is_memorial) setDeityId("custom-upload");
                      else if (deityId === "custom-upload") setDeityId(product.default_deity_id || "dwarkadhish");
                    }}
                  >
                    <X size={13} aria-hidden /> Remove
                  </button>
                )}
                <span className="text-[10.5px] text-[#7a756c]">JPG, PNG or WebP · up to 10 MB</span>
              </div>
              {photoFile && photoPreviewUrl && (
                <div className="pdp-upload-preview mt-2">
                  <img src={photoPreviewUrl} alt="Uploaded photo preview" />
                  <span className="flex items-center gap-1 truncate">
                    <CheckCircle2 size={13} aria-hidden /> {photoFile.name}
                    {product.is_memorial ? " · free restoration applied by our retoucher" : ""}
                  </span>
                </div>
              )}
            </div>

            <div>
              <span className="pdp-field-label">Nameplate / custom text language</span>
              <div className="pdp-script-tabs" role="group" aria-label="Nameplate script">
                {(Object.keys(SCRIPT_COPY) as ScriptCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="pdp-script-tab"
                    aria-pressed={script === code}
                    onClick={() => setScript(code)}
                  >
                    {SCRIPT_COPY[code].tab}
                  </button>
                ))}
              </div>

              {product.is_memorial ? (
                <div className="grid gap-2.5">
                  <label className="block">
                    <span className="pdp-field-label">{copy.memorialNameLabel}</span>
                    <input
                      type="text"
                      lang={copy.lang}
                      value={nameText}
                      onChange={(event) => setNameText(event.target.value)}
                      placeholder={copy.memorialNamePlaceholder}
                      className="pdp-input"
                      maxLength={90}
                    />
                  </label>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <label className="block">
                      <span className="pdp-field-label">{copy.tithiLabel}</span>
                      <input
                        type="text"
                        lang={copy.lang}
                        value={tithiText}
                        onChange={(event) => setTithiText(event.target.value)}
                        placeholder={copy.tithiPlaceholder}
                        className="pdp-input"
                        maxLength={90}
                      />
                    </label>
                    <label className="block">
                      <span className="pdp-field-label">{copy.blessingLabel}</span>
                      <input
                        type="text"
                        lang={copy.lang}
                        value={blessingText}
                        onChange={(event) => setBlessingText(event.target.value)}
                        placeholder={copy.blessingPlaceholder}
                        className="pdp-input"
                        maxLength={60}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <label className="block">
                  <span className="pdp-field-label">
                    {selectedDeity ? `Nameplate or mantra for ${shortDeityName(selectedDeity.name)}` : copy.godNameLabel}
                  </span>
                  <input
                    type="text"
                    lang={copy.lang}
                    value={nameText}
                    onChange={(event) => setNameText(event.target.value)}
                    placeholder={copy.godNamePlaceholder}
                    className="pdp-input"
                    maxLength={90}
                  />
                </label>
              )}
              <p className="mt-2 text-[10.5px] leading-relaxed text-[#7a756c]">
                Nameplate text is printed exactly as typed. Our designer confirms the spelling and
                layout on WhatsApp before printing.
              </p>
            </div>
          </div>

          {/* CTAs */}
          <div className="pdp-cta-grid">
            <button type="button" onClick={buyNow} className="pdp-cta-primary" disabled={cartBusy}>
              <ShoppingBag size={17} aria-hidden /> Buy Now · ₹{activeVariant.price_inr.toLocaleString("en-IN")}
            </button>
            <a href={waHref} target="_blank" rel="noreferrer" className="pdp-cta-wa">
              <MessageCircle size={17} aria-hidden /> Order &amp; Send Photo on WhatsApp
            </a>
          </div>

          <div className="pdp-trust">
            <span>
              <Award size={14} aria-hidden /> Since 1982 · Jetpur
            </span>
            <span>
              <ShieldCheck size={14} aria-hidden /> Unbreakable glassless acrylic
            </span>
            <span>
              <Truck size={14} aria-hidden /> Bubble-box shipping across India
            </span>
            <span>
              <Info size={14} aria-hidden /> Free restoration on memorial photos
            </span>
          </div>
        </div>
      </div>

      {/* ---------------- Details ---------------- */}
      <div className="pdp-details">
        <section className="pdp-card" aria-labelledby="pdp-about-heading">
          <p className="ed-kicker">About this frame</p>
          <h2 id="pdp-about-heading" className="mt-1">
            {product.is_memorial ? "A dignified tribute, made with care." : "Crafted for your mandir and home."}
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-[#555149]">{product.description}</p>
          <div className="pdp-glance">
            {product.specs.map((spec) => (
              <div key={spec.label} className="pdp-glance__item">
                <CheckCircle2 size={15} aria-hidden />
                <span>
                  <strong className="text-[#203e2c]">{spec.label}:</strong> {spec.value}
                </span>
              </div>
            ))}
          </div>
          {product.is_memorial && (
            <p className="pdp-custom__badge mt-3">
              <Sparkles size={15} aria-hidden />
              <span>
                Free Old Photo Restoration Included with every memorial frame — send a photo of the
                original print on WhatsApp or upload it above.
              </span>
            </p>
          )}
        </section>

        <section className="pdp-card" aria-labelledby="pdp-spec-heading">
          <p className="ed-kicker">Variant specification sheet</p>
          <h2 id="pdp-spec-heading" className="mt-1">
            {activeMacroLabel(activeVariant)}
          </h2>
          <table className="pdp-spec-table">
            <tbody>
              <tr>
                <th>Size / finish</th>
                <td>
                  {activeVariant.size_label} · {activeMeta.name}
                </td>
              </tr>
              <tr>
                <th>Material &amp; build</th>
                <td>{activeSpec.material}</td>
              </tr>
              <tr>
                <th>Front &amp; finish</th>
                <td>{activeSpec.front}</td>
              </tr>
              <tr>
                <th>Glass vs acrylic</th>
                <td>{activeSpec.glass}</td>
              </tr>
              <tr>
                <th>Canopy lighting</th>
                <td>{activeSpec.lighting}</td>
              </tr>
              <tr>
                <th>Hardware &amp; mounting</th>
                <td>{activeSpec.hardware}</td>
              </tr>
              <tr>
                <th>Approx. weight</th>
                <td className="whitespace-nowrap">
                  <Weight size={13} className="mr-1 inline" aria-hidden /> {activeSpec.weight}
                </td>
              </tr>
              <tr>
                <th>Shipping box</th>
                <td>
                  <Package size={13} className="mr-1 inline" aria-hidden /> {activeSpec.box}
                </td>
              </tr>
              <tr>
                <th>Delivery</th>
                <td>{activeSpec.shipping}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <section className="pdp-card mt-6" aria-labelledby="pdp-compare-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="ed-kicker">Every size &amp; finish on one page</p>
            <h2 id="pdp-compare-heading" className="mt-1">
              Compare all {pricing.length} priced variants
            </h2>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
            Prices shown are final studio prices in INR. Select a row to update the gallery, wall
            scale and specification sheet above. Pan-India shipping &amp; delivery time are confirmed
            on WhatsApp.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="pdp-variant-table">
            <thead>
              <tr>
                <th>Size</th>
                <th>Finish</th>
                <th>SKU</th>
                <th>Price (INR)</th>
              </tr>
            </thead>
            <tbody>
              {pricing.map((row) => (
                <tr key={row.id} data-active={row.id === activeVariant.id}>
                  <td>
                    <button type="button" onClick={() => chooseSize(row.size_code)}>
                      {row.size_label}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => {
                        setSizeCode(row.size_code);
                        setFinishCode(row.finish_code);
                        setView("finish");
                      }}
                    >
                      {finishMeta(row.finish_code).name}
                    </button>
                  </td>
                  <td>{row.sku}</td>
                  <td>₹{row.price_inr.toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#6d685f]">
          Need a larger size, a different deity or a bulk order for a temple or corporate gift?{" "}
          <a
            className="font-semibold text-[#203e2c] underline"
            href={whatsappLink(`Hello Rajmoti Studio, I need a custom quote for ${product.title}.`)}
            target="_blank"
            rel="noreferrer"
          >
            Message the studio on WhatsApp
          </a>
          .
        </p>
      </section>

      <div className="pdp-wa-sticky">
        <button type="button" className="pdp-cta-primary" onClick={buyNow} disabled={cartBusy}>
          <ShoppingBag size={16} aria-hidden /> Buy Now · ₹{activeVariant.price_inr.toLocaleString("en-IN")}
        </button>
        <a href={waHref} target="_blank" rel="noreferrer" className="pdp-cta-wa">
          <MessageCircle size={16} aria-hidden /> WhatsApp Order
        </a>
      </div>
    </>
  );
}

function activeMacroLabel(row: DevotionalPricingRow) {
  const meta = finishMeta(row.finish_code);
  return `${row.size_label} · ${meta.name}`;
}

/* ------------------------------------------------------------------ */
/*  Personalised Photo Gifts PDP                                       */
/* ------------------------------------------------------------------ */

const GIFT_SCRIPT_COPY: Record<
  ScriptCode,
  { tab: string; lang: string; nameLabel: string; namePlaceholder: string; messageLabel: string; messagePlaceholder: string }
> = {
  gujarati: {
    tab: "ગુજરાતી",
    lang: "gu",
    nameLabel: "Name / Date (ગુજરાતી)",
    namePlaceholder: "પરિવારનું નામ / તારીખ",
    messageLabel: "Message / Blessing (ગુજરાતી)",
    messagePlaceholder: "જન્મદિવસની શુભેચ્છા!",
  },
  hindi: {
    tab: "हिन्दी",
    lang: "hi",
    nameLabel: "Name / Date (हिन्दी)",
    namePlaceholder: "परिवार का नाम / तारीख",
    messageLabel: "Message / Blessing (हिन्दी)",
    messagePlaceholder: "जन्मदिन की हार्दिक शुभकामनाएँ!",
  },
  english: {
    tab: "English",
    lang: "en",
    nameLabel: "Name / Date (English)",
    namePlaceholder: "Family name / date",
    messageLabel: "Message / Blessing (English)",
    messagePlaceholder: "Happy birthday, with love!",
  },
};

function GiftPdp({
  seedProduct,
  onBuyNow,
}: {
  seedProduct: Product;
  onBuyNow: (line: QuoteLine) => void;
}) {
  const [products] = useProducts();
  const product = products.find((item) => item.id === seedProduct.id) || seedProduct;
  const [variantId, setVariantId] = useState(product.variants[0]?.id || "");
  const variant = product.variants.find((item) => item.id === variantId) || product.variants[0];
  const price = variant ? giftPrice(product, variant) : null;
  const minPrice = minimumGiftPrice(product);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [script, setScript] = useState<ScriptCode>("gujarati");
  const [nameText, setNameText] = useState("");
  const [messageText, setMessageText] = useState("");
  const [activeImage, setActiveImage] = useState(0);
  const [cartBusy, setCartBusy] = useState(false);
  const copy = GIFT_SCRIPT_COPY[script];

  const images = useMemo(() => {
    const list = [giftImage(product), giftSample(product.category, product.id)];
    if (product.category === "gods-collection") list.push("/deities/shrinathji.jpg");
    if (product.category === "drinkware") list.push("/products/mug-sample-couple.jpg");
    if (["frames", "wooden", "acrylic", "canvas", "prints"].includes(product.category)) {
      list.push("/products/frame-sample-wedding.jpg", "/products/frame-sample-family.jpg");
    }
    return [...new Set(list.filter(Boolean))];
  }, [product]);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const customSummary = [
    nameText.trim() ? `Name: ${nameText.trim()}` : null,
    messageText.trim() ? `Message: ${messageText.trim()}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const waHref = whatsappLink(
    [
      "Hello Rajmoti Studio, I want to order:",
      `*${product.name}*`,
      `• Variant: ${variant?.size || ""} · ${variant?.finish || ""}`,
      `• Price: ${price != null ? `₹${price.toLocaleString("en-IN")}` : "Please share a quote"}`,
      customSummary ? `• Custom Text (${copy.tab}): ${customSummary}` : null,
      photoFile ? `• Photo File: ${photoFile.name} (I will send it here on WhatsApp)` : null,
      "• Please confirm the design proof before printing.",
    ]
      .filter(Boolean)
      .join("\n"),
  );

  const liveJsonLd = useMemo(
    () =>
      buildProductJsonLd({
        siteUrl: SITE_URL,
        slug: product.id,
        title: product.name,
        description: product.description,
        images: [images[0]],
        sku: product.id,
        category: product.type,
        offers: product.variants
          .map((item) => ({ variant: item, price: giftPrice(product, item) }))
          .filter((entry): entry is { variant: typeof variant; price: number } => entry.price != null)
          .map(({ variant: item, price: itemPrice }) => ({
            name: `${item.size} — ${item.finish}`,
            price: itemPrice,
            sku: item.id,
            url: `/products/${product.id}?variant=${item.id}`,
          })),
      }),
    [product, images],
  );
  useLiveProductJsonLd(liveJsonLd);

  function buyNow() {
    if (cartBusy || !variant) return;
    setCartBusy(true);
    try {
      const designId = crypto.randomUUID();
      if (photoFile) attachCartPhotos(designId, [photoFile]);
      onBuyNow({
        productId: product.id,
        variantId: variant.id,
        quantity: 1,
        personalisation: product.personalisation[0] || "Photo",
        packaging: product.packaging[0] || "Standard",
        orderType: product.orderTypes[0] || "Finished",
        quoteOnly: price == null,
        design: {
          id: designId,
          kind: "gift",
          settings: {
            script,
            nameText: nameText.trim(),
            messageText: messageText.trim(),
            customText: customSummary,
            size: variant.size,
            finish: variant.finish,
          },
          photoSlots: photoFile ? [{ source: "upload", index: 0 }] : [],
          photoCount: photoFile ? 1 : 0,
        },
      });
    } finally {
      window.setTimeout(() => setCartBusy(false), 600);
    }
  }

  return (
    <>
      <div className="pdp-grid">
        <div className="pdp-gallery">
          <div className="pdp-gallery__stage">
            <div className="pdp-gallery__badges">
              <span className="pdp-pill pdp-pill--green">
                {price != null ? `₹${price.toLocaleString("en-IN")} · Live studio price` : "Custom quote on WhatsApp"}
              </span>
              <span className="pdp-pill pdp-pill--light">
                <Sparkles size={13} aria-hidden /> Personalized in Jetpur
              </span>
            </div>
            <div className="w-full max-w-md pt-8">
              <img
                src={photoPreviewUrl || images[activeImage] || images[0]}
                alt={photoFile ? "Your uploaded photo preview" : `${product.name} — sample personalised by Rajmoti Studio`}
                width={900}
                height={675}
                className="mx-auto aspect-[4/3] w-full rounded-2xl object-contain"
                draggable={false}
                onContextMenu={(event) => event.preventDefault()}
              />
              <p className="mt-3 text-center text-[11px] text-[#7a756c]">
                {photoPreviewUrl
                  ? "Your uploaded photo — our designer shares a proof before printing."
                  : "Sample artwork for this gift family. Upload your photo and we share a design proof before printing."}
              </p>
            </div>
          </div>
          <div className="pdp-gallery__thumbs" role="group" aria-label="Gift artwork views">
            {images.map((image, index) => (
              <button
                key={image}
                type="button"
                className="pdp-thumb"
                aria-pressed={!photoPreviewUrl && activeImage === index}
                onClick={() => {
                  setActiveImage(index);
                  setPhotoFile(null);
                }}
              >
                <img
                  src={image}
                  alt=""
                  className="h-12 w-16 rounded object-cover"
                  draggable={false}
                  onContextMenu={(event) => event.preventDefault()}
                />
                {index === 0 ? "Product view" : `Sample ${index + 1}`}
              </button>
            ))}
            {photoPreviewUrl && (
              <button type="button" className="pdp-thumb" aria-pressed onClick={() => setPhotoFile(null)}>
                <img src={photoPreviewUrl} alt="" className="h-12 w-16 rounded object-cover" />
                Your photo
              </button>
            )}
          </div>
        </div>

        <div className="pdp-buybox">
          <div>
            <p className="ed-kicker">Rajmoti Studio · {product.type}</p>
            <h1 className="pdp-buybox__title">{product.name}</h1>
            <p className="pdp-buybox__tagline">{product.description}</p>
            <div className="pdp-price-row">
              <span key={variant?.id || price || "quote"} className="pdp-price pdp-price--animate" aria-live="polite">
                {price != null ? `₹${price.toLocaleString("en-IN")}` : "Custom Quote"}
              </span>
              <span className="pdp-price-note">
                {variant ? `${variant.size} · ${variant.finish}` : "Choose a variant"}
                {minPrice != null && product.variants.length > 1 ? ` · ${product.variants.length} variants from ₹${minPrice.toLocaleString("en-IN")}` : ""}
              </span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-[#555149]">
              {price != null
                ? "Price is published live by the studio for this exact variant. Studio pickup in Jetpur or home delivery across India."
                : "This variant is personalised to order — send your photo and details on WhatsApp for an exact quotation and design proof."}
            </p>
          </div>

          <div>
            <p className="pdp-section-label">
              1. Choose size / variant <small>{product.variants.length} options</small>
            </p>
            <div className="pdp-size-grid" role="group" aria-label="Choose gift variant">
              {product.variants.map((item) => {
                const itemPrice = giftPrice(product, item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="pdp-size-btn"
                    aria-pressed={variant?.id === item.id}
                    onClick={() => setVariantId(item.id)}
                  >
                    <strong>{item.size}</strong>
                    <span>
                      {item.finish} · {itemPrice != null ? `₹${itemPrice.toLocaleString("en-IN")}` : "Quote"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pdp-custom">
            <p className="pdp-section-label !mb-0">
              2. Add your photo &amp; custom text <small>Free design proof</small>
            </p>
            <p className="pdp-custom__badge">
              <Sparkles size={15} aria-hidden />
              <span>
                <strong>Free Old Photo Restoration Included</strong> on old or damaged photographs —
                scratches, fading and background are cleaned up before printing.
              </span>
            </p>
            <div className="pdp-upload-row">
              <label className="pdp-upload-btn">
                <ImagePlus size={15} aria-hidden />
                <span>{photoFile ? "Change photo" : "Upload photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setPhotoFile(file);
                  }}
                />
              </label>
              {photoFile && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600"
                  onClick={() => setPhotoFile(null)}
                >
                  <X size={13} aria-hidden /> Remove
                </button>
              )}
              <span className="text-[10.5px] text-[#7a756c]">JPG, PNG or WebP · up to 10 MB</span>
            </div>
            {photoFile && photoPreviewUrl && (
              <div className="pdp-upload-preview">
                <img src={photoPreviewUrl} alt="Uploaded photo preview" />
                <span className="flex items-center gap-1 truncate">
                  <CheckCircle2 size={13} aria-hidden /> {photoFile.name}
                </span>
              </div>
            )}

            <div>
              <span className="pdp-field-label">Nameplate / message language</span>
              <div className="pdp-script-tabs" role="group" aria-label="Custom text script">
                {(Object.keys(GIFT_SCRIPT_COPY) as ScriptCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="pdp-script-tab"
                    aria-pressed={script === code}
                    onClick={() => setScript(code)}
                  >
                    {GIFT_SCRIPT_COPY[code].tab}
                  </button>
                ))}
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="pdp-field-label">{copy.nameLabel}</span>
                  <input
                    type="text"
                    lang={copy.lang}
                    value={nameText}
                    onChange={(event) => setNameText(event.target.value)}
                    placeholder={copy.namePlaceholder}
                    className="pdp-input"
                    maxLength={70}
                  />
                </label>
                <label className="block">
                  <span className="pdp-field-label">{copy.messageLabel}</span>
                  <input
                    type="text"
                    lang={copy.lang}
                    value={messageText}
                    onChange={(event) => setMessageText(event.target.value)}
                    placeholder={copy.messagePlaceholder}
                    className="pdp-input"
                    maxLength={90}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="pdp-cta-grid">
            <button type="button" onClick={buyNow} className="pdp-cta-primary" disabled={cartBusy || !variant}>
              <ShoppingBag size={17} aria-hidden />{" "}
              {price != null ? `Buy Now · ₹${price.toLocaleString("en-IN")}` : "Add to Quote Shortlist"}
            </button>
            <a href={waHref} target="_blank" rel="noreferrer" className="pdp-cta-wa">
              <MessageCircle size={17} aria-hidden /> Order &amp; Send Photo on WhatsApp
            </a>
          </div>

          <div className="pdp-trust">
            <span>
              <Award size={14} aria-hidden /> Since 1982 · Jetpur
            </span>
            <span>
              <Sparkles size={14} aria-hidden /> Free design proof before printing
            </span>
            <span>
              <Truck size={14} aria-hidden /> Safe packing · Pan-India delivery
            </span>
          </div>
        </div>
      </div>

      <div className="pdp-details">
        <section className="pdp-card" aria-labelledby="gift-about-heading">
          <p className="ed-kicker">About this gift</p>
          <h2 id="gift-about-heading" className="mt-1">
            Personalised for the moment.
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-[#555149]">{product.description}</p>
          <div className="pdp-glance">
            <div className="pdp-glance__item">
              <ImagePlus size={15} aria-hidden />
              <span>
                <strong className="text-[#203e2c]">Photo upload:</strong> send a clear JPG/PNG/WebP — old
                or damaged photos get free restoration before printing.
              </span>
            </div>
            <div className="pdp-glance__item">
              <CheckCircle2 size={15} aria-hidden />
              <span>
                <strong className="text-[#203e2c]">Design proof:</strong> our studio shares a digital
                proof for approval before printing.
              </span>
            </div>
            <div className="pdp-glance__item">
              <Package size={15} aria-hidden />
              <span>
                <strong className="text-[#203e2c]">Gift-ready packing:</strong> protective wrapping
                suitable for courier or studio collection.
              </span>
            </div>
          </div>
        </section>

        <section className="pdp-card" aria-labelledby="gift-spec-heading">
          <p className="ed-kicker">Specification sheet</p>
          <h2 id="gift-spec-heading" className="mt-1">
            {variant ? `${variant.size} · ${variant.finish}` : product.name}
          </h2>
          <table className="pdp-spec-table">
            <tbody>
              <tr>
                <th>Product type</th>
                <td>{product.type}</td>
              </tr>
              <tr>
                <th>Material</th>
                <td>{product.material}</td>
              </tr>
              <tr>
                <th>Shape</th>
                <td>{product.shape}</td>
              </tr>
              <tr>
                <th>Printing / finish</th>
                <td>{product.printing}</td>
              </tr>
              <tr>
                <th>Photo capacity</th>
                <td>{product.photoCapacity}</td>
              </tr>
              <tr>
                <th>Personalisation</th>
                <td>{product.personalisation.join(" · ")}</td>
              </tr>
              <tr>
                <th>Production time</th>
                <td>{product.production}</td>
              </tr>
              <tr>
                <th>Packaging</th>
                <td>{product.packaging.join(" · ")}</td>
              </tr>
              <tr>
                <th>Delivery</th>
                <td>{product.delivery.join(" · ")}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <div className="pdp-wa-sticky">
        <button type="button" className="pdp-cta-primary" onClick={buyNow} disabled={cartBusy || !variant}>
          <ShoppingBag size={16} aria-hidden />{" "}
          {price != null ? `Buy Now · ₹${price.toLocaleString("en-IN")}` : "Add to Quote"}
        </button>
        <a href={waHref} target="_blank" rel="noreferrer" className="pdp-cta-wa">
          <MessageCircle size={16} aria-hidden /> WhatsApp Order
        </a>
      </div>
    </>
  );
}
