import { useMemo, useState } from "react";
import { MessageCircle, Shield, SlidersHorizontal, X } from "lucide-react";
import publishedPhotos from "@/lib/published-portfolio.json";
import { whatsappLink } from "@/lib/site";

type FilterTab = "weddings" | "maternity-baby" | "family" | "modelling" | "restoration";

const TABS: { id: FilterTab; label: string }[] = [
  { id: "weddings", label: "Weddings & Pre-Weddings" },
  { id: "maternity-baby", label: "Maternity & Newborn Baby" },
  { id: "family", label: "Family, Anniversary & Birthday" },
  { id: "modelling", label: "Modelling & Commercial Shoots" },
  { id: "restoration", label: "Vintage Photo Restoration" },
];

type GalleryShot = {
  id: string;
  src: string;
  thumb: string;
  alt: string;
  story: string;
  tab: Exclude<FilterTab, "restoration">;
};

function buildGalleryShots(): GalleryShot[] {
  const counts = new Map<string, number>();
  const shots: GalleryShot[] = [];
  for (const item of publishedPhotos) {
    const slug = item.category;
    const tab: GalleryShot["tab"] = slug.includes("wedding")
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
  const [activeTab, setActiveTab] = useState<FilterTab>("weddings");
  const [lightbox, setLightbox] = useState<GalleryShot | null>(null);
  const [sliderPos, setSliderPos] = useState(52);

  const allShots = useMemo(() => buildGalleryShots(), []);
  const visibleShots = useMemo(
    () => allShots.filter((shot) => shot.tab === activeTab),
    [activeTab, allShots],
  );

  const restorationSrc = "/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg";

  const updateSlider = (clientX: number, element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    const next = Math.min(95, Math.max(5, ((clientX - rect.left) / rect.width) * 100));
    setSliderPos(Math.round(next));
  };

  return (
    <section className="container-page pb-12" aria-label="Portfolio filter showcase">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#1c1917]/10 pb-4">
        <div role="tablist" aria-label="Portfolio categories" className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-[#1c1917] text-[#faf7f2]"
                  : "border border-[#1c1917]/15 bg-white text-[#1c1917] hover:bg-[#f2ece1]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Shield size={13} aria-hidden /> Protected Studio Previews · Jetpur, Gujarat
        </p>
      </div>

      {activeTab === "restoration" ? (
        <div className="grid items-center gap-8 rounded-2xl border border-[#b8860b]/20 bg-white p-6 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="eyebrow text-[#b8860b]">Before &amp; After Interactive Slider</p>
            <h2 className="font-display text-3xl text-[#1c1917]">
              Vintage &amp; Memorial Photo Restoration
            </h2>
            <p className="text-sm text-muted-foreground">
              Drag across the sample portrait to compare a faded original with Rajmoti Studio&apos;s
              archival colour correction, scratch removal, and background retouching. Free
              restoration is included with every Memorial Tribute Frame.
            </p>
            <label className="block space-y-1 pt-2 text-xs font-medium">
              <span>Compare Before / After ({sliderPos}%)</span>
              <input
                type="range"
                min={5}
                max={95}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Restoration before and after comparison"
                className="w-full accent-[#b8860b]"
              />
            </label>
            <p className="text-[11px] text-muted-foreground">
              Sample pair for illustration · same memorial portrait before and after restoration
            </p>
            <div className="pt-2">
              <a
                href={whatsappLink(
                  "Hello Rajmoti Studio, I want to restore an old family photograph and discuss framing.",
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#15803d] px-5 py-2.5 text-xs font-semibold text-white"
              >
                <MessageCircle size={15} aria-hidden /> Send Photo for Free Restoration Quote
              </a>
            </div>
          </div>

          <div
            role="slider"
            tabIndex={0}
            aria-label="Before and after restoration image"
            aria-valuemin={5}
            aria-valuemax={95}
            aria-valuenow={sliderPos}
            className="relative mx-auto aspect-[3/4] w-full max-w-sm cursor-ew-resize touch-none select-none overflow-hidden rounded-xl bg-stone-100"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              updateSlider(e.clientX, e.currentTarget);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                updateSlider(e.clientX, e.currentTarget);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setSliderPos((p) => Math.max(5, p - 4));
              if (e.key === "ArrowRight") setSliderPos((p) => Math.min(95, p + 4));
            }}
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
            <span className="absolute right-3 top-3 rounded bg-[#15803d] px-2 py-0.5 text-[10px] font-semibold text-white">
              AFTER (RESTORED)
            </span>
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90"
              style={{ left: `${sliderPos}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleShots.length > 0 ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {visibleShots.map((shot) => (
                <article
                  key={shot.id}
                  className="group overflow-hidden rounded-xl border border-[#b8860b]/15 bg-white"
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
                    <p className="truncate text-xs font-medium text-[#1c1917]">{shot.story}</p>
                    <a
                      href={whatsappLink(
                        `Hello Rajmoti Studio, I loved "${shot.story}" in your portfolio and would like to book a similar shoot.`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 text-[11px] font-semibold text-[#15803d] underline"
                    >
                      Book Similar
                    </a>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#b8860b]/20 bg-white p-8 text-center">
              <h3 className="font-display text-2xl text-[#1c1917]">Fresh work coming soon</h3>
              <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
                We have not published photos for this vertical yet. Message the studio and we will
                share recent work for this session type — no unrelated photos substituted.
              </p>
              <a
                href={whatsappLink(
                  `Hello Rajmoti Studio, could you share recent portfolio work for ${TABS.find((t) => t.id === activeTab)?.label}?`,
                )}
                target="_blank"
                rel="noreferrer"
                className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-4 py-2 text-xs font-semibold text-white"
              >
                <MessageCircle size={14} aria-hidden /> Request Recent Work on WhatsApp
              </a>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b8860b]/20 bg-[#faf7f2] p-4">
            <p className="flex items-center gap-2 text-xs text-stone-700">
              <SlidersHorizontal size={14} aria-hidden /> Planning a wedding, maternity, newborn, or
              Jetpur commercial shoot?
            </p>
            <a
              href={whatsappLink(
                `Hello Rajmoti Studio, I'd like to book a ${TABS.find((t) => t.id === activeTab)?.label || "photography"} session.`,
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-4 py-2 text-xs font-semibold text-white"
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
              <p className="text-sm font-semibold text-[#1c1917]">{lightbox.story}</p>
              <a
                href={whatsappLink(
                  `Hello Rajmoti Studio, I loved "${lightbox.story}" and want to book a similar shoot.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-4 py-2 text-xs font-semibold text-white"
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
