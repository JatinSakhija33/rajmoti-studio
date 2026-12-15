import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ImagePlus,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import { whatsappLink } from "@/lib/site";
import { TEMPLE_FRAMES, type TempleFrameProduct } from "./temple-frames-data";

const SIZE_OPTIONS = [
  "18x24 Inch (Temple Edition)",
  "16x20 Inch (Medium Mandir)",
  "12x18 Inch (Compact)",
  "20x30 Inch (Grand Sanctum)",
  "Custom Size",
] as const;

type WizardStep = "size" | "name" | "script" | "tithi" | "photo" | "summary";

function formatInr(amount: number) {
  return "₹" + amount.toLocaleString("en-IN");
}

export function TempleFramesSection() {
  return (
    <section
      id="temple-frames"
      aria-labelledby="temple-frames-heading"
      className="ed-wrap ed-section"
    >
      <div className="mb-6 space-y-3">
        <p className="ed-kicker">Flagship Mandir &amp; Tribute Collection</p>
        <h2 id="temple-frames-heading" className="font-display text-3xl sm:text-4xl">
          Carved Mandir &amp; Memorial Temple Frames (18x24 Inch)
        </h2>
        <p className="ed-copy max-w-3xl">
          Architectural gold-embossed temple frames fitted with dual warm-white overhead canopy
          spotlights and twin hanging brass ghanti bells — custom-crafted in Jetpur for your home
          mandir or dignified Pitru tribute.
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
            <Award size={14} aria-hidden /> Handcrafted in Jetpur Since 1982
          </span>
          <span
            role="listitem"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/20 bg-[#faf7f1] px-3 py-1.5"
          >
            <Truck size={14} aria-hidden /> Safe Pan-India Delivery
          </span>
          <span
            role="listitem"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#203e2c]/20 bg-[#faf7f1] px-3 py-1.5"
          >
            <Sparkles size={14} aria-hidden /> Top Canopy Spotlights + Real Brass Ghanti
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {TEMPLE_FRAMES.map((item) => (
          <TempleFrameCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}

function TempleFrameCard({ item }: { item: TempleFrameProduct }) {
  const steps: WizardStep[] = item.isMemorial
    ? ["size", "name", "script", "tithi", "photo", "summary"]
    : ["size", "name", "script", "photo", "summary"];

  const [stepIndex, setStepIndex] = useState(0);
  const [size, setSize] = useState<string>(SIZE_OPTIONS[0]);
  const [customSize, setCustomSize] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [scriptText, setScriptText] = useState("");
  const [tithiDate, setTithiDate] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const currentStep = steps[stepIndex];
  const isTempleEdition = size === SIZE_OPTIONS[0];
  const priceLabel = isTempleEdition
    ? `${formatInr(item.priceInr)} (18x24 Temple Edition)`
    : "Custom quote on WhatsApp";
  const effectiveSize =
    size === "Custom Size" && customSize.trim() ? `Custom (${customSize.trim()})` : size;

  const waLines = [
    `Hello Rajmoti Studio, I want to order / customize:`,
    `*${item.title}*`,
    `• Size: ${effectiveSize}`,
    `• Price: ${isTempleEdition ? formatInr(item.priceInr) : "Please quote for " + effectiveSize}`,
    nameInput.trim()
      ? `• ${item.isMemorial ? "Departed Soul's Name (Swargiya)" : "Name / Family Name"}: ${nameInput.trim()}`
      : null,
    scriptText.trim() ? `• Gujarati / Hindi / English Text: ${scriptText.trim()}` : null,
    item.isMemorial && tithiDate.trim() ? `• Tithi / Swargiya Date: ${tithiDate.trim()}` : null,
    photoFile ? `• Portrait Photo: ${photoFile.name} (I will send it here)` : null,
    "Please share confirmation and delivery details.",
  ].filter(Boolean);

  const waHref = whatsappLink(waLines.join("\n"));

  const stepHeading: Record<WizardStep, string> = {
    size: "1. Choose Frame Size",
    name: item.isMemorial
      ? "2. Departed Soul's Name (Swargiya)"
      : "2. Name / Family Name (Optional)",
    script: "3. Gujarati / Hindi / English Nameplate or Mantra Text",
    tithi: "4. Tithi / Swargiya Date",
    photo: `${item.isMemorial ? "5" : "4"}. ${
      item.isMemorial
        ? "Upload Photo for Free Restoration & Print"
        : "Upload Reference / Portrait Photo (Optional)"
    }`,
    summary: "Ready to Order — Send All Details on WhatsApp",
  };

  return (
    <article
      className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
      aria-labelledby={`temple-title-${item.id}`}
    >
      <figure className="relative bg-[#f5efe4] p-4">
        <img
          src={item.image}
          alt={item.alt}
          width={900}
          height={1200}
          loading="lazy"
          className="mx-auto aspect-[3/4] w-full max-w-[320px] rounded-lg object-contain"
        />
        <figcaption className="mt-2 flex items-center justify-between text-[11px] font-medium text-stone-600">
          <span>{item.category}</span>
          <span className="rounded-full bg-[#203e2c] px-2.5 py-0.5 font-semibold text-white">
            {formatInr(item.priceInr)} · 18×24 in
          </span>
        </figcaption>
      </figure>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 id={`temple-title-${item.id}`} className="font-display text-xl leading-snug text-[#203e2c]">
              {item.title}
            </h3>
          </div>
          <p className="mt-1 text-base font-semibold text-[#203e2c]">
            {formatInr(item.priceInr)}{" "}
            <span className="text-xs font-normal text-stone-600">for 18×24 Inch Temple Edition</span>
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
          className="mt-auto space-y-3 rounded-xl border border-stone-200 bg-stone-50/80 p-4 text-xs"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold text-[#203e2c]">
              <ShieldCheck size={14} aria-hidden /> Customize Step-by-Step
            </p>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-stone-600 ring-1 ring-stone-200">
              Step {stepIndex + 1} of {steps.length}
            </span>
          </div>

          <p className="font-medium text-stone-800">{stepHeading[currentStep]}</p>

          {currentStep === "size" && (
            <div className="space-y-2">
              <select
                aria-label="Size Selection"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
              >
                {SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === SIZE_OPTIONS[0] ? `${opt} — ${formatInr(item.priceInr)}` : opt}
                  </option>
                ))}
              </select>
              {size === "Custom Size" && (
                <input
                  type="text"
                  aria-label="Custom Dimensions"
                  value={customSize}
                  onChange={(e) => setCustomSize(e.target.value)}
                  placeholder="Enter custom inches (e.g. 24x36 Inches)"
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
                />
              )}
              <p className="text-[11px] text-stone-600">{priceLabel}</p>
            </div>
          )}

          {currentStep === "name" && (
            <input
              type="text"
              aria-label={item.isMemorial ? "Departed Soul's Name" : "Name or Family Name"}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={item.namePlaceholder}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
            />
          )}

          {currentStep === "script" && (
            <input
              type="text"
              aria-label="Gujarati, Hindi, or English Text"
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              placeholder={item.textPlaceholder}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
            />
          )}

          {currentStep === "tithi" && (
            <input
              type="text"
              aria-label="Tithi or Swargiya Date"
              value={tithiDate}
              onChange={(e) => setTithiDate(e.target.value)}
              placeholder="e.g. સ્વ.તા. ૬-૧૧-૨૦૨૩ આસો વદ-૯ ને સોમવાર"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs"
            />
          )}

          {currentStep === "photo" && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 font-medium text-stone-700 hover:bg-stone-100">
                  <ImagePlus size={14} aria-hidden />
                  <span>{photoFile ? "Change photo" : "Choose photo"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                {photoFile && (
                  <button
                    type="button"
                    onClick={() => setPhotoFile(null)}
                    className="inline-flex items-center gap-1 text-stone-500 hover:text-stone-800"
                    aria-label="Remove uploaded photo"
                  >
                    <X size={13} /> Remove
                  </button>
                )}
              </div>
              {photoFile && photoPreviewUrl && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2">
                  <img
                    src={photoPreviewUrl}
                    alt={`Uploaded preview for ${item.title}`}
                    className="size-10 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate font-medium text-emerald-900">
                      <CheckCircle2 size={12} aria-hidden /> {photoFile.name}
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      Included in your WhatsApp order summary
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {currentStep === "summary" && (
            <div className="space-y-2">
              <dl className="space-y-1 rounded-lg border border-stone-200 bg-white p-2.5 text-[11px]">
                <div>
                  <dt className="inline font-semibold text-stone-800">Size: </dt>
                  <dd className="inline text-stone-700">{effectiveSize}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-stone-800">Price: </dt>
                  <dd className="inline text-stone-700">{priceLabel}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-stone-800">Name: </dt>
                  <dd className="inline text-stone-700">{nameInput.trim() || "—"}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold text-stone-800">Text: </dt>
                  <dd className="inline text-stone-700">{scriptText.trim() || "—"}</dd>
                </div>
                {item.isMemorial && (
                  <div>
                    <dt className="inline font-semibold text-stone-800">Tithi / Date: </dt>
                    <dd className="inline text-stone-700">{tithiDate.trim() || "—"}</dd>
                  </div>
                )}
                <div>
                  <dt className="inline font-semibold text-stone-800">Photo: </dt>
                  <dd className="inline text-stone-700">{photoFile?.name || "None attached"}</dd>
                </div>
              </dl>
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="ed-button w-full justify-center"
              >
                <MessageCircle size={16} aria-hidden /> Send All Details on WhatsApp
              </a>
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
                <RotateCcw size={13} aria-hidden /> Edit Answers
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
