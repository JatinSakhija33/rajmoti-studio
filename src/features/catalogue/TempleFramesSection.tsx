import { useEffect, useState } from "react";
import { Award, CheckCircle2, ImagePlus, MessageCircle, ShieldCheck, Sparkles, Truck, X } from "lucide-react";
import { whatsappLink } from "@/lib/site";
import { TEMPLE_FRAMES, type TempleFrameProduct } from "./temple-frames-data";

const SIZE_OPTIONS = [
  "18x24 Inch (Temple Edition)",
  "16x20 Inch (Medium Mandir)",
  "12x18 Inch (Compact)",
  "20x30 Inch (Grand Sanctum)",
  "Custom Size",
] as const;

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
  const [size, setSize] = useState<string>(SIZE_OPTIONS[0]);
  const [customSize, setCustomSize] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [scriptText, setScriptText] = useState("");
  const [tithiDate, setTithiDate] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [specsOpen, setSpecsOpen] = useState(false);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const effectiveSize = size === "Custom Size" && customSize.trim() ? `Custom (${customSize.trim()})` : size;

  const waLines = [
    `Hello Rajmoti Studio, I want to order / customize: *${item.title}*`,
    `• Size: ${effectiveSize}`,
    nameInput.trim() ? `• Name / Title: ${nameInput.trim()}` : null,
    scriptText.trim() ? `• Gujarati / Hindi / English Text: ${scriptText.trim()}` : null,
    tithiDate.trim() ? `• Tithi / Date: ${tithiDate.trim()}` : null,
    photoFile ? `• Portrait Photo Ready: ${photoFile.name} (I will share it here)` : null,
    "Please share pricing, timeline, and confirmation details.",
  ].filter(Boolean);

  const waHref = whatsappLink(waLines.join("\n"));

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
          <span>18×24 in Edition</span>
        </figcaption>
      </figure>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 id={`temple-title-${item.id}`} className="font-display text-xl leading-snug text-[#203e2c]">
            {item.title}
          </h3>
          <p className="mt-1.5 text-sm font-medium text-stone-800">{item.tagline}</p>
          <p className="mt-2 text-xs leading-relaxed text-stone-600">{item.description}</p>
        </div>

        <details
          open={specsOpen}
          onToggle={(e) => setSpecsOpen(e.currentTarget.open)}
          className="rounded-xl border border-stone-200 bg-[#faf7f1] p-3 text-xs"
        >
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

        <div className="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-[#203e2c]">
            <ShieldCheck size={14} aria-hidden /> Customize Your Frame
          </p>

          <label className="block space-y-1">
            <span className="font-medium text-stone-700">Size Selection</span>
            <select
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {SIZE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>

          {size === "Custom Size" && (
            <label className="block space-y-1">
              <span className="font-medium text-stone-700">Custom Dimensions (Inches)</span>
              <input
                type="text"
                value={customSize}
                onChange={(e) => setCustomSize(e.target.value)}
                placeholder="e.g. 24x36 Inches"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="font-medium text-stone-700">
              {item.isMemorial ? "Departed Soul's Name (Swargiya)" : "Name / Family Name"}
            </span>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={item.namePlaceholder}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-stone-700">Gujarati / Hindi / English Text</span>
            <input
              type="text"
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              placeholder={item.textPlaceholder}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </label>

          {item.isMemorial && (
            <label className="block space-y-1">
              <span className="font-medium text-stone-700">Tithi / Swargiya Date</span>
              <input
                type="text"
                value={tithiDate}
                onChange={(e) => setTithiDate(e.target.value)}
                placeholder="e.g. સ્વ.તા. ૬-૧૧-૨૦૨૩ આસો વદ-૯ ને સોમવાર"
                className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </label>
          )}

          <div className="space-y-1.5">
            <span className="block font-medium text-stone-700">
              {item.isMemorial
                ? "Upload Photo for Free Restoration & Print"
                : "Upload Reference / Portrait Photo (Optional)"}
            </span>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-medium text-stone-700 hover:bg-stone-100">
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
                    Ready to share in your WhatsApp order
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <a
          href={waHref}
          target="_blank"
          rel="noreferrer"
          className="ed-button mt-auto w-full justify-center"
        >
          <MessageCircle size={16} aria-hidden /> Order / Customize on WhatsApp
        </a>
      </div>
    </article>
  );
}
