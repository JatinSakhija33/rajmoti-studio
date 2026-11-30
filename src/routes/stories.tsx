import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import {
  ArrowRight,
  Search,
  Filter,
  CheckCircle2,
  Heart,
  Sparkles,
  MessageCircle,
  Share2,
  Calendar,
  Layers,
  ChevronRight,
  ShieldCheck,
  Maximize2,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { WhatsAppFloat } from "@/components/whatsapp-float";
import { MobileCtaBar } from "@/components/mobile-cta-bar";
import { SaveStyle } from "@/features/editorial/shortlist";
import { Lightbox } from "@/components/lightbox";
import {
  getPublishedStories,
  type ShootStory,
  type StoryImage,
} from "@/lib/shoot-stories";
import { formatPrice, waMessage, whatsappLink, SITE } from "@/lib/site";
import { toast } from "sonner";

import { absUrl, breadcrumbJsonLd } from "@/lib/seo";

interface StoriesSearchParams {
  category?: string;
  story?: string;
  theme?: string;
}

export const Route = createFileRoute("/stories")({
  validateSearch: (search: Record<string, unknown>): StoriesSearchParams => ({
    category: typeof search.category === "string" ? search.category : undefined,
    story: typeof search.story === "string" ? search.story : undefined,
    theme: typeof search.theme === "string" ? search.theme : undefined,
  }),
  head: () => {
    const title = "Editorial Shoot Stories & Real Sessions | Rajmoti Studio Jetpur";
    const description =
      "Explore genuine editorial photoshoot stories from Rajmoti Studio in Jetpur — Gujarati weddings, baby milestones, maternity elegance, and multi-generational family heirlooms.";
    const path = "/stories";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: absUrl(path) },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: absUrl(path) }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Photoshoot Stories", path },
            ]),
          ),
        },
      ],
    };
  },
  component: StoriesPage,
});

const CATEGORIES = [
  { id: "all", label: "All Stories" },
  { id: "wedding", label: "Wedding & Lagan" },
  { id: "baby", label: "Baby & Milestones" },
  { id: "family", label: "Family Legacy" },
  { id: "maternity", label: "Maternity Grace" },
];

