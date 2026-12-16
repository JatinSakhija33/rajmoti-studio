import { useQuery } from "@tanstack/react-query";
import { siteContentQuery } from "@/lib/queries";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, MessageCircle, Phone, Star } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { StudioMap } from "@/components/studio-map";
import { HomePhotoCarousel } from "@/components/home-photo-carousel";
import "@/features/editorial/home-gallery.css";
import { directionsLink, SITE, telLink, whatsappLink } from "@/lib/site";
import { searchPageHead, localBusinessJsonLd } from "@/lib/seo";
import searchPages from "@/lib/search-pages.json";

export const Route = createFileRoute("/")({
  head: () => ({
    ...searchPageHead(searchPages.home),
    scripts: [{ type: "application/ld+json", children: JSON.stringify(localBusinessJsonLd()) }],
  }),
  component: Home,
});

const CURATED_PREVIEW = [
  {
    id: "preview-family-1",
    src: "/portfolio/family/49629b88e397352b10dd-large-49629b88e397.webp",
    alt: "Three generations of a Jetpur family photographed together at Rajmoti Studio",
    caption: "Family & Elders · Studio Portrait",
    note: "Unhurried seating and warm lighting for grandparents and children together.",
    to: "/portfolios" as const,
    tall: true,
  },
  {
    id: "preview-baby-1",
    src: "/portfolio/baby/9fe70fc2384d5b306ce4-large-9fe70fc2384d.webp",
    alt: "Newborn baby sleeping peacefully in a soft cream studio setup",
    caption: "Newborn Baby · Jetpur Studio",
    note: "Calm, temperature-controlled room with feeding breaks whenever needed.",
    to: "/portfolios" as const,
    tall: false,
  },
  {
    id: "preview-family-2",
    src: "/portfolio/family/a9c03d4682cf0ea51fcf-large-a9c03d4682cf.webp",
    alt: "Warm family portrait in natural editorial tones",
    caption: "Family Milestones",
    note: "Simple guidance so nobody feels stiff in front of the camera.",
    to: "/portfolios" as const,
    tall: false,
  },
  {
    id: "preview-baby-2",
    src: "/portfolio/baby/dac390d7fe8c318b8b42-large-dac390d7fe8c.webp",
    alt: "Child smiling with a star wand in the studio",
    caption: "Baby & Birthday Portraits",
    note: "Playful sets designed around your child's natural mood.",
    to: "/portfolios" as const,
    tall: false,
  },
  {
    id: "preview-family-3",
    src: "/portfolio/family/342288076602f2296ab3-large-342288076602.webp",
    alt: "Multi-generation family portrait framed in warm studio light",
    caption: "Anniversary & Togetherness",
    note: "Portraits printed and finished to hang on your living room wall.",
    to: "/portfolios" as const,
    tall: true,
  },
  {
    id: "preview-baby-3",
    src: "/portfolio/baby/f539e908d6b8d45de2e1-large-f539e908d6b8.webp",
    alt: "Child dressed as Little Krishna in a floral studio theme",
    caption: "Festive & Cultural Themes",
    note: "Janmashtami, naming ceremonies, and first-year memories.",
    to: "/portfolios" as const,
    tall: false,
  },
];

