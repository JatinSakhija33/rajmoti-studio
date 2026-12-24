import { useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarHeart,
  Camera,
  CheckCircle2,
  MapPin,
  MessageCircle,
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
import { Lightbox } from "@/components/lightbox";
import "@/features/editorial/storefront.css";
import "@/features/editorial/portfolio-refresh.css";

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
  },
};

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
        {shown.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            className="ps-shot"
            onClick={() => onOpen(story.photos, index)}
            aria-label={`Open photograph ${index + 1} of ${story.photos.length}: ${photo.title}`}
          >
            <img src={photo.thumb} alt={photo.alt} width={photo.width} height={photo.height} loading="lazy" decoding="async" />
          </button>
        ))}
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
        >
          <img
            src={AFTER_SRC}
            alt="Restored and retouched memorial portrait ready for framing"
          />
          <img
            src={BEFORE_SRC}
            alt="Aged, faded and scratched original family photograph before restoration"
            className="rs-stage__before"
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
    <section className="portfolio-stories" aria-label="Portfolio stories and categories">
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
              {counts[tab.id] > 1 && <span className="ps-tab__count" aria-hidden="true">{counts[tab.id]}</span>}
            </button>
          ))}
        </div>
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
          </div>
        ) : allStories.length ? (
          <div className="portfolio-no-results"><h3>No matching stories</h3><p>Try a different theme or clear the search.</p><button type="button" className="ed-button outline" onClick={() => setSearch("")}>Clear search</button></div>
        ) : (
          <EmptyTabState tab={activeTab as "weddings" | "modelling"} />
        )}
      </div>

      {lightbox && (
        <Lightbox
          images={lightbox.photos.map((photo) => ({
            src: photo.src, width: photo.width, height: photo.height,
            title: photo.title, alt: photo.alt, caption: photo.storyTitle, shortId: photo.id,
          }))}
          startIndex={lightbox.index}
          enquiryContext={activeTabMeta.label}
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
        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <MapPin size={12} aria-hidden /> Studio: Jetpur, Gujarat
        </p>
      </div>
    </div>
  );
}

export { SHOWCASE_STORIES };
