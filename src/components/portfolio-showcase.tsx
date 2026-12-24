import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarHeart,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Shield,
  Sparkles,
  Search,
  X,
} from "lucide-react";
import {
  SHOWCASE_STORIES,
  showcaseCounts,
  storiesForTab,
  type ShowcasePhoto,
  type ShowcaseStory,
  type ShowcaseTab,
} from "@/lib/portfolio-showcase-data";
import { whatsappLink } from "@/lib/site";
import "@/features/editorial/storefront.css";

const TABS: { id: ShowcaseTab; label: string; short: string }[] = [
  { id: "weddings", label: "Weddings & Pre-Weddings", short: "Weddings" },
  { id: "maternity-baby", label: "Maternity & Newborn Baby", short: "Maternity & Baby" },
  { id: "family", label: "Family & Studio Portraits", short: "Family" },
  { id: "modelling", label: "Modelling & Commercial Shoots", short: "Modelling" },
  { id: "restoration", label: "Vintage Photo Restoration (Before/After Slider)", short: "Restoration" },
];

const BEFORE_SRC = "/portfolio/restoration/archive-print-before.jpg";
const AFTER_SRC = "/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg";

const EMPTY_STATES: Record<
  "weddings" | "modelling",
  {
    kicker: string;
    title: string;
    text: string;
    points: string[];
    waMessage: string;
    cta: string;
    secondaryTo?: "/portfolios/wedding";
    facts: { value: string; label: string }[];
  }
> = {
  weddings: {
    kicker: "Weddings & Pre-Weddings · Jetpur & Saurashtra",
    title: "Wedding stories are shared the way they deserve — privately, in full.",
    text: "We photograph weddings in and around Jetpur and across Saurashtra — candid coverage through every ceremony alongside traditional family portraits, plus pre-wedding sessions planned around your dates. Full wedding stories are kept private for each family; share your dates and we will send recent work directly on WhatsApp.",
    points: [
      "Candid + traditional coverage of haldi, mandap, pheras and vidaai",
      "Pre-wedding and post-wedding couple sessions in and around Jetpur",
      "Albums, framed prints and cinematic film editing by the studio",
    ],
    waMessage: "Hello Rajmoti Studio, I'm planning a wedding / pre-wedding shoot and would like to see recent wedding stories and check availability.",
    cta: "Request our wedding portfolio on WhatsApp",
    secondaryTo: "/portfolios/wedding",
    facts: [
      { value: "1", label: "Studio, in Jetpur" },
      { value: "100%", label: "Private family galleries on request" },
    ],
  },
  modelling: {
    kicker: "Modelling & Commercial · Jetpur Studio",
    title: "A controlled studio set-up in Jetpur for portfolios, brands and campaigns.",
    text: "Our Jetpur studio is used for model portfolios, lookbooks, catalogue and product campaigns, and food & jewellery commercial briefs. Shoots are planned around lighting, styling and usage so you get camera-ready frames on schedule. Recent commercial work is shared as a curated PDF or private gallery.",
    points: [
      "Model portfolio test shoots with lighting and styling direction",
      "E-commerce catalogue, jewellery, food & product campaigns",
      "Commercial usage quotes for brands, agencies and retailers",
    ],
    waMessage: "Hello Rajmoti Studio, I have a modelling or commercial shoot brief for the Jetpur studio and would like to discuss dates and rates.",
    cta: "Share your commercial brief on WhatsApp",
    facts: [
      { value: "Jetpur", label: "Studio shoots and on-location briefs" },
      { value: "B2B", label: "GST invoices for commercial shoots" },
      { value: "24h", label: "Typical response with availability" },
    ],
  },
};

function setBodyScrollLock(locked: boolean) {
  if (typeof document === "undefined") return;
  document.body.style.overflow = locked ? "hidden" : "";
}

