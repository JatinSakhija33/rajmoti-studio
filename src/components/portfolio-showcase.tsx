import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, MessageCircle, Shield, X } from "lucide-react";
import { whatsappLink } from "@/lib/site";

export type FilterTab = "weddings" | "maternity-baby" | "family" | "modelling" | "restoration";

const TABS: { id: FilterTab; label: string }[] = [
  { id: "weddings", label: "Weddings & Pre-Weddings" },
  { id: "maternity-baby", label: "Maternity & Newborn Baby" },
  { id: "family", label: "Family, Anniversary & Birthday" },
  { id: "modelling", label: "Modelling & Commercial Shoots" },
  { id: "restoration", label: "Vintage Photo Restoration" },
];

type StoryPhoto = {
  id: string;
  src: string;
  alt: string;
};

type StoryCollection = {
  id: string;
  tab: Exclude<FilterTab, "restoration">;
  title: string;
  context: string;
  description: string;
  cover: string;
  photos: StoryPhoto[];
};

const BABY_NEWBORN_FILES = [
  "9fe70fc2384d5b306ce4-large-9fe70fc2384d.webp",
  "06482d13d24b28b6e488-large-06482d13d24b.webp",
  "08ce578853c40f8cfecc-large-08ce578853c4.webp",
  "0bbed65c62b7d61fde50-large-0bbed65c62b7.webp",
  "26a925513ed927923f32-large-26a925513ed9.webp",
  "3036a65290d69b725e88-large-3036a65290d6.webp",
  "33182883a0b1d327ab55-large-33182883a0b1.webp",
  "3fed25367273441e4b5f-large-3fed25367273.webp",
  "4130d14e96180077e900-large-4130d14e9618.webp",
  "413997a4c266bbe8aaaa-large-413997a4c266.webp",
  "4b0c6e6274b3495a411f-large-4b0c6e6274b3.webp",
  "6007f7a5d72b1b05f1c1-large-6007f7a5d72b.webp",
  "742e4b3e9daf29868e99-large-742e4b3e9daf.webp",
  "79264520afd5308592c2-large-79264520afd5.webp",
];

const BABY_MILESTONE_FILES = [
  "dac390d7fe8c318b8b42-large-dac390d7fe8c.webp",
  "f539e908d6b8d45de2e1-large-f539e908d6b8.webp",
  "83b7006f4d455bf0be9a-large-83b7006f4d45.webp",
  "8e70540bd66911ab1163-large-8e70540bd669.webp",
  "a3851296a6ff6746c139-large-a3851296a6ff.webp",
  "bacbbddfce72a683d224-large-bacbbddfce72.webp",
  "becc235224a925e38d92-large-becc235224a9.webp",
  "c63e2b3976fe71a61534-large-c63e2b3976fe.webp",
  "c96cbb0bf687ac4127d2-large-c96cbb0bf687.webp",
  "ca2ac0de0b699a5f1e34-large-ca2ac0de0b69.webp",
  "e19e7dec39cd6637dc27-large-e19e7dec39cd.webp",
  "e2eb97dea5b7d87e493f-large-e2eb97dea5b7.webp",
  "f1f43273184ce733de72-large-f1f43273184c.webp",
  "fd0bfa468f4ec63b3bb7-large-fd0bfa468f4e.webp",
  "fe074abe9cf9c4a7937f-large-fe074abe9cf9.webp",
];

const FAMILY_FILES = [
  "07867779b77190df8104-large-07867779b771.webp",
  "342288076602f2296ab3-large-342288076602.webp",
  "49629b88e397352b10dd-large-49629b88e397.webp",
  "a9c03d4682cf0ea51fcf-large-a9c03d4682cf.webp",
  "d8633e95cba6477d653d-large-d8633e95cba6.webp",
];

