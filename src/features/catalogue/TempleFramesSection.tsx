import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ImagePlus,
  MessageCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import { whatsappLink } from "@/lib/site";
import {
  DEVOTIONAL_CATEGORIES,
  DEVOTIONAL_DEITIES,
  DEVOTIONAL_PRICING_MATRIX,
  DEVOTIONAL_PRODUCTS,
  type DevotionalDeity,
  type DevotionalPricingRow,
  type DevotionalProduct,
} from "../../../shared/devotional-catalogue";
import type { QuoteLine } from "./store";
import { attachCartPhotos } from "./gift-design";

type CatalogueResponse = {
  source: "supabase" | "seed";
  categories: typeof DEVOTIONAL_CATEGORIES;
  deities: DevotionalDeity[];
  pricing: DevotionalPricingRow[];
  products: DevotionalProduct[];
};

type WizardStep = "subject" | "size" | "finish" | "text" | "summary";

function formatInr(amount: number) {
  return "₹" + amount.toLocaleString("en-IN");
}

export function TempleFramesSection({
  onBuyNow,
}: {
  onBuyNow?: (line: QuoteLine) => void;
}) {
  const { data } = useQuery({
    queryKey: ["devotional-catalogue"],
    queryFn: async () => {
      const res = await fetch("/api/devotional-catalogue");
      if (!res.ok) throw new Error("Failed to load devotional catalogue");
      return (await res.json()) as CatalogueResponse;
    },
    initialData: {
      source: "seed" as const,
      categories: DEVOTIONAL_CATEGORIES,
      deities: DEVOTIONAL_DEITIES,
      pricing: DEVOTIONAL_PRICING_MATRIX,
      products: DEVOTIONAL_PRODUCTS,
    },
    staleTime: 60_000,
  });

  return (
    <section
      id="temple-frames"
      aria-labelledby="temple-frames-heading"
      className="ed-wrap ed-section"
    >
      <div className="mb-6 space-y-3">
        <p className="ed-kicker">
          Custom God Photo Frame Jetpur · Glassless Acrylic Photo Frame Online
        </p>
        <h2 id="temple-frames-heading" className="font-display text-3xl sm:text-4xl">
          Devotional God, Memorial Swargiya &amp; 18×24 Carved Temple Frames
        </h2>
        <p className="ed-copy max-w-3xl">
          Order a custom Shrinathji &amp; Dwarkadhish Temple Frame with Ghanti, an unbreakable
          Glassless Acrylic Photo Frame, or a Memorial Swargiya Photo Frame with free studio-grade
          photo restoration.
        </p>
        <div
          role="list"
          aria-label="Studio trust highlights"
          className="flex flex-wrap items-center gap-2 pt-1 text-xs font-medium text-[#203e2c]"
        >
          <span
            role="listitem"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/20 bg-[#faf7f1] px-3 py-1.5"
          >
            <Award size={14} aria-hidden /> Handcrafted by Rajmoti Studio (Since 1982)
          </span>
          <span
            role="listitem"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/20 bg-[#faf7f1] px-3 py-1.5"
          >
            <Sparkles size={14} aria-hidden /> Unbreakable Glassless Acrylic Options
          </span>
          <span
            role="listitem"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/20 bg-[#faf7f1] px-3 py-1.5"
          >
            <Truck size={14} aria-hidden /> Safe Bubble-Box Shipping Across Gujarat &amp; India
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {data.products.map((item) => (
          <DevotionalProductCard
            key={item.id}
            item={item}
            deities={data.deities}
            pricing={data.pricing}
            onBuyNow={onBuyNow}
          />
        ))}
      </div>
    </section>
  );
}

function DevotionalProductCard({
  item,
  deities,
  pricing,
  onBuyNow,
}: {
  item: DevotionalProduct;
  deities: DevotionalDeity[];
  pricing: DevotionalPricingRow[];
  onBuyNow?: (line: QuoteLine) => void;
}) {
  const steps: WizardStep[] = ["subject", "size", "finish", "text", "summary"];
  const [stepIndex, setStepIndex] = useState(0);

  const [deityQuery, setDeityQuery] = useState("");
  const [selectedDeityId, setSelectedDeityId] = useState<string>(
    item.default_deity_id || (item.is_memorial ? "custom-upload" : deities[0]?.id || "dwarkadhish"),
  );
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  const availableSizes = useMemo(() => {
    const seen = new Map<string, { code: string; label: string; minPrice: number }>();
    for (const row of pricing) {
      if (item.is_temple_edition && row.finish_code !== "temple") continue;
      const prev = seen.get(row.size_code);
      if (!prev || row.price_inr < prev.minPrice) {
        seen.set(row.size_code, { code: row.size_code, label: row.size_label, minPrice: row.price_inr });
      }
    }
    return [...seen.values()];
  }, [pricing, item.is_temple_edition]);

  const [sizeCode, setSizeCode] = useState<string>(
    item.is_temple_edition ? "18x24" : availableSizes[0]?.code || "8x12",
  );

  const availableFinishes = useMemo(
    () =>
      pricing.filter(
        (row) =>
          row.size_code === sizeCode &&
          (!item.is_temple_edition || row.finish_code === "temple"),
      ),
    [pricing, sizeCode, item.is_temple_edition],
  );

  const [finishCode, setFinishCode] = useState<string>(
    item.is_temple_edition ? "temple" : availableFinishes[0]?.finish_code || "simple",
  );

  useEffect(() => {
    if (!availableFinishes.some((f) => f.finish_code === finishCode) && availableFinishes[0]) {
      setFinishCode(availableFinishes[0].finish_code);
    }
  }, [availableFinishes, finishCode]);

  const activeVariant =
    availableFinishes.find((f) => f.finish_code === finishCode) ||
    availableFinishes[0] ||
    pricing[0];

  const [customName, setCustomName] = useState("");
  const [scriptText, setScriptText] = useState("");
  const [tithiDate, setTithiDate] = useState("");

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const filteredDeities = useMemo(() => {
    const q = deityQuery.trim().toLowerCase();
    if (!q) return deities;
    return deities.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.subtitle.toLowerCase().includes(q) ||
        d.region_group.toLowerCase().includes(q),
    );
  }, [deities, deityQuery]);

  const selectedDeity = deities.find((d) => d.id === selectedDeityId);
  const subjectLabel =
    selectedDeityId === "custom-upload" || item.is_memorial
      ? photoFile
        ? `Custom Photo (${photoFile.name})`
        : "Custom Portrait Upload (Free Photo Restoration & Retouching)"
      : selectedDeity?.name || item.title;

  const livePrice = activeVariant?.price_inr ?? 5799;
  const currentStep = steps[stepIndex];

  const customTextSummary = [
    customName.trim() ? `Name: ${customName.trim()}` : null,
    scriptText.trim() ? `Text: ${scriptText.trim()}` : null,
    item.is_memorial && tithiDate.trim() ? `Tithi/Date: ${tithiDate.trim()}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const waMessage = [
    `Hello Rajmoti Studio, I would like to order:`,
    `*${item.title}*`,
    `• Deity / Photo: ${subjectLabel}`,
    `• Size: ${activeVariant?.size_label || sizeCode}`,
    `• Frame Finish: ${activeVariant?.finish_label || finishCode}`,
    `• Exact Price: ${formatInr(livePrice)}`,
    customName.trim() ? `• Name / Swargiya: ${customName.trim()}` : null,
    scriptText.trim() ? `• Gujarati / Hindi / English Text: ${scriptText.trim()}` : null,
    item.is_memorial && tithiDate.trim() ? `• Tithi / Date: ${tithiDate.trim()}` : null,
    photoFile ? `• Attached Photo: ${photoFile.name} (I will send it here)` : null,
    `Please confirm order & shipping details.`,
  ]
    .filter(Boolean)
    .join("\n");

  const waHref = whatsappLink(waMessage);

  function handleBuyNow() {
    if (!onBuyNow || !activeVariant) return;
    const designId = crypto.randomUUID();
    if (photoFile) attachCartPhotos(designId, [photoFile]);
    const previewPath = selectedDeity?.image_url || item.image_url;
    onBuyNow({
      productId: "DEVOTIONAL-FRAMES",
      variantId: activeVariant.id,
      quantity: 1,
      personalisation: `${subjectLabel}${customTextSummary ? " — " + customTextSummary : ""}`,
      packaging: "Safe Bubble-Box Shipping",
      orderType: "Finished",
      quoteOnly: false,
      design: {
        id: designId,
        kind: "frame",
        settings: {
          subject: subjectLabel,
          size: activeVariant.size_label,
          frameFinish: activeVariant.finish_label,
          customName: customName.trim(),
          scriptText: scriptText.trim(),
          tithiDate: tithiDate.trim(),
        },
        photoSlots: photoFile
          ? [{ source: "upload", index: 0 }]
          : [{ source: "sample", path: previewPath }],
        photoCount: photoFile ? 1 : 0,
      },
    });
  }

  return (
    <article
      className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
      aria-labelledby={`temple-title-${item.id}`}
    >
      <figure className="relative bg-[#f5efe4] p-4">
        <span className="inline-block rounded-full bg-[#203e2c] px-3 py-1 text-[11px] font-semibold text-white">
          {item.starting_badge}
        </span>
        <img
          src={selectedDeity?.image_url && !item.is_memorial && stepIndex > 0 ? selectedDeity.image_url : item.image_url}
          alt={item.alt_text}
          width={900}
          height={1200}
          loading="lazy"
          className="mx-auto mt-2 aspect-[3/4] w-full max-w-[300px] rounded-lg object-contain"
        />
        <figcaption className="mt-2 flex items-center justify-between text-[11px] font-medium text-stone-700">
          <span>{activeVariant?.size_label}</span>
          <span className="font-bold text-[#203e2c]">{formatInr(livePrice)}</span>
        </figcaption>
      </figure>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 id={`temple-title-${item.id}`} className="font-display text-xl leading-snug text-[#203e2c]">
            {item.title}
          </h3>
          <p className="mt-1 text-base font-bold text-[#203e2c]">
            {formatInr(livePrice)}{" "}
            <span className="text-xs font-normal text-stone-600">
              · {activeVariant?.size_label} · {activeVariant?.finish_label}
            </span>
          </p>
          <p className="mt-1.5 text-sm font-medium text-stone-800">{item.tagline}</p>
          <p className="mt-2 text-xs leading-relaxed text-stone-600">{item.description}</p>
        </div>

        <details className="rounded-xl border border-stone-200 bg-[#faf7f1] p-3 text-xs">
          <summary className="cursor-pointer font-semibold text-[#203e2c]">
            Key Specifications
          </summary>
          <dl className="mt-2 space-y-1.5">
            {item.specs.map((spec) => (
              <div key={spec.label}>
                <dt className="inline font-semibold text-stone-800">{spec.label}: </dt>
                <dd className="inline text-stone-700">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </details>

        <div
          className="mt-auto space-y-3 rounded-xl border border-stone-200 bg-stone-50/90 p-4 text-xs"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold text-[#203e2c]">
              <ShieldCheck size={14} aria-hidden /> Step-by-Step Configurator
            </p>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-stone-600 ring-1 ring-stone-200">
              Step {stepIndex + 1} of {steps.length}
            </span>
          </div>

          {currentStep === "subject" && (
            <div className="space-y-2.5">
              <p className="font-semibold text-stone-800">
                1. {item.is_memorial ? "Upload Memorial Portrait Photo" : "Select Deity Portrait or Upload Photo"}
              </p>
              {!item.is_memorial && (
                <>
                  <label className="flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5">
                    <Search size={13} className="text-stone-500" aria-hidden />
                    <input
                      type="text"
                      aria-label="Search Saurashtra and Indian deities"
                      value={deityQuery}
                      onChange={(e) => setDeityQuery(e.target.value)}
                      placeholder="Search Dwarkadhish, Jalaram, Shrinathji, Khodiyar..."
                      className="w-full bg-transparent text-xs outline-none"
                    />
                  </label>
                  <select
                    aria-label="Choose Deity"
                    value={selectedDeityId}
                    onChange={(e) => setSelectedDeityId(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
                  >
                    <optgroup label="Local & Saurashtra Favorites">
                      {filteredDeities
                        .filter((d) => d.region_group === "saurashtra")
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="All-India Devotional Favorites">
                      {filteredDeities
                        .filter((d) => d.region_group === "all_india")
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </optgroup>
                    <option value="custom-upload">Upload My Own Photo</option>
                  </select>
                </>
              )}

              <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
                Includes Free Photo Restoration &amp; Background Retouching for Memorial Photos.
              </p>

              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-100">
                  <ImagePlus size={14} aria-hidden />
                  <span>{photoFile ? "Change photo" : "Upload photo"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setPhotoFile(f);
                      if (f) setSelectedDeityId("custom-upload");
                    }}
                  />
                </label>
                {photoFile && (
                  <button
                    type="button"
                    onClick={() => setPhotoFile(null)}
                    className="inline-flex items-center gap-1 text-stone-500 hover:text-stone-800"
                  >
                    <X size={13} /> Remove
                  </button>
                )}
              </div>
              {photoFile && photoPreviewUrl && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2">
                  <img src={photoPreviewUrl} alt="Uploaded portrait preview" className="size-10 rounded object-cover" />
                  <p className="flex items-center gap-1 truncate text-[11px] font-medium text-emerald-900">
                    <CheckCircle2 size={12} aria-hidden /> {photoFile.name}
                  </p>
                </div>
              )}
            </div>
          )}

          {currentStep === "size" && (
            <div className="space-y-2">
              <p className="font-semibold text-stone-800">2. Select Frame Size</p>
              <div className="grid grid-cols-2 gap-2">
                {availableSizes.map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => setSizeCode(s.code)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition ${
                      sizeCode === s.code
                        ? "border-[#203e2c] bg-[#203e2c] text-white"
                        : "border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
                    }`}
                  >
                    <span className="block font-semibold">{s.label}</span>
                    <span className="text-[10px] opacity-85">From {formatInr(s.minPrice)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === "finish" && (
            <div className="space-y-2">
              <p className="font-semibold text-stone-800">3. Select Frame Type</p>
              <div className="space-y-1.5">
                {availableFinishes.map((fin) => (
                  <button
                    key={fin.id}
                    type="button"
                    onClick={() => setFinishCode(fin.finish_code)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition ${
                      finishCode === fin.finish_code
                        ? "border-[#203e2c] bg-[#203e2c] text-white"
                        : "border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
                    }`}
                  >
                    <span className="font-medium">{fin.finish_label}</span>
                    <span className="shrink-0 font-bold">{formatInr(fin.price_inr)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === "text" && (
            <div className="space-y-2">
              <p className="font-semibold text-stone-800">
                4. Custom Nameplate / Tithi Text (Gujarati, Hindi, or English)
              </p>
              <input
                type="text"
                aria-label="Name or Swargiya Name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={item.is_memorial ? "e.g. સ્વ. લક્ષ્મીચંદ ધુમણમલ સખીજા" : "e.g. Sakhija Family / Custom Name"}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                aria-label="Gujarati Hindi or English Mantra or Tribute Text"
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                placeholder="e.g. || જય જલારામ || / Custom Mantra or Tribute"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
              />
              {item.is_memorial && (
                <input
                  type="text"
                  aria-label="Tithi or Swargiya Date"
                  value={tithiDate}
                  onChange={(e) => setTithiDate(e.target.value)}
                  placeholder="e.g. સ્વ.તા. ૬-૧૧-૨૦૨૩ આસો વદ-૯ ને સોમવાર"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
                />
              )}
            </div>
          )}

          {currentStep === "summary" && (
            <div className="space-y-2.5">
              <p className="font-semibold text-stone-800">5. Confirm Your Configuration</p>
              <dl className="space-y-1 rounded-lg border border-stone-200 bg-white p-2.5 text-[11px]">
                <div><dt className="inline font-semibold">Deity / Photo: </dt><dd className="inline">{subjectLabel}</dd></div>
                <div><dt className="inline font-semibold">Size: </dt><dd className="inline">{activeVariant?.size_label}</dd></div>
                <div><dt className="inline font-semibold">Finish: </dt><dd className="inline">{activeVariant?.finish_label}</dd></div>
                <div><dt className="inline font-semibold">Price: </dt><dd className="inline font-bold text-[#203e2c]">{formatInr(livePrice)}</dd></div>
                {customTextSummary && (
                  <div><dt className="inline font-semibold">Custom Text: </dt><dd className="inline">{customTextSummary}</dd></div>
                )}
              </dl>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="ed-button w-full justify-center"
                >
                  <ShoppingBag size={15} aria-hidden /> Buy Now · {formatInr(livePrice)}
                </button>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="ed-button outline w-full justify-center"
                >
                  <MessageCircle size={15} aria-hidden /> Order via WhatsApp
                </a>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {stepIndex > 0 ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-100"
              >
                <ArrowLeft size={13} aria-hidden /> Back
              </button>
            ) : (
              <span />
            )}
            {stepIndex < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-lg bg-[#203e2c] px-3.5 py-1.5 font-medium text-white hover:bg-[#183022]"
              >
                Next <ArrowRight size={13} aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex(0)}
                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-100"
              >
                <RotateCcw size={13} aria-hidden /> Edit Selection
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
