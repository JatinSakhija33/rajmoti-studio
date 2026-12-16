import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ImagePlus,
  MessageCircle,
  Ruler,
  Search,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { GiftCart } from "@/features/catalogue/GiftCart";
import { attachCartPhotos } from "@/features/catalogue/gift-design";
import { giftSample } from "@/features/catalogue/GiftDiscovery";
import { giftPrice } from "@/features/catalogue/gift-pricing";
import { seedProducts, useQuote, type QuoteLine } from "@/features/catalogue/store";
import { absUrl, STUDIO } from "@/lib/seo";
import { whatsappLink } from "@/lib/site";
import {
  DEVOTIONAL_DEITIES,
  DEVOTIONAL_PRICING_MATRIX,
  DEVOTIONAL_PRODUCTS,
  type DevotionalDeity,
  type DevotionalPricingRow,
  type DevotionalProduct,
} from "../../shared/devotional-catalogue";

function buildDynamicPdpJsonLd(
  slug: string,
  title: string,
  description: string,
  image: string,
  offers: { name: string; price: number; sku: string }[],
) {
  const prices = offers.map((o) => o.price).filter((p) => p > 0);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": absUrl(`/products/${slug}`),
    name: title,
    description,
    image: [absUrl(image)],
    sku: offers[0]?.sku || slug.toUpperCase(),
    brand: { "@type": "Brand", name: STUDIO.name },
    offers:
      prices.length > 0
        ? {
            "@type": "AggregateOffer",
            priceCurrency: "INR",
            lowPrice: String(Math.min(...prices)),
            highPrice: String(Math.max(...prices)),
            offerCount: String(offers.length),
            availability: "https://schema.org/InStock",
            offers: offers.map((o) => ({
              "@type": "Offer",
              name: o.name,
              sku: o.sku,
              priceCurrency: "INR",
              price: String(o.price),
              availability: "https://schema.org/InStock",
              seller: { "@type": "Organization", name: STUDIO.name },
            })),
          }
        : {
            "@type": "Offer",
            priceCurrency: "INR",
            availability: "https://schema.org/InStock",
            seller: { "@type": "Organization", name: STUDIO.name },
          },
  };
}

export const Route = createFileRoute("/products/$slug")({
  validateSearch: (s: Record<string, unknown>) => ({
    deity: typeof s.deity === "string" ? s.deity : undefined,
  }),
  loader: ({ params }) => {
    const devotional = DEVOTIONAL_PRODUCTS.find((p) => p.id === params.slug);
    if (devotional) return { kind: "devotional" as const, devotional };
    const gift = seedProducts.find((p) => p.id === params.slug);
    if (gift) return { kind: "gift" as const, gift };
    throw notFound();
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    if (loaderData.kind === "devotional") {
      const p = loaderData.devotional;
      const offers = DEVOTIONAL_PRICING_MATRIX.map((r) => ({
        name: `${r.size_label} - ${r.finish_label}`,
        price: r.price_inr,
        sku: r.sku,
      }));
      return {
        links: [{ rel: "canonical", href: absUrl(`/products/${params.slug}`) }],
        meta: [
          { title: `${p.title} | Rajmoti Studio` },
          { name: "description", content: p.tagline },
        ],
        scripts: [
          {
            type: "application/ld+json",
            children: JSON.stringify(
              buildDynamicPdpJsonLd(params.slug, p.title, p.description, p.image_url, offers),
            ),
          },
        ],
      };
    }
    const g = loaderData.gift;
    const offers = g.variants
      .filter((v) => v.price != null)
      .map((v) => ({ name: `${v.size} - ${v.finish}`, price: v.price!, sku: v.id }));
    const img = g.image || giftSample(g.category, g.id);
    return {
      links: [{ rel: "canonical", href: absUrl(`/products/${params.slug}`) }],
      meta: [
        { title: `${g.name} | Rajmoti Studio` },
        { name: "description", content: g.description },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(
            buildDynamicPdpJsonLd(params.slug, g.name, g.description, img, offers),
          ),
        },
      ],
    };
  },
  component: DynamicProductPage,
});