const STORIES: StoryCollection[] = [
  {
    id: "newborn-mornings",
    tab: "maternity-baby",
    title: "Quiet Newborn Mornings",
    context: "14 days old • Unhurried morning light at our Jetpur studio",
    description:
      "Warm, temperature-controlled studio sessions paced around feeding and sleep—never rushed.",
    cover: `/portfolio/baby/${BABY_NEWBORN_FILES[0]}`,
    photos: BABY_NEWBORN_FILES.map((file, i) => ({
      id: `nb-${i}`,
      src: `/portfolio/baby/${file}`,
      alt: `Newborn studio portrait ${i + 1} photographed at Rajmoti Studio Jetpur`,
    })),
  },
  {
    id: "first-year-milestones",
    tab: "maternity-baby",
    title: "First Year & Festive Milestones",
    context: "6 to 18 months • Playful studio sets at your baby's pace",
    description:
      "Janmashtami, naming ceremonies, and first-birthday portraits guided gently for natural smiles.",
    cover: `/portfolio/baby/${BABY_MILESTONE_FILES[0]}`,
    photos: BABY_MILESTONE_FILES.map((file, i) => ({
      id: `bm-${i}`,
      src: `/portfolio/baby/${file}`,
      alt: `Baby milestone studio portrait ${i + 1} at Rajmoti Studio Jetpur`,
    })),
  },
  {
    id: "three-generations",
    tab: "family",
    title: "Three Generations Together",
    context: "Jetpur studio & garden • Parents, grandparents & children",
    description:
      "Comfortable seating and calm direction so elders and little ones look relaxed together.",
    cover: `/portfolio/family/${FAMILY_FILES[2]}`,
    photos: FAMILY_FILES.map((file, i) => ({
      id: `fam-${i}`,
      src: `/portfolio/family/${file}`,
      alt: `Family portrait ${i + 1} photographed by Rajmoti Studio Jetpur`,
    })),
  },
];

function initialTab(): FilterTab {
  if (typeof window === "undefined") return "maternity-baby";
  const param = new URLSearchParams(window.location.search).get("category");
  if (param && TABS.some((t) => t.id === param)) return param as FilterTab;
  return "maternity-baby";
}