function StoriesPage() {
  const searchParams = Route.useSearch();
  const [activeCategory, setActiveCategory] = useState<string>(
    searchParams.category || "all",
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedStorySlug, setSelectedStorySlug] = useState<string | null>(
    searchParams.story || "sacred-mandap-vows-saurashtra",
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const stories = useMemo(() => {
    return getPublishedStories({
      category: activeCategory === "all" ? undefined : activeCategory,
      query: searchQuery.trim() || undefined,
    });
  }, [activeCategory, searchQuery]);

  // Find the currently active story (default to first matching)
  const activeStory: ShootStory | undefined = useMemo(() => {
    if (selectedStorySlug) {
      const found = stories.find(
        (s) => s.slug === selectedStorySlug || s.id === selectedStorySlug,
      );
      if (found) return found;
    }
    return stories[0];
  }, [stories, selectedStorySlug]);

  // Prepare images for lightbox
  const lightboxImages = useMemo(() => {
    if (!activeStory) return [];
    return activeStory.gallery_images.map((img) => ({
      src: img.url,
      zoomSrc: img.url,
      width: img.width,
      height: img.height,
      title: img.caption || img.alt,
      caption: `${img.caption || ""} (${activeStory.category_name} · Rajmoti Studio)`,
      shortId: img.id,
    }));
  }, [activeStory]);

  const handleShareStory = (story: ShootStory) => {
    const url = `${window.location.origin}/stories?story=${story.slug}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      toast.success("Story link copied to clipboard");
    } else {
      toast.info(url);
    }
  };

  return (
    <div className="bg-[#FAF8F5] text-zinc-900 min-h-dvh flex flex-col selection:bg-[#B38A54]/20 selection:text-zinc-900">
      <SiteNav />

      <main className="flex-1 pt-24 pb-20">
        {/* Header section */}
        <section className="container-page max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-12 border-b border-zinc-200">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 text-amber-900 text-xs font-medium uppercase tracking-wider mb-3">
                <Sparkles className="size-3.5 text-amber-700" />
                Editorial Storytelling · Est. 1982
              </div>
              <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight text-zinc-950">
                The Stories We Preserve.
              </h1>
              <p className="mt-3 text-base sm:text-lg text-zinc-600 leading-relaxed font-sans">
                Real sessions, unhurried pacing, and genuine Saurashtra memories.
                Every photograph shown here is an authorized studio work, capturing
                the relationships and milestones that make each family unique.
              </p>
            </div>

            {/* Quick search */}
            <div className="w-full md:w-72">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search stories, looks, tags..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-white border border-zinc-300 rounded-full text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#B38A54] focus:border-transparent transition-all shadow-sm"
                  aria-label="Search photoshoot stories"
                />
              </div>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="mt-8 flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  setActiveCategory(cat.id);
                }}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium tracking-wide whitespace-nowrap transition-all touch-manipulation min-h-[44px] flex items-center ${
                  activeCategory === cat.id
                    ? "bg-zinc-900 text-[#FAF8F5] shadow-sm"
                    : "bg-white text-zinc-600 border border-zinc-200 hover:border-zinc-300 hover:text-zinc-900"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </section>

        {/* Stories Navigation Strip / Selector */}
        <section className="container-page max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs uppercase tracking-widest text-zinc-500 font-semibold">
              Select A Featured Story ({stories.length})
            </h2>
            <span className="text-xs text-zinc-400">
              Click any story to view complete gallery & narrative
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stories.map((story) => {
              const isSelected = activeStory?.id === story.id;
              return (
                <button
                  key={story.id}
                  onClick={() => setSelectedStorySlug(story.slug)}
                  className={`group relative text-left rounded-2xl overflow-hidden border transition-all p-3 flex flex-col justify-between ${
                    isSelected
                      ? "bg-white border-[#B38A54] shadow-md ring-2 ring-[#B38A54]/20"
                      : "bg-white/80 border-zinc-200 hover:border-zinc-300 hover:shadow-sm"
                  }`}
                >
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-zinc-100 mb-3 w-full">
                    <img
                      src={story.cover_image.url}
                      alt={story.title}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute top-2 left-2">
                      <span className="px-2 py-0.5 rounded-full bg-zinc-900/80 backdrop-blur-sm text-[10px] font-medium text-white uppercase tracking-wider">
                        {story.category_name}
                      </span>
                    </div>
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] backdrop-blur-xs">
                      {story.gallery_images.length} photos
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display font-medium text-sm text-zinc-900 line-clamp-1 group-hover:text-[#B38A54] transition-colors">
                      {story.title}
                    </h3>
                    <p className="text-xs text-zinc-500 mt-1 line-clamp-2">
                      {story.occasion}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-zinc-100 flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <ShieldCheck className="size-3" /> Consented
                    </span>
                    <span className="text-zinc-500 font-medium group-hover:text-[#B38A54] inline-flex items-center gap-0.5">
                      View story <ChevronRight className="size-3" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Selected Story Experience */}
        {activeStory && (
          <article className="container-page max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-16">
            {/* Story Hero Presentation */}
            <div className="bg-white rounded-3xl border border-zinc-200/90 shadow-sm p-6 sm:p-10 md:p-12 mb-12">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-6 mb-8">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-800 text-xs font-semibold uppercase tracking-wider">
                    {activeStory.category_name}
                  </span>
                  <span className="text-xs text-zinc-400">·</span>
                  <span className="text-xs text-zinc-600 font-medium">
                    {activeStory.subcategory_name}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleShareStory(activeStory)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-zinc-200 text-xs font-medium text-zinc-600 hover:bg-zinc-50 transition-colors"
                    aria-label="Share story link"
                  >
                    <Share2 className="size-3.5" /> Share Story
                  </button>
                  <a
                    href={whatsappLink(
                      `Hello Rajmoti Studio! I am admiring the "${activeStory.title}" shoot story and would love to enquire about booking a similar session.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors shadow-sm"
                  >
                    <MessageCircle className="size-3.5" /> Enquire on WhatsApp
                  </a>
                </div>
              </div>

              <div className="max-w-3xl">
                <h2 className="font-display text-2xl sm:text-3xl md:text-4xl text-zinc-950 font-normal leading-tight">
                  {activeStory.title}
                </h2>
                <p className="mt-3 text-base sm:text-lg text-[#B38A54] font-medium font-sans">
                  {activeStory.subtitle}
                </p>
                <p className="mt-4 text-sm sm:text-base text-zinc-600 leading-relaxed">
                  {activeStory.description}
                </p>

                {activeStory.narrative && (
                  <div className="mt-6 p-4 rounded-2xl bg-[#FAF8F5] border border-amber-900/10 text-xs sm:text-sm text-zinc-700 italic leading-relaxed">
                    “{activeStory.narrative}”
                  </div>
                )}
              </div>

              {/* Verified Consent & Details Metadata */}
              <div className="mt-8 pt-6 border-t border-zinc-100 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-zinc-400 block uppercase tracking-wider text-[10px]">
                    Occasion
                  </span>
                  <span className="font-medium text-zinc-800 mt-0.5 block">
                    {activeStory.occasion}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-400 block uppercase tracking-wider text-[10px]">
                    Visual Theme
                  </span>
                  <span className="font-medium text-zinc-800 mt-0.5 block">
                    {activeStory.theme}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-400 block uppercase tracking-wider text-[10px]">
                    Client Consent
                  </span>
                  <span className="font-medium text-emerald-700 mt-0.5 inline-flex items-center gap-1">
                    <CheckCircle2 className="size-3" /> Verified Release
                  </span>
                </div>
                <div>
                  <span className="text-zinc-400 block uppercase tracking-wider text-[10px]">
                    Studio Package
                  </span>
                  <span className="font-medium text-zinc-800 mt-0.5 block">
                    {activeStory.package_name || "Custom Studio Session"}
                  </span>
                </div>
              </div>
            </div>

            {/* Chaptered Gallery Section */}
            <div className="space-y-12 mb-16">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
                <h3 className="text-xs uppercase tracking-widest text-zinc-500 font-semibold">
                  Story Photographs & Chapters ({activeStory.gallery_images.length})
                </h3>
                <span className="text-xs text-zinc-400">
                  Click any image to view in full resolution lightbox
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {activeStory.gallery_images.map((img, idx) => (
                  <div
                    key={img.id}
                    className="bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
                  >
                    <div className="relative aspect-[4/5] bg-zinc-100 overflow-hidden group">
                      <img
                        src={img.url}
                        alt={img.alt}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 cursor-pointer"
                        onClick={() => setLightboxIndex(idx)}
                        loading={idx < 2 ? "eager" : "lazy"}
                      />
                      <button
                        onClick={() => setLightboxIndex(idx)}
                        className="absolute bottom-3 right-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors"
                        aria-label={`View enlarged photograph ${idx + 1}`}
                      >
                        <Maximize2 className="size-4" />
                      </button>
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm text-[11px] font-medium text-zinc-800">
                        Chapter 0{idx + 1}
                      </div>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        {img.theme_tag && (
                          <span className="text-[10px] uppercase tracking-wider text-[#B38A54] font-semibold">
                            {img.theme_tag}
                          </span>
                        )}
                        <h4 className="font-display text-base font-medium text-zinc-900 mt-1">
                          {img.caption || img.alt}
                        </h4>
                        <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                          {img.alt}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between">
                        <SaveStyle
                          style={{
                            id: img.id,
                            title: img.caption || img.alt,
                            image: img.url,
                          }}
                        />

                        <a
                          href={whatsappLink(
                            `Hello Rajmoti Studio! I love this specific photograph from "${activeStory.title}": "${img.caption || img.alt}". Can we plan something similar for our session?`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-emerald-700 hover:text-emerald-800 font-medium inline-flex items-center gap-1"
                        >
                          <MessageCircle className="size-3.5" /> Enquire this look
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Relevant Photography Package Cross-Sell */}
            {activeStory.package_name && (
              <div className="p-8 sm:p-10 rounded-3xl bg-white border border-amber-900/10 shadow-sm mb-12">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div>
                    <span className="text-xs uppercase tracking-wider text-[#B38A54] font-semibold">
                      Authoritative Studio Package
                    </span>
                    <h3 className="font-display text-2xl text-zinc-950 font-medium mt-1">
                      {activeStory.package_name}
                    </h3>
                    <p className="text-sm text-zinc-600 mt-2 max-w-xl">
                      Book the exact session experience featured in this story, including
                      full studio lighting, costume guidance, multiple theme setups,
                      and master retouched deliverables.
                    </p>
                    {activeStory.package_price && (
                      <div className="mt-4 text-2xl font-display font-semibold text-zinc-900">
                        {formatPrice(activeStory.package_price)}
                        <span className="text-xs text-zinc-500 font-normal ml-2">
                          all inclusive · zero hidden fees
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <Link
                      to="/book"
                      className="px-6 py-3 rounded-full bg-zinc-950 hover:bg-[#B38A54] text-white text-xs sm:text-sm font-medium transition-colors text-center shadow-sm"
                    >
                      Book This Session
                    </Link>
                    <a
                      href={whatsappLink(
                        `Hello Rajmoti Studio! I am interested in the ${activeStory.package_name} (${formatPrice(activeStory.package_price || 0)}) shown in the "${activeStory.title}" story. Please share upcoming available dates.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-6 py-3 rounded-full border border-zinc-300 hover:border-zinc-400 text-zinc-800 text-xs sm:text-sm font-medium transition-colors text-center inline-flex items-center justify-center gap-2"
                    >
                      <MessageCircle className="size-4 text-emerald-600" />
                      Check Dates on WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Suggested Related Keepsakes, Albums & Frames */}
            {activeStory.related_products.length > 0 && (
              <div className="p-8 sm:p-10 rounded-3xl bg-zinc-50 border border-zinc-200">
                <div className="mb-6">
                  <span className="text-xs uppercase tracking-wider text-zinc-500 font-semibold">
                    Physical Archival Keepsakes
                  </span>
                  <h3 className="font-display text-xl sm:text-2xl text-zinc-900 font-medium mt-1">
                    Turn This Story Into Living Room Heirlooms
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                    Handcrafted in Jetpur with German anti-reflective glass, museum-grade teak,
                    and lay-flat panoramic archival binding.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {activeStory.related_products.map((prod) => (
                    <div
                      key={prod.id}
                      className="bg-white rounded-2xl p-4 border border-zinc-200/80 flex items-center gap-4 hover:shadow-xs transition-shadow"
                    >
                      <img
                        src={prod.image}
                        alt={prod.name}
                        className="w-20 h-20 rounded-xl object-cover border border-zinc-100"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">
                          {prod.category}
                        </span>
                        <h4 className="text-sm font-medium text-zinc-900 truncate">
                          {prod.name}
                        </h4>
                        <p className="text-sm font-display text-[#B38A54] font-semibold mt-0.5">
                          {formatPrice(prod.price)}
                        </p>
                        <Link
                          to="/products"
                          className="mt-1 text-xs text-zinc-700 hover:text-[#B38A54] font-medium inline-flex items-center gap-1"
                        >
                          Personalize product <ChevronRight className="size-3" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>
        )}

        {/* Studio Care Section */}
        <section className="container-page max-w-5xl mx-auto px-4 sm:px-6 py-12 border-t border-zinc-200">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs uppercase tracking-widest text-[#B38A54] font-semibold">
              The Care Behind The Image
            </span>
            <h2 className="font-display text-2xl sm:text-3xl text-zinc-950 font-normal mt-2">
              Still You. Beautifully Remembered.
            </h2>
            <p className="mt-2 text-sm text-zinc-600">
              Our 42-year studio philosophy in Jetpur: preserve the natural face, emotion,
              and genuine human connection without artificial over-smoothing.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white border border-zinc-200 text-center">
              <div className="size-10 rounded-full bg-amber-500/10 text-amber-900 mx-auto flex items-center justify-center font-display font-semibold mb-4">
                01
              </div>
              <h3 className="font-display font-medium text-base text-zinc-900 mb-2">
                Prepare Together
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                Consult with our studio team on wardrobe colours, infant break times,
                and preferred lighting themes prior to session day.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-zinc-200 text-center">
              <div className="size-10 rounded-full bg-amber-500/10 text-amber-900 mx-auto flex items-center justify-center font-display font-semibold mb-4">
                02
              </div>
              <h3 className="font-display font-medium text-base text-zinc-900 mb-2">
                Choose With Confidence
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                Review proofs on our calibrated studio monitor, choose your favourite
                frames, and agree on subtle retouching preferences.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-zinc-200 text-center">
              <div className="size-10 rounded-full bg-amber-500/10 text-amber-900 mx-auto flex items-center justify-center font-display font-semibold mb-4">
                03
              </div>
              <h3 className="font-display font-medium text-base text-zinc-900 mb-2">
                Preserve Originals
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                Client RAW originals are permanently archived in redundant storage.
                Public display is only granted with written family release.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Lightbox Modal */}
      {lightboxIndex !== null && (
        <Lightbox
          images={lightboxImages}
          startIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          enquiryContext={activeStory?.title || "Photoshoot Story"}
          enquiryCategory={activeStory?.category_name}
          enquirySubcategory={activeStory?.subcategory_name}
        />
      )}

      <SiteFooter />
      <WhatsAppFloat />
      <MobileCtaBar />
    </div>
  );
}