function DynamicProductPage() {
  const data = Route.useLoaderData();
  const { deity } = Route.useSearch();
  const [quote, setQuote] = useQuote();
  const [cartOpen, setCartOpen] = useState(false);

  function addToCartAndCheckout(line: QuoteLine) {
    setQuote([...quote, line]);
    setCartOpen(true);
  }

  return (
    <div className="editorial gift-store">
      <SiteNav />
      <main className="ed-wrap ed-section space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/products" className="ed-text-button">
            <ArrowLeft size={15} /> Back to All Products
          </Link>
          <button className="ed-button outline" onClick={() => setCartOpen(true)}>
            Your Cart <span className="count-pill">{quote.length}</span>
          </button>
        </div>

        {data.kind === "devotional" ? (
          <DevotionalPdp
            product={data.devotional}
            initialDeityId={deity}
            onBuyNow={addToCartAndCheckout}
          />
        ) : (
          <GiftPdp product={data.gift} onBuyNow={addToCartAndCheckout} />
        )}
      </main>
      <GiftCart open={cartOpen} onOpenChange={setCartOpen} />
      <SiteFooter />
    </div>
  );
}

function DevotionalPdp({
  product,
  initialDeityId,
  onBuyNow,
}: {
  product: DevotionalProduct;
  initialDeityId?: string;
  onBuyNow: (line: QuoteLine) => void;
}) {
  const { data } = useQuery({
    queryKey: ["devotional-catalogue"],
    queryFn: async () => {
      const res = await fetch("/api/devotional-catalogue");
      if (!res.ok) throw new Error("Failed");
      return (await res.json()) as {
        deities: DevotionalDeity[];
        pricing: DevotionalPricingRow[];
      };
    },
    initialData: { deities: DEVOTIONAL_DEITIES, pricing: DEVOTIONAL_PRICING_MATRIX },
    staleTime: 60_000,
  });

  const [sizeCode, setSizeCode] = useState(product.is_temple_edition ? "18x24" : "8x12");
  const finishesForSize = useMemo(
    () => data.pricing.filter((r) => r.size_code === sizeCode),
    [data.pricing, sizeCode],
  );
  const [finishCode, setFinishCode] = useState(product.is_temple_edition ? "temple" : "simple");

  useEffect(() => {
    if (!finishesForSize.some((f) => f.finish_code === finishCode) && finishesForSize[0]) {
      setFinishCode(finishesForSize[0].finish_code);
    }
  }, [finishesForSize, finishCode]);

  const activeVariant =
    finishesForSize.find((f) => f.finish_code === finishCode) ||
    finishesForSize[0] ||
    data.pricing[0];

  const [deityQuery, setDeityQuery] = useState("");
  const [deityId, setDeityId] = useState(() => {
    if (initialDeityId && data.deities.some((d) => d.id === initialDeityId)) {
      return initialDeityId;
    }
    return product.default_deity_id || (product.is_memorial ? "custom-upload" : "dwarkadhish");
  });

  useEffect(() => {
    if (initialDeityId && data.deities.some((d) => d.id === initialDeityId)) {
      setDeityId(initialDeityId);
    }
  }, [initialDeityId, data.deities]);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [customText, setCustomText] = useState("");
  const [tithiDate, setTithiDate] = useState("");
  const [showWallScale, setShowWallScale] = useState(false);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const selectedDeity = data.deities.find((d) => d.id === deityId);
  const filteredDeities = useMemo(() => {
    const q = deityQuery.trim().toLowerCase();
    if (!q) return data.deities;
    return data.deities.filter(
      (d) => d.name.toLowerCase().includes(q) || d.subtitle.toLowerCase().includes(q),
    );
  }, [data.deities, deityQuery]);

  // Dynamic gallery image based on selected finish & deity
  const galleryImage =
    activeVariant.finish_code === "temple"
      ? product.image_url
      : selectedDeity?.image_url && !product.is_memorial
        ? selectedDeity.image_url
        : product.image_url;

  const dynamicDescription =
    activeVariant.finish_code === "temple"
      ? "Grand 18×24 Carved Mandir Edition with ornate gold cornices, dual warm-white overhead canopy spotlights, and twin hanging brass ghanti bells. Packed in a reinforced Pan-India bubble box."
      : activeVariant.finish_code === "acrylic"
        ? `Unbreakable Glassless Acrylic ${activeVariant.size_label} finish — shatterproof, moisture-resistant, and crystal-clear archival lamination with wall-mount hardware.`
        : `Classic ${activeVariant.size_label} Simple Frame — archival studio photo print with protective scratch-resistant lamination and sturdy wall-mount backing.`;

  const subjectLabel =
    deityId === "custom-upload" || product.is_memorial
      ? photoFile
        ? `Uploaded Photo (${photoFile.name})`
        : "Custom Photo (Free Old Photo Restoration Included)"
      : selectedDeity?.name || product.title;

  const waHref = whatsappLink(
    [
      `Hello Rajmoti Studio, I want to order:`,
      `*${product.title}*`,
      `• Deity / Photo: ${subjectLabel}`,
      `• Size: ${activeVariant.size_label}`,
      `• Frame Finish: ${activeVariant.finish_label}`,
      `• Price: ₹${activeVariant.price_inr.toLocaleString("en-IN")}`,
      customText.trim() ? `• Custom Text / Nameplate: ${customText.trim()}` : null,
      tithiDate.trim() ? `• Tithi / Swargiya Date: ${tithiDate.trim()}` : null,
      photoFile
        ? `• Photo Upload Status: Uploaded — ${photoFile.name} (sending on WhatsApp)`
        : `• Photo Upload Status: Pending (will send photo on WhatsApp)`,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  function buyNow() {
    const designId = crypto.randomUUID();
    if (photoFile) attachCartPhotos(designId, [photoFile]);
    onBuyNow({
      productId: "DEVOTIONAL-FRAMES",
      variantId: activeVariant.id,
      quantity: 1,
      personalisation: "Deity portrait or uploaded memorial photo",
      packaging: "Safe Bubble-Box Shipping",
      orderType: "Finished",
      quoteOnly: false,
      design: {
        id: designId,
        kind: "frame",
        settings: {
          subject: subjectLabel,
          deityId,
          size: activeVariant.size_label,
          finish: activeVariant.finish_label,
          customText: customText.trim(),
          tithiDate: tithiDate.trim(),
        },
        photoSlots: photoFile
          ? [{ source: "upload", index: 0 }]
          : [{ source: "sample", path: galleryImage }],
        photoCount: photoFile ? 1 : 0,
      },
    });
  }

  const sizeCodes = [...new Set(data.pricing.map((r) => r.size_code))];

  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-[#f5efe4] p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="rounded-full bg-[#203e2c] px-3 py-1 text-xs font-semibold text-white">
              {activeVariant.finish_code === "temple"
                ? "₹5,799 — Complete Mandir Edition"
                : `${activeVariant.size_label} · ₹${activeVariant.price_inr.toLocaleString("en-IN")}`}
            </span>
            <button
              type="button"
              onClick={() => setShowWallScale((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/25 bg-white px-3 py-1 text-xs font-semibold text-[#203e2c]"
            >
              <Ruler size={13} aria-hidden />{" "}
              {showWallScale ? "Show Frame Photo" : "Wall Scale Preview"}
            </button>
          </div>

          {!showWallScale ? (
            <img
              src={galleryImage}
              alt={`${product.title} — ${activeVariant.size_label} ${activeVariant.finish_label}`}
              className="mx-auto aspect-[3/4] w-full max-w-md rounded-xl object-contain"
            />
          ) : (
            <div className="space-y-4 rounded-xl bg-white p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Wall Size Comparison (Mandir / Living Room Reference)
              </p>
              <div className="flex items-end justify-center gap-4 pt-4">
                {[
                  { code: "8x12", h: "h-20 w-14", label: "8×12\n₹399" },
                  { code: "12x18", h: "h-32 w-22", label: "12×18\n₹650+" },
                  { code: "16x24", h: "h-40 w-28", label: "16×24\n₹1,499+" },
                  { code: "18x24", h: "h-48 w-36", label: "18×24 Temple\n₹5,799" },
                ].map((box) => (
                  <div key={box.code} className="flex flex-col items-center gap-1.5">
                    <div
                      className={`${box.h} flex items-center justify-center rounded border-4 ${
                        sizeCode === box.code
                          ? "border-[#203e2c] bg-[#f5efe4] font-bold text-[#203e2c]"
                          : "border-stone-300 bg-stone-50 text-stone-500"
                      } p-1 text-[10px] whitespace-pre-line`}
                    >
                      {box.label}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mx-auto h-6 w-72 rounded-t-lg bg-stone-200 text-[10px] leading-6 text-stone-600">
                Standard Mandir / Sofa Reference Width
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-stone-200 bg-[#faf7f1] p-4 text-xs">
          <p className="font-semibold text-[#203e2c]">Variant Specification</p>
          <p className="mt-1 text-stone-700">{dynamicDescription}</p>
        </div>
      </div>

      <div className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div>
          <p className="ed-kicker">Rajmoti Studio · SKU {activeVariant.sku}</p>
          <h1 className="font-display text-3xl text-[#203e2c]">{product.title}</h1>
          <p className="mt-2 text-3xl font-bold text-[#203e2c] transition-all">
            ₹{activeVariant.price_inr.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {activeVariant.size_label} · {activeVariant.finish_label}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-700">
            1. Select Size
          </p>
          <div className="flex flex-wrap gap-2">
            {sizeCodes.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setSizeCode(code)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  sizeCode === code
                    ? "border-[#203e2c] bg-[#203e2c] text-white"
                    : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
                }`}
              >
                {code.replace("x", " × ")} in
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-700">
            2. Select Frame Finish
          </p>
          <div className="space-y-2">
            {finishesForSize.map((fin) => (
              <button
                key={fin.id}
                type="button"
                onClick={() => setFinishCode(fin.finish_code)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                  finishCode === fin.finish_code
                    ? "border-[#203e2c] bg-[#203e2c] text-white"
                    : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
                }`}
              >
                <span className="font-medium">{fin.finish_label}</span>
                <span className="shrink-0 font-bold">₹{fin.price_inr.toLocaleString("en-IN")}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs">
          <p className="font-semibold text-[#203e2c]">
            3. Customize Deity / Upload Photo &amp; Text
          </p>
          {!product.is_memorial && (
            <>
              <label className="flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
                <Search size={13} className="text-stone-500" aria-hidden />
                <input
                  type="text"
                  value={deityQuery}
                  onChange={(e) => setDeityQuery(e.target.value)}
                  placeholder="Search deity (Dwarkadhish, Shrinathji, Jalaram, Khodiyar...)"
                  className="w-full bg-transparent outline-none"
                />
              </label>
              <select
                value={deityId}
                onChange={(e) => setDeityId(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
              >
                {filteredDeities.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.region_group === "saurashtra" ? "Saurashtra" : "All-India"})
                  </option>
                ))}
                <option value="custom-upload">Upload Custom Photo</option>
              </select>
            </>
          )}

          <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-950">
            Free Old Photo Restoration &amp; Background Retouching Included for Memorial Photos
          </p>

          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700">
              <ImagePlus size={14} aria-hidden />
              <span>{photoFile ? "Change photo" : "Upload photo"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                style={{ width: 1, height: 1 }}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setPhotoFile(f);
                  if (f) setDeityId("custom-upload");
                }}
              />
            </label>
            {photoFile && (
              <button
                type="button"
                onClick={() => setPhotoFile(null)}
                className="inline-flex items-center gap-1 text-stone-500"
              >
                <X size={13} /> Remove
              </button>
            )}
          </div>
          {photoFile && photoPreviewUrl && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2">
              <img
                src={photoPreviewUrl}
                alt="Uploaded preview"
                className="size-10 rounded object-cover"
              />
              <span className="flex items-center gap-1 truncate text-emerald-900">
                <CheckCircle2 size={12} /> {photoFile.name}
              </span>
            </div>
          )}

          <input
            type="text"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="Custom Name / Mantra in Gujarati, Hindi, or English"
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
          />
          {product.is_memorial && (
            <input
              type="text"
              value={tithiDate}
              onChange={(e) => setTithiDate(e.target.value)}
              placeholder="Swargiya Date & Tithi (e.g. સ્વ.તા. ૬-૧૧-૨૦૨૩ આસો વદ-૯)"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2"
            />
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={buyNow} className="ed-button w-full justify-center">
            <ShoppingBag size={16} aria-hidden /> Buy Now · ₹
            {activeVariant.price_inr.toLocaleString("en-IN")}
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            className="ed-button outline w-full justify-center"
          >
            <MessageCircle size={16} aria-hidden /> Order &amp; Send Photo on WhatsApp
          </a>
        </div>

        <p className="flex flex-wrap items-center gap-3 border-t border-stone-200 pt-3 text-[11px] text-stone-600">
          <span className="inline-flex items-center gap-1">
            <Award size={13} /> Since 1982
          </span>
          <span className="inline-flex items-center gap-1">
            <Sparkles size={13} /> Unbreakable Acrylic Options
          </span>
          <span className="inline-flex items-center gap-1">
            <Truck size={13} /> Safe Bubble-Box Pan-India Shipping
          </span>
        </p>
      </div>
    </div>
  );
}

function GiftPdp({
  product,
  onBuyNow,
}: {
  product: (typeof seedProducts)[number];
  onBuyNow: (line: QuoteLine) => void;
}) {
  const [variantId, setVariantId] = useState(product.variants[0]?.id || "");
  const [customText, setCustomText] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const variant = product.variants.find((v) => v.id === variantId) || product.variants[0];
  const price = variant ? giftPrice(product, variant) : null;
  const img = product.image || giftSample(product.category, product.id);

  const waHref = whatsappLink(
    [
      "Hello Rajmoti Studio, I want to order:",
      `*${product.name}*`,
      `• Product: ${product.name} (${product.type})`,
      `• Size: ${variant?.size || "To confirm"}`,
      `• Finish: ${variant?.finish || "To confirm"}`,
      `• Photo Upload Status: ${photoFile ? `Uploaded — ${photoFile.name} (sending on WhatsApp)` : "Pending (will send photo on WhatsApp)"}`,
      `• Custom Text: ${customText.trim() || "None"}`,
      `• Price: ${price != null ? `₹${price.toLocaleString("en-IN")}` : "Custom Quote"}`,
    ].join("\n"),
  );

  function buyNow() {
    if (!variant) return;
    const designId = crypto.randomUUID();
    if (photoFile) attachCartPhotos(designId, [photoFile]);
    onBuyNow({
      productId: product.id,
      variantId: variant.id,
      quantity: 1,
      personalisation: product.personalisation[0] || "Standard gift design",
      packaging: product.packaging[0] || "Safe Bubble-Box Shipping",
      orderType: product.orderTypes[0] || "Finished",
      quoteOnly: price == null,
      design: {
        id: designId,
        kind: "personalised",
        settings: { customText: customText.trim(), product: product.name },
        photoSlots: photoFile ? [{ source: "upload", index: 0 }] : [],
        photoCount: photoFile ? 1 : 0,
      },
    });
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <div className="rounded-2xl border border-stone-200 bg-[#f2ece1] p-6">
        <img
          src={img}
          alt={product.name}
          className="mx-auto aspect-[4/3] w-full max-w-md rounded-xl object-contain"
        />
      </div>
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6">
        <p className="ed-kicker">{product.type}</p>
        <h1 className="font-display text-3xl text-[#1c1917]">{product.name}</h1>
        <p className="text-2xl font-bold text-[#1c1917]">
          {price != null ? `₹${price.toLocaleString("en-IN")}` : "Custom Quote on WhatsApp"}
        </p>
        <p className="text-sm text-stone-600">{product.description}</p>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-stone-700">Select Size / Variant</p>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVariantId(v.id)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                  variant?.id === v.id
                    ? "border-[#1c1917] bg-[#1c1917] text-white"
                    : "border-stone-300 bg-white text-stone-800"
                }`}
              >
                {v.size} · {v.finish}
              </button>
            ))}
          </div>
        </div>
        <input
          type="text"
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="Custom Name / Message (Gujarati, Hindi, or English)"
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
        />
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700">
            <ImagePlus size={14} aria-hidden />
            <span>{photoFile ? "Change photo" : "Upload photo"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              style={{ width: 1, height: 1 }}
              onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
            />
          </label>
          {photoFile && (
            <button
              type="button"
              onClick={() => setPhotoFile(null)}
              className="inline-flex items-center gap-1 text-xs text-stone-500"
            >
              <X size={13} /> Remove
            </button>
          )}
          <span className="text-[11px] text-stone-500">
            {photoFile ? photoFile.name : "Upload status: Pending"}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={buyNow} className="ed-button w-full justify-center">
            <ShoppingBag size={16} />{" "}
            {price != null ? `Buy Now · ₹${price.toLocaleString("en-IN")}` : "Add to Quote Cart"}
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            className="ed-button outline w-full justify-center"
          >
            <MessageCircle size={16} /> Order &amp; Send Photo on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