export function PortfolioShowcase() {
  const [activeTab, setActiveTab] = useState<FilterTab>(initialTab);
  const [openStoryId, setOpenStoryId] = useState<string | null>("newborn-mornings");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [sliderPos, setSliderPos] = useState(52);
  const touchStartX = useRef<number | null>(null);

  const visibleStories = useMemo(
    () => STORIES.filter((story) => story.tab === activeTab),
    [activeTab],
  );

  const activeStory = useMemo(
    () =>
      visibleStories.find((s) => s.id === openStoryId) ??
      visibleStories[0] ??
      null,
    [visibleStories, openStoryId],
  );

  const selectTab = (tab: FilterTab) => {
    setActiveTab(tab);
    setLightboxIndex(null);
    const first = STORIES.find((s) => s.tab === tab);
    setOpenStoryId(first?.id ?? null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("category", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  useEffect(() => {
    if (lightboxIndex === null || !activeStory) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowRight")
        setLightboxIndex((i) => (i === null ? 0 : (i + 1) % activeStory.photos.length));
      if (e.key === "ArrowLeft")
        setLightboxIndex((i) =>
          i === null ? 0 : (i - 1 + activeStory.photos.length) % activeStory.photos.length,
        );
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, activeStory]);

  const restorationSrc = "/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg";

  const updateSlider = (clientX: number, element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    const next = Math.min(95, Math.max(5, ((clientX - rect.left) / rect.width) * 100));
    setSliderPos(Math.round(next));
  };

  const lightboxPhoto =
    lightboxIndex !== null && activeStory ? activeStory.photos[lightboxIndex] : null;

  return (
    <section className="ed-wrap pb-20" aria-label="Portfolio filter showcase">
      {/* URL-Synced Category Tabs */}
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-[#1C1917]/10 pb-5">
        <div role="tablist" aria-label="Portfolio categories" className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => selectTab(tab.id)}
              className={`rounded-full px-4 py-2 text-xs font-medium tracking-wide transition ${
                activeTab === tab.id
                  ? "bg-[#1C1917] text-[#FAF7F2]"
                  : "border border-[#1C1917]/15 bg-[#FAF7F2] text-[#1C1917] hover:bg-[#F2ECE1]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-[#736D62]">
          <Shield size={13} aria-hidden /> Protected Studio Previews · Jetpur, Gujarat
        </p>
      </div>

      {activeTab === "restoration" ? (
        <div className="grid items-center gap-10 border border-[#1C1917]/10 bg-[#F2ECE1]/60 p-6 sm:p-10 lg:grid-cols-2">
          <div className="space-y-4">
            <p className="ed-kicker">Before &amp; After Interactive Slider</p>
            <h2 className="font-display text-3xl text-[#1C1917] sm:text-4xl">
              Vintage &amp; Memorial Photo Restoration
            </h2>
            <p className="text-[15px] leading-relaxed text-[#4B463E]">
              Drag across the sample portrait to compare a faded original with Rajmoti Studio&apos;s
              archival colour correction, scratch removal, and respectful retouching. Free
              restoration is included with every Memorial Tribute Frame.
            </p>
            <label className="block space-y-2 pt-2 text-xs font-medium text-[#3F3A33]">
              <span>Compare Before / After ({sliderPos}%)</span>
              <input
                type="range"
                min={5}
                max={95}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Restoration before and after comparison"
                className="w-full accent-[#B8860B]"
              />
            </label>
            <p className="text-[11px] text-[#736D62]">
              Illustrative comparison · bring your original print to Jetpur or share a photo on
              WhatsApp for a free review.
            </p>
            <div className="pt-2">
              <a
                href={whatsappLink(
                  "Hello Rajmoti Studio, I want to restore an old family photograph and discuss framing.",
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 bg-[#15803D] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#166534]"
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
            className="relative mx-auto aspect-[3/4] w-full max-w-sm cursor-ew-resize touch-none select-none overflow-hidden bg-[#FAF7F2]"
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
              <span className="absolute left-3 top-3 bg-[#141210]/80 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-white">
                BEFORE
              </span>
            </div>
            <span className="absolute right-3 top-3 bg-[#15803D] px-2.5 py-1 text-[10px] font-semibold tracking-wider text-white">
              AFTER
            </span>
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90"
              style={{ left: `${sliderPos}%` }}
            />
          </div>
        </div>
      ) : visibleStories.length > 0 ? (
        <div className="space-y-16">
          {/* Story Cards */}
          <div className="grid gap-8 md:grid-cols-2">
            {visibleStories.map((story) => {
              const isSelected = activeStory?.id === story.id;
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => setOpenStoryId(story.id)}
                  className={`group grid overflow-hidden border text-left transition sm:grid-cols-12 ${
                    isSelected
                      ? "border-[#1C1917] bg-[#F2ECE1]/70"
                      : "border-[#1C1917]/10 bg-[#FAF7F2] hover:bg-[#F2ECE1]/40"
                  }`}
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[#F2ECE1] sm:col-span-5 sm:aspect-auto">
                    <img
                      src={story.cover}
                      alt={story.title}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex flex-col justify-between p-6 sm:col-span-7">
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B8860B]">
                        {story.context}
                      </p>
                      <h2 className="font-display text-2xl text-[#1C1917]">{story.title}</h2>
                      <p className="text-sm leading-relaxed text-[#4B463E]">{story.description}</p>
                    </div>
                    <p className="mt-5 text-xs font-semibold text-[#1C1917]">
                      {story.photos.length} curated photographs ·{" "}
                      <span className="underline">
                        {isSelected ? "Viewing below" : "Open story"}
                      </span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Story Gallery */}
          {activeStory && (
            <div className="space-y-6 border-t border-[#1C1917]/10 pt-10">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="ed-kicker">{activeStory.context}</p>
                  <h3 className="font-display text-3xl text-[#1C1917]">{activeStory.title}</h3>
                </div>
                <a
                  href={whatsappLink(
                    `Hello Rajmoti Studio, I was looking at "${activeStory.title}" and would like to ask about dates for a similar shoot.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="ed-button outline"
                >
                  <MessageCircle size={15} aria-hidden /> Ask About Dates for a Similar Shoot
                </a>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                {activeStory.photos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    onContextMenu={(e) => e.preventDefault()}
                    className="group relative block aspect-[4/5] w-full select-none overflow-hidden bg-[#F2ECE1] text-left focus-visible:outline-2 focus-visible:outline-[#B8860B]"
                  >
                    <img
                      src={photo.src}
                      alt={photo.alt}
                      loading={idx < 8 ? "eager" : "lazy"}
                      draggable={false}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="border border-[#1C1917]/10 bg-[#F2ECE1]/60 p-10 text-center sm:p-14">
          <p className="ed-kicker">Private Lookbook</p>
          <h2 className="font-display text-3xl text-[#1C1917]">
            Recent {TABS.find((t) => t.id === activeTab)?.label} Albums
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#4B463E]">
            We are curating fresh stories for this category and never substitute unrelated studio
            photos. Message us on WhatsApp and we will share recent full-album links privately.
          </p>
          <a
            href={whatsappLink(
              `Hello Rajmoti Studio, could you share recent portfolio work for ${TABS.find((t) => t.id === activeTab)?.label}?`,
            )}
            target="_blank"
            rel="noreferrer"
            className="ed-button mt-6"
          >
            <MessageCircle size={15} aria-hidden /> Request Recent Work on WhatsApp
          </a>
        </div>
      )}

      {/* Full-Bleed Dark Charcoal Lightbox (#141210) */}
      {lightboxPhoto && activeStory && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeStory.title}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#141210] text-[#FAF7F2]"
          onClick={() => setLightboxIndex(null)}
          onContextMenu={(e) => e.preventDefault()}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
            if (Math.abs(dx) > 40) {
              setLightboxIndex((i) =>
                i === null
                  ? 0
                  : dx < 0
                    ? (i + 1) % activeStory.photos.length
                    : (i - 1 + activeStory.photos.length) % activeStory.photos.length,
              );
            }
            touchStartX.current = null;
          }}
        >
          {/* Top bar */}
          <div
            className="flex items-center justify-between px-6 py-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs tracking-wide text-[#FAF7F2]/75">
              {activeStory.title} · {String(lightboxIndex + 1).padStart(2, "0")} /{" "}
              {String(activeStory.photos.length).padStart(2, "0")}
            </p>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close lightbox"
              className="rounded-full border border-white/15 p-2 text-white transition hover:bg-white/10"
            >
              <X size={18} />
            </button>
          </div>

          {/* Main image */}
          <div
            className="relative flex flex-1 items-center justify-center px-4 sm:px-16"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() =>
                setLightboxIndex(
                  (lightboxIndex - 1 + activeStory.photos.length) % activeStory.photos.length,
                )
              }
              aria-label="Previous photograph"
              className="hidden rounded-full border border-white/15 p-2.5 text-white transition hover:bg-white/10 sm:inline-flex"
            >
              <ChevronLeft size={20} />
            </button>
            <img
              src={lightboxPhoto.src}
              alt={lightboxPhoto.alt}
              draggable={false}
              className="max-h-[74vh] max-w-full select-none object-contain px-2 sm:px-8"
            />
            <button
              type="button"
              onClick={() => setLightboxIndex((lightboxIndex + 1) % activeStory.photos.length)}
              aria-label="Next photograph"
              className="hidden rounded-full border border-white/15 p-2.5 text-white transition hover:bg-white/10 sm:inline-flex"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          {/* Bottom quiet CTA */}
          <div
            className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 px-6 py-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 sm:hidden">
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(
                    (lightboxIndex - 1 + activeStory.photos.length) % activeStory.photos.length,
                  )
                }
                aria-label="Previous photograph"
                className="rounded-full border border-white/15 p-2 text-white"
              >
                <ArrowLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % activeStory.photos.length)}
                aria-label="Next photograph"
                className="rounded-full border border-white/15 p-2 text-white"
              >
                <ArrowRight size={16} />
              </button>
            </div>
            <p className="hidden text-xs text-[#FAF7F2]/60 sm:block">
              Use arrow keys or swipe to browse · Protected preview
            </p>
            <a
              href={whatsappLink(
                `Hello Rajmoti Studio, I was looking at "${activeStory.title}" and would like to ask about dates for a similar shoot.`,
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 bg-[#FAF7F2] px-5 py-2.5 text-xs font-semibold text-[#141210] transition hover:bg-[#F2ECE1]"
            >
              <MessageCircle size={14} aria-hidden /> Ask About Dates for a Similar Shoot
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