function ShowcaseLightbox({
  photos,
  index,
  onIndexChange,
  onClose,
}: {
  photos: ShowcasePhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchStart = useRef<number | null>(null);
  const photo = photos[index];

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    setBodyScrollLock(true);
    closeRef.current?.focus();
    return () => {
      setBodyScrollLock(false);
      previous?.focus?.();
    };
  }, []);

  const move = useCallback(
    (delta: number) => {
      onIndexChange(Math.min(photos.length - 1, Math.max(0, index + delta)));
    },
    [index, onIndexChange, photos.length],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        move(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        move(-1);
      } else if (event.key === "Tab") {
        // Keep keyboard focus inside the dialog.
        const panel = closeRef.current?.closest<HTMLElement>("[role='dialog']");
        if (!panel) return;
        const focusables = [...panel.querySelectorAll<HTMLElement>("button, a[href]")].filter(
          (el) => !el.hasAttribute("disabled"),
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move, onClose]);

  if (!photo) return null;
  return (
    <div
      className="ps-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${photo.storyTitle} — image ${index + 1} of ${photos.length}`}
      onClick={onClose}
    >
      <div className="ps-lightbox__panel" onClick={(event) => event.stopPropagation()}>
        <div className="ps-lightbox__stage" onContextMenu={(event) => event.preventDefault()}
          onTouchStart={(event) => { touchStart.current = event.touches[0]?.clientX ?? null; }}
          onTouchEnd={(event) => { const start = touchStart.current; touchStart.current = null; const end = event.changedTouches[0]?.clientX; if (start !== null && end !== undefined && Math.abs(end - start) > 55) move(end < start ? 1 : -1); }}>
          <img
            key={photo.id}
            src={photo.src}
            alt={photo.alt}
            draggable={false}
            onContextMenu={(event) => event.preventDefault()}
          />
          <button
            ref={closeRef}
            type="button"
            className="ps-lightbox__close"
            onClick={onClose}
            aria-label="Close photo viewer"
          >
            <X size={20} aria-hidden />
          </button>
          <button
            type="button"
            className="ps-lightbox__nav ps-lightbox__nav--prev"
            onClick={() => move(-1)}
            disabled={index === 0}
            aria-label="Previous photograph"
          >
            <ChevronLeft size={22} aria-hidden />
          </button>
          <button
            type="button"
            className="ps-lightbox__nav ps-lightbox__nav--next"
            onClick={() => move(1)}
            disabled={index === photos.length - 1}
            aria-label="Next photograph"
          >
            <ChevronRight size={22} aria-hidden />
          </button>
        </div>
        <div className="ps-lightbox__bar">
          <div>
            <p className="ps-lightbox__counter" aria-live="polite">
              {String(index + 1).padStart(2, "0")} / {String(photos.length).padStart(2, "0")} · USE ← → KEYS
            </p>
            <p className="ps-lightbox__title">{photo.title}</p>
            <p className="ps-lightbox__story">{photo.storyTitle}</p>
          </div>
          <a
            className="ps-lightbox__cta"
            href={whatsappLink(
              `Hello Rajmoti Studio, I loved "${photo.storyTitle}" (${photo.title}) in your portfolio and would like to book a similar shoot.`,
            )}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={15} aria-hidden /> Book a Similar Shoot on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

function StoryGallery({
  story,
  tabLabel,
  onOpen,
}: {
  story: ShowcaseStory;
  tabLabel: string;
  onOpen: (photos: ShowcasePhoto[], index: number) => void;
}) {
  const [expanded,setExpanded] = useState(false);
  const shown = expanded ? story.photos : story.photos.slice(0, 8);
  return (
    <article id={story.id} className="ps-story" aria-labelledby={`story-${story.id}`}>
      <header className="ps-story__head">
        <div>
          <p className="ps-story__kicker">{story.kicker}</p>
          <h3 id={`story-${story.id}`} className="ps-story__title">
            {story.title}
          </h3>
          <p className="ps-story__desc">{story.description}</p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span className="ps-story__meta">
            {story.photos.length} photographs · {tabLabel}
          </span>
          <a
            href={whatsappLink(
              `Hello Rajmoti Studio, I loved "${story.title}" from your ${tabLabel} portfolio and would like to book a similar shoot.`,
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#203e2c] px-4 py-2 text-[11.5px] font-semibold text-white transition hover:bg-[#183022]"
          >
            <MessageCircle size={14} aria-hidden /> Book a Similar Shoot on WhatsApp
          </a>
        </div>
      </header>
      <div className="ps-grid">
        {shown.map((photo, index) => {
          const tall = index % 7 === 0 || index % 7 === 4;
          const wide = !tall && index % 7 === 3;
          return (
            <button
              key={photo.id}
              type="button"
              className={`ps-shot ${tall ? "ps-shot--tall" : ""} ${wide ? "ps-shot--wide" : ""}`}
              onClick={() => onOpen(story.photos, index)}
              onContextMenu={(event) => event.preventDefault()}
              aria-label={`Open photograph ${index + 1} of ${story.photos.length}: ${photo.title}`}
            >
              <img
                src={photo.thumb}
                alt={photo.alt}
                loading="lazy"
                decoding="async"
                draggable={false}
                onContextMenu={(event) => event.preventDefault()}
              />
              <span className="ps-shot__hint" aria-hidden="true">
                View
              </span>
            </button>
          );
        })}
      </div>
      {story.photos.length > 8 && <button type="button" className="portfolio-show-more" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>{expanded ? "Show fewer photographs" : `Show all ${story.photos.length} photographs`} <ArrowRight size={16} aria-hidden="true" /></button>}
    </article>
  );
}

function RestorationSlider() {
  const [position, setPosition] = useState(52);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  function updateFromClientX(clientX: number) {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds || !bounds.width) return;
    const next = Math.round(((clientX - bounds.left) / bounds.width) * 100);
    setPosition(Math.min(96, Math.max(4, next)));
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    updateFromClientX(event.clientX);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging.current) return;
    updateFromClientX(event.clientX);
  }

  function stopDragging(event: ReactPointerEvent<HTMLDivElement>) {
    dragging.current = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }

  return (
    <div className="rs-card">
      <div>
        <div
          ref={stageRef}
          className="rs-stage"
          style={{ ["--rs-pos" as string]: `${position}%` } as CSSProperties}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={stopDragging}
          onPointerCancel={stopDragging}
          onContextMenu={(event) => event.preventDefault()}
        >
          <img
            src={AFTER_SRC}
            alt="Restored and retouched memorial portrait ready for framing"
            draggable={false}
            onContextMenu={(event) => event.preventDefault()}
          />
          <img
            src={BEFORE_SRC}
            alt="Aged, faded and scratched original family photograph before restoration"
            className="rs-stage__before"
            draggable={false}
            onContextMenu={(event) => event.preventDefault()}
          />
          <span className="rs-stage__label rs-stage__label--before">BEFORE · AGED</span>
          <span className="rs-stage__label rs-stage__label--after">AFTER · RESTORED</span>
          <span className="rs-stage__handle" aria-hidden="true" />
        </div>
        <label className="block">
          <span className="sr-only">Drag to compare before and after restoration</span>
          <input
            type="range"
            min={4}
            max={96}
            value={position}
            onChange={(event) => setPosition(Number(event.target.value))}
            className="rs-slider"
            aria-valuetext={`${position}% of the aged original visible`}
          />
        </label>
        <p className="rs-disclaimer">
          Illustrative studio restoration workflow. Send us your original print or smartphone photo on
          WhatsApp for a free assessment — restoration is included with every Memorial Tribute Frame.
        </p>
      </div>
      <div>
        <p className="ps-story__kicker">Vintage Photo Restoration</p>
        <h3 className="ps-story__title mt-1">Bring an old family photograph back to life.</h3>
        <p className="rs-steps" style={{ display: "block" }}>
          <span className="block text-[13.5px] leading-relaxed text-[#5f5a51]">
            Faded prints, water stains, creases and torn corners are carefully repaired by hand in our
            Jetpur studio — then colour-corrected, sharpened and retouched so the face you remember
            looks natural again. Drag the slider to compare an aged print with its restored portrait.
          </span>
        </p>
        <ul className="rs-steps">
          {[
            "Send a clear smartphone photo of the original print on WhatsApp",
            "Scratch, stain and tear repair with natural skin-tone colour correction",
            "Background retouching, contrast balancing and archival print preparation",
            "Free restoration with every Memorial Tribute Frame — standalone prints also available",
          ].map((step) => (
            <li key={step}>
              <CheckCircle2 size={15} aria-hidden /> {step}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <a
            href={whatsappLink(
              "Hello Rajmoti Studio, I have an old/damaged family photograph I would like restored. Sharing the photo for a free assessment.",
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#203e2c] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#183022]"
          >
            <MessageCircle size={15} aria-hidden /> Send Photo for Free Restoration Assessment
          </a>
          <Link
            to="/products/$slug"
            params={{ slug: "memorial-tribute-temple-frame" }}
            className="ed-text-button"
          >
            View Memorial Frames from ₹399 <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function PortfolioShowcase() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("maternity-baby");
  const [search, setSearch] = useState("");
  const [lightbox, setLightbox] = useState<{ photos: ShowcasePhoto[]; index: number } | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const counts = showcaseCounts();
  const allStories = storiesForTab(activeTab);
  const term = search.trim().toLowerCase();
  const stories = allStories.filter(story => !term || [story.title, story.description, ...story.photos.map(photo => `${photo.title} ${photo.alt}`)].join(" ").toLowerCase().includes(term));
  const activeTabMeta = TABS.find((tab) => tab.id === activeTab)!;

  function onTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    if (next >= 0) {
      event.preventDefault();
      const tab = TABS[next];
      setActiveTab(tab.id);
      setSearch("");
      tabRefs.current[tab.id]?.focus();
    }
  }

  function openLightbox(photos: ShowcasePhoto[], index: number) {
    setLightbox({ photos, index });
  }

  return (
    <section className="container-page pb-12 portfolio-stories" aria-label="Portfolio stories and categories">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-onyx/10 pb-4">
        <div role="tablist" aria-label="Photography categories" className="ps-tabs">
          {TABS.map((tab, index) => (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[tab.id] = node;
              }}
              id={`ps-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls="ps-panel"
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => { setActiveTab(tab.id); setSearch(""); }}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className="ps-tab"
            >
              <span className="hidden lg:inline">{tab.label}</span>
              <span className="lg:hidden">{tab.short}</span>
              <span className="ps-tab__count" aria-hidden="true">
                {counts[tab.id] || "New"}
              </span>
            </button>
          ))}
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Shield size={13} aria-hidden /> Protected studio previews · right-click disabled
        </p>
      </div>

      {allStories.length > 0 && <div className="portfolio-story-controls"><label className="portfolio-search"><Search size={17} aria-hidden="true" /><input aria-label="Search portfolio stories" placeholder="Search themes, occasions or styles" value={search} onChange={event => setSearch(event.target.value)} />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={16} /></button>}</label><p aria-live="polite">{stories.length} {stories.length === 1 ? "story" : "stories"}</p></div>}
      <div
        id="ps-panel"
        role="tabpanel"
        aria-labelledby={`ps-tab-${activeTab}`}
        tabIndex={0}
        className="outline-none"
      >
        {activeTab === "restoration" ? (
          <RestorationSlider />
        ) : stories.length ? (
          <div className="space-y-0">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="ps-story__kicker">
                  {activeTabMeta.label} · {stories.length} curated {stories.length === 1 ? "story" : "stories"}
                </p>
                <h2 className="mt-1 font-display text-3xl text-onyx">
                  Real sessions, told frame by frame.
                </h2>
              </div>
              <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
                Every story below is a real Rajmoti Studio session. Tap any photograph to open the
                viewer — use ← → keys to move through the story, or book a similar shoot on WhatsApp.
              </p>
            </div>
            <nav className="portfolio-story-links" aria-label="Jump to a story">{stories.map(story => <a key={story.id} href={`#${story.id}`}>{story.title}</a>)}</nav>
            {stories.map((story) => (
              <StoryGallery
                key={story.id}
                story={story}
                tabLabel={activeTabMeta.label}
                onOpen={openLightbox}
              />
            ))}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-onyx/10 bg-[#faf7f1] p-4">
              <p className="flex items-center gap-2 text-xs text-stone-700">
                <Sparkles size={14} aria-hidden /> Planning a session in Jetpur or nearby? Tell
                us the occasion and we&apos;ll suggest the right set, styling and collection.
              </p>
              <a
                href={whatsappLink(
                  `Hello Rajmoti Studio, I'd like to book a ${activeTabMeta.label} session. Please share packages and available dates.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#203e2c] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#183022]"
              >
                <MessageCircle size={14} aria-hidden /> Book a Similar Shoot on WhatsApp
              </a>
            </div>
          </div>
        ) : allStories.length ? (
          <div className="portfolio-no-results"><h3>No matching stories</h3><p>Try a different theme or clear the search.</p><button type="button" className="ed-button outline" onClick={() => setSearch("")}>Clear search</button></div>
        ) : (
          <EmptyTabState tab={activeTab as "weddings" | "modelling"} />
        )}
      </div>

      {lightbox && (
        <ShowcaseLightbox
          photos={lightbox.photos}
          index={lightbox.index}
          onIndexChange={(index) => setLightbox((current) => (current ? { ...current, index } : current))}
          onClose={() => setLightbox(null)}
        />
      )}
    </section>
  );
}

function EmptyTabState({ tab }: { tab: "weddings" | "modelling" }) {
  const content = EMPTY_STATES[tab];
  return (
    <div className="ps-empty ps-empty--solo">
      <div>
        <p className="ps-story__kicker flex items-center gap-2">
          {tab === "weddings" ? <CalendarHeart size={14} aria-hidden /> : <Camera size={14} aria-hidden />}
          {content.kicker}
        </p>
        <h3>{content.title}</h3>
        <p>{content.text}</p>
        <ul className="ps-empty__list">
          {content.points.map((point) => (
            <li key={point}>
              <CheckCircle2 size={15} aria-hidden /> {point}
            </li>
          ))}
        </ul>
        <div className="ps-empty__actions">
          <a
            href={whatsappLink(content.waMessage)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#203e2c] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#183022]"
          >
            <MessageCircle size={15} aria-hidden /> {content.cta}
          </a>
          {content.secondaryTo && (
            <Link to={content.secondaryTo} className="ed-button outline">
              Wedding photography page <ArrowRight size={15} aria-hidden />
            </Link>
          )}
          {tab === "modelling" && (
            <Link to="/contact" search={{ session: "Modelling / Commercial" }} className="ed-button outline">
              Plan a commercial shoot <ArrowRight size={15} aria-hidden />
            </Link>
          )}
        </div>
        <div className="ps-empty__facts">
          {content.facts.map((fact) => (
            <div key={fact.label} className="ps-empty__fact">
              <strong>{fact.value}</strong>
              <span>{fact.label}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <MapPin size={12} aria-hidden /> Studio: Jetpur, Gujarat
          <ImageIcon size={12} aria-hidden className="ml-2" /> No stock photos — only real studio work
        </p>
      </div>
    </div>
  );
}

export { SHOWCASE_STORIES };