function Home() {
  const { data: content = {} } = useQuery(siteContentQuery);
  const contact = (content.contact ?? {}) as { address?: string; hours?: string; phone?: string };
  const address = contact.address?.trim() || SITE.location;
  const hero =
    content.hero?.published_from_admin === true
      ? (content.hero as Record<string, unknown>)
      : undefined;
  const heroText = (field: string) => {
    const value = hero?.[field];
    return typeof value === "string" ? value.trim() : "";
  };

  function heroLink(field: string, fallback: string) {
    const value = heroText(field);
    if (!value || [...value].some((ch) => ch.charCodeAt(0) <= 32 || ch === "\\")) return fallback;
    const base = "https://rajmotistudio.in";
    if (value.startsWith("/") && URL.canParse(value, base) && new URL(value, base).origin === base)
      return value;
    if (/^https:\/\//i.test(value) && URL.canParse(value)) return value;
    return fallback;
  }

  return (
    <div className="editorial bg-[#FAF7F2] text-[#1C1917]">
      <SiteNav />
      <main>
        {/* 1. Above the Fold — Calm Heritage Hook */}
        <HomePhotoCarousel>
          <p className="ed-kicker">
            {heroText("eyebrow") || "Trusted by Jetpur Families Since 1982"}
          </p>
          <h1>
            {heroText("heading") || "Quiet portraits."}
            <br />
            <em>{heroText("heading_italic") || "Honest memories."}</em>
          </h1>
          <p className="ed-copy">
            {heroText("description") ||
              "You don't need to know how to pose—we guide every frame gently, at your family's pace."}
          </p>
          <div className="ed-actions">
            <a href={heroLink("cta_primary_href", "/portfolios")} className="ed-button">
              {heroText("cta_primary_label") || "Photography & Stories"} <ArrowRight size={17} />
            </a>
            <a href={heroLink("cta_secondary_href", "/products")} className="ed-text-button">
              {heroText("cta_secondary_label") || "Heirloom Frames & Gifts (₹399+)"}{" "}
              <ArrowUpRight size={16} />
            </a>
          </div>
        </HomePhotoCarousel>

        {/* Quiet Trust Bar */}
        <div className="border-y border-[#1C1917]/10 bg-[#F2ECE1]/70">
          <div className="ed-wrap flex flex-wrap items-center justify-between gap-4 py-4 text-xs tracking-wide text-[#3F3A33]">
            <span>One Studio in Jetpur, Gujarat · Since 1982</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1C1917]">
              <Star size={13} className="fill-[#B8860B] text-[#B8860B]" aria-hidden />
              4.8★ Google Reviews (61 Jetpur Families)
            </span>
            <span>ગુજરાતીમાં વાતચીત અને માર્ગદર્શન ઉપલબ્ધ છે</span>
          </div>
        </div>

        {/* 2. The 42-Year Trust Story */}
        <section className="ed-wrap py-20 lg:py-28">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="ed-kicker">Forty-Two Years in Jetpur</p>
              <h2 className="font-display text-3xl leading-tight text-[#1C1917] sm:text-5xl">
                Three generations of families have walked through our doors.
              </h2>
            </div>
            <div className="space-y-4 text-[15px] leading-relaxed text-[#4B463E] lg:col-span-5">
              <p>
                Parents who came to us as children now bring their own newborns here. We keep our
                sessions unhurried so elders, mothers, and little ones feel completely at ease.
              </p>
              <p>
                From gentle newborn mornings in our Jetpur studio to restoring faded family prints,
                we treat every photograph like an heirloom.
              </p>
              <div className="pt-2">
                <Link to="/about" className="ed-text-button">
                  Step inside our Jetpur studio <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Curated Photography Preview (6 real photos, asymmetric gallery rhythm) */}
        <section className="border-t border-[#1C1917]/10 bg-[#FAF7F2] py-20 lg:py-28">
          <div className="ed-wrap">
            <div className="mb-14 flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="ed-kicker">Curated Photography</p>
                <h2 className="font-display text-3xl text-[#1C1917] sm:text-5xl">
                  Frames that feel like <em>home.</em>
                </h2>
              </div>
              <Link to="/portfolios" className="ed-button outline">
                Browse all stories <ArrowRight size={16} />
              </Link>
            </div>

            <div className="grid gap-x-8 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
              {CURATED_PREVIEW.map((item, idx) => (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`group block ${idx % 3 === 1 ? "lg:translate-y-8" : ""}`}
                >
                  <figure>
                    <div
                      className={`overflow-hidden bg-[#F2ECE1] ${
                        item.tall ? "aspect-[4/5]" : "aspect-[5/4]"
                      }`}
                    >
                      <img
                        src={item.src}
                        alt={item.alt}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.02]"
                      />
                    </div>
                    <figcaption className="mt-4 space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#B8860B]">
                        {item.caption}
                      </p>
                      <p className="text-sm leading-relaxed text-[#4B463E]">{item.note}</p>
                    </figcaption>
                  </figure>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Tasteful Pathway to Heirloom Frames & Gifts (/products) */}
        <section className="bg-[#F2ECE1] py-20 lg:py-24">
          <div className="ed-wrap grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="overflow-hidden bg-[#FAF7F2] p-4 sm:p-6">
                <img
                  src="/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg"
                  alt="Handcrafted devotional temple frame from Rajmoti Studio Jetpur"
                  loading="lazy"
                  decoding="async"
                  className="mx-auto aspect-[4/5] w-full max-w-md object-contain"
                />
              </div>
            </div>
            <div className="space-y-5 lg:col-span-6">
              <p className="ed-kicker">Heirloom Frames &amp; Custom Gifts</p>
              <h2 className="font-display text-3xl text-[#1C1917] sm:text-4xl">
                Devotional frames, Swargiya restoration &amp; keepsakes.
              </h2>
              <p className="text-[15px] leading-relaxed text-[#4B463E]">
                Alongside studio photography, we craft glassless devotional frames, restore old
                Swargiya portraits with Gujarati Tithi plates, and prepare personalised gifts
                starting at ₹399.
              </p>
              <div className="flex flex-wrap items-center gap-6 pt-2">
                <Link to="/products" className="ed-button">
                  Explore Frames &amp; Gifts <ArrowRight size={16} />
                </Link>
                <Link to="/packages" className="ed-text-button">
                  View session packages <ArrowUpRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Real Social Proof & Dignified Jetpur Contact */}
        <section className="ed-wrap py-20 lg:py-28">
          <div className="grid gap-12 border-b border-[#1C1917]/10 pb-16 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-7">
              <p className="ed-kicker">A Quiet Conversation First</p>
              <h2 className="font-display text-3xl text-[#1C1917] sm:text-5xl">
                Tell us what your family is <em>celebrating.</em>
              </h2>
              <p className="max-w-xl text-[15px] leading-relaxed text-[#4B463E]">
                Whether it is a 14-day newborn, a wedding across Saurashtra, or an old photograph
                you want restored, we answer personally in English or ગુજરાતી.
              </p>
              <p className="text-xs font-medium text-[#736D62]">
                4.8★ rated by 61 families on Google Reviews · Jetpur, Gujarat
              </p>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row lg:col-span-5 lg:justify-end">
              <a
                href={whatsappLink(
                  "Hello Rajmoti Studio, I'd like to ask about a photography session in Jetpur.",
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="ed-button"
              >
                <MessageCircle size={17} aria-hidden /> WhatsApp the Studio
              </a>
              <a href={telLink(contact.phone?.trim() || undefined)} className="ed-button outline">
                <Phone size={16} aria-hidden /> +91 94290 70317
              </a>
            </div>
          </div>

          <div className="pt-14">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl text-[#1C1917]">Visit us in Jetpur</h3>
                <p className="mt-1 text-sm text-[#4B463E]">{address}</p>
                {contact.hours?.trim() && (
                  <p className="mt-1 text-xs text-[#736D62]">{contact.hours}</p>
                )}
              </div>
              <a
                className="ed-text-button"
                href={directionsLink(`${SITE.name}, ${address}`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Get directions <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
            <StudioMap />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
