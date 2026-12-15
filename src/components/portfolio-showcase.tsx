import { useMemo, useState } from "react";
import { MessageCircle, Shield, SlidersHorizontal, X } from "lucide-react";
import publishedPhotos from "@/lib/published-portfolio.json";
import { whatsappLink } from "@/lib/site";

type FilterTab =
  | "all"
  | "weddings"
  | "maternity-baby"
  | "family"
  | "modelling"
  | "restoration";

const TABS: { id: FilterTab; label: string }[] = [
  { id: "all", label: "All Stories" },
  { id: "weddings", label: "Weddings & Pre-Weddings" },
  { id: "maternity-baby", label: "Maternity & Newborn Baby" },
  { id: "family", label: "Family & Studio Portraits" },
  { id: "modelling", label: "Modelling & Commercial (Junagadh)" },
  { id: "restoration", label: "Vintage Photo Restoration" },
];

type GalleryShot = {
  id: string;
  src: string;
  thumb: string;
  alt: string;
  story: string;
  tab: Exclude<FilterTab, "all" | "restoration">;
};

function buildGalleryShots(): GalleryShot[] {
  const counts = new Map<string, number>();
  const shots: GalleryShot[] = [];
  for (const item of publishedPhotos) {
    const slug = item.category;
    const tab: GalleryShot["tab"] =
      slug.includes("wedding")
        ? "weddings"
        : slug.includes("baby") || slug.includes("maternity")
          ? "maternity-baby"
          : slug.includes("model") || slug.includes("commercial")
            ? "modelling"
            : "family";
    const seen = counts.get(tab) ?? 0;
    if (seen >= 8) continue;
    counts.set(tab, seen + 1);
    const large = item.variants?.large?.url;
    const thumb = item.variants?.medium?.url || item.variants?.thumbnail?.url || large;
    if (!large) continue;
    shots.push({
      id: item.id,
      src: large,
      thumb,
      alt: item.alt || item.title || `${slug} studio photograph`,
      story: item.title || `${slug.charAt(0).toUpperCase() + slug.slice(1)} Studio Story`,
      tab,
    });
  }
  return shots;
}

export function PortfolioShowcase() {
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [lightbox, setLightbox] = useState<GalleryShot | null>(null);
  const [sliderPos, setSliderPos] = useState(52);

  const allShots = useMemo(() => buildGalleryShots(), []);
  const visibleShots = useMemo(() => {
    if (activeTab === "all") return allShots.slice(0, 18);
    if (activeTab === "restoration") return [];
    const matched = allShots.filter((s) => s.tab === activeTab);
    return matched.length ? matched : allShots.slice(0, 8);
  }, [activeTab, allShots]);

  const restorationSrc =
    "/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg";

  return (
    <section className="container-page pb-12" aria-label="Portfolio filter showcase">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-onyx/10 pb-4">
        <div role="tablist" aria-label="Portfolio categories" className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-[#203e2c] text-white"
                  : "border border-onyx/15 bg-white text-onyx hover:bg-stone-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Shield size={13} aria-hidden /> Protected Studio Previews · Jetpur &amp; Junagadh
        </p>
      </div>

      {activeTab === "restoration" ? (
        <div className="grid items-center gap-8 rounded-2xl border border-onyx/10 bg-white p-6 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="eyebrow text-[#203e2c]">Before &amp; After Interactive Slider</p>
            <h2 className="font-display text-3xl text-onyx">
              Vintage &amp; Memorial Photo Restoration
            </h2>
            <p className="text-sm text-muted-foreground">
              Slide to compare faded/damaged family prints with Rajmoti Studio&apos;s archival
              color correction, scratch removal, and background retouching. Free restoration is
              included with every Memorial Tribute Frame.
            </p>
            <label className="block space-y-1 pt-2 text-xs font-medium">
              <span>Compare Before / After ({sliderPos}%)</span>
              <input
                type="range"
                min={5}
                max={95}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                className="w-full accent-[#203e2c]"
              />
            </label>
            <div className="pt-2">
              <a
                href={whatsappLink(
                  "Hello Rajmoti Studio, I want to restore an old family photograph and discuss framing.",
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#203e2c] px-5 py-2.5 text-xs font-semibold text-white"
              >
                <MessageCircle size={15} aria-hidden /> Send Photo for Free Restoration Quote
              </a>
            </div>
          </div>

          <div
            className="relative mx-auto aspect-[3/4] w-full max-w-sm select-none overflow-hidden rounded-xl bg-stone-100"
            onContextMenu={(e) => e.preventDefault()}
          >
            <img
              src={restorationSrc}
              alt="Restored studio portrait in temple frame"
              draggable={false}
              className="size-full object-contain"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            >
              <img
                src={restorationSrc}
                alt="Vintage faded original before studio restoration"
                draggable={false}
                className="size-full object-contain grayscale sepia-[.55] contrast-75 brightness-90 blur-[0.6px]"
              />
              <span className="absolute left-3 top-3 rounded bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                BEFORE (FADED)
              </span>
            </div>
            <span className="absolute right-3 top-3 rounded bg-[#203e2c] px-2 py-0.5 text-[10px] font-semibold text-white">
              AFTER (RESTORED)
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {visibleShots.map((shot) => (
              <article
                key={shot.id}
                className="group overflow-hidden rounded-xl border border-onyx/10 bg-white"
              >
                <button
                  type="button"
                  onClick={() => setLightbox(shot)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="block w-full select-none overflow-hidden bg-stone-100 text-left"
                >
                  <img
                    src={shot.thumb}
                    alt={shot.alt}
                    loading="lazy"
                    draggable={false}
                    className="aspect-[4/5] w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  />
                </button>
                <div className="flex items-center justify-between gap-2 p-3">
                  <p className="truncate text-xs font-medium text-onyx">{shot.story}</p>
                  <a
                    href={whatsappLink(
                      `Hello Rajmoti Studio, I loved "${shot.story}" in your portfolio and would like to book a similar shoot.`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 text-[11px] font-semibold text-[#203e2c] underline"
                  >
                    Book Similar
                  </a>
                </div>
              </article>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-onyx/10 bg-[#faf7f1] p-4">
            <p className="flex items-center gap-2 text-xs text-stone-700">
              <SlidersHorizontal size={14} aria-hidden /> Planning a wedding, maternity, newborn, or
              Junagadh commercial shoot?
            </p>
            <a
              href={whatsappLink(
                `Hello Rajmoti Studio, I'd like to book a ${TABS.find((t) => t.id === activeTab)?.label || "photography"} session.`,
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203e2c] px-4 py-2 text-xs font-semibold text-white"
            >
              <MessageCircle size={14} aria-hidden /> Book a Similar Shoot on WhatsApp
            </a>
          </div>
        </div>
      )}

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.story}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl select-none overflow-hidden rounded-2xl bg-white p-3"
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Close lightbox"
              className="absolute right-4 top-4 rounded-full bg-black/70 p-1.5 text-white"
            >
              <X size={18} />
            </button>
            <img
              src={lightbox.src}
              alt={lightbox.alt}
              draggable={false}
              className="max-h-[75vh] w-full rounded-lg object-contain"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-sm font-semibold text-onyx">{lightbox.story}</p>
              <a
                href={whatsappLink(
                  `Hello Rajmoti Studio, I loved "${lightbox.story}" and want to book a similar shoot.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203e2c] px-4 py-2 text-xs font-semibold text-white"
              >
                <MessageCircle size={14} aria-hidden /> Book a Similar Shoot on WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
