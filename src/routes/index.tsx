import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { siteContentQuery } from "@/lib/queries";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, MapPin, Star, Truck } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { StudioMap } from "@/components/studio-map";
import { HomePhotoCarousel } from "@/components/home-photo-carousel";
import { HomeChapters } from "@/components/home-chapters";
import { HomeReelsTeaser } from "@/components/home-reels";
import { HomeBestSellers } from "@/components/home-best-sellers";
import { HomePriceGuide } from "@/components/home-price-guide";
import { HomeGoogleReviews } from "@/components/home-google-reviews";
import { HomeFaq } from "@/components/home-faq";
import { useHomeContent } from "@/components/home-content";
import { InstagramFeed, type InstagramCms } from "@/components/instagram-feed";
import { WhatsAppGlyph } from "@/components/whatsapp-glyph";
import "@/features/editorial/home-gallery.css";
import "@/features/editorial/storefront.css";
import "@/features/editorial/home-warm.css";
import { useReveal } from "@/lib/use-reveal";
import { directionsLink, SITE, waMessage, whatsappLink } from "@/lib/site";
import { searchPageHead, localBusinessJsonLd } from "@/lib/seo";
import searchPages from "@/lib/search-pages.json";
export const Route = createFileRoute("/")({
  head: () => ({
    ...searchPageHead(searchPages.home),
    scripts: [{ type: "application/ld+json", children: JSON.stringify(localBusinessJsonLd()) }],
  }),
  component: Home,
});
function Home() {
  const { data: content = {} } = useQuery(siteContentQuery);
  const copy = useHomeContent();
  const contact = (content.contact ?? {}) as { address?: string; hours?: string };
  const address = contact.address?.trim() || SITE.location;
  const instagram = (content.instagram ?? {}) as InstagramCms;
  // Use the studio-provided LightWidget ID unless Admin → Content overrides it.
  const instagramCms: InstagramCms = {
    ...instagram,
    widget_id: instagram.widget_id?.trim() || "ec17a148a96054eeb4481229ac3c734c",
    eyebrow: instagram.eyebrow || "From the studio, on Instagram",
    heading: instagram.heading || "The stories behind our frames.",
    mobile_mode: instagram.mobile_mode || "compact",
    min_height: instagram.min_height ?? 580,
  };
  const hero =
    content.hero?.published_from_admin === true
      ? (content.hero as Record<string, unknown>)
      : undefined;
  const heroText = (field: string) => {
    const value = hero?.[field];
    // Older CMS copy may still sell age or a second branch; brand rules drop it.
    if (typeof value !== "string" || /1982|junagadh|generation/i.test(value)) return "";
    return value.trim();
  };
  function heroLink(field: string, fallback: string) {
    const value = heroText(field);
    if (!value || /[\x00-\x20\\]/.test(value)) return fallback;
    const base = "https://rajmotistudio.in";
    if (value.startsWith("/") && URL.canParse(value, base) && new URL(value, base).origin === base)
      return value;
    if (/^https:\/\//i.test(value) && URL.canParse(value)) return value;
    return fallback;
  }
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const bookingLink = whatsappLink(waMessage.booking());

  return (
    <div ref={root} className="editorial home-warm">
      <SiteNav />
      <main>
        <HomePhotoCarousel content={content.hero}>
          <p className="ed-kicker">
            {heroText("eyebrow") || "Jetpur's modern photo studio & gifting lab"}
          </p>
          <h1>
            {heroText("heading") || "Photo studio in Jetpur for"} <br />
            <em>{heroText("heading_italic") || "new-gen memories."}</em>
          </h1>
          <p className="ed-copy">
            {heroText("description") ||
              "Creative newborn and maternity themes, family and wedding shoots, cinematic reels and editorial photo magazines. Plus acrylic, LED and temple frames, magic mugs and keychains shipped across India."}
          </p>
          <div className="ed-actions">
            <a
              className="ed-button warm-btn warm-btn--wa"
              href={bookingLink}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppGlyph size={17} /> {heroText("cta_primary_label") || "Book on WhatsApp"}
            </a>
            <a
              href={heroLink("cta_secondary_href", "/products")}
              className="ed-button warm-btn warm-btn--ivory"
            >
              {heroText("cta_secondary_label") || "Shop photo gifts"}{" "}
              <ArrowUpRight size={16} aria-hidden />
            </a>
          </div>
        </HomePhotoCarousel>

        <ul className="ed-wrap warm-trust" aria-label="Why families choose Rajmoti Studio">
          <li>
            <Star size={15} aria-hidden fill="currentColor" /> {copy.trust.rating}
          </li>
          <li>
            <MapPin size={15} aria-hidden /> {copy.trust.location}
          </li>
          <li>
            <Truck size={15} aria-hidden /> {copy.trust.shipping}
          </li>
        </ul>

        <HomeChapters />
        <HomeReelsTeaser />
        <HomeBestSellers />
        <HomePriceGuide />

        <section className="ed-wrap ed-section" aria-labelledby="experience-heading">
          <div className="ed-section-heading" data-reveal>
            <div>
              <h2 id="experience-heading">
                {copy.steps.heading} <em>{copy.steps.heading_italic}</em> {copy.steps.heading_end}
              </h2>
            </div>
            <p className="ed-copy narrow">{copy.steps.text}</p>
          </div>
          <div className="experience-grid" data-reveal-stagger>
            {copy.steps.items.map((step, index) => (
              <article key={index}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        <HomeGoogleReviews />
        <HomeFaq />
        <InstagramFeed cms={instagramCms} />

        <section className="ed-wrap ed-section closing-invite" data-reveal>
          <h2>{copy.visit.heading}</h2>
          <p className="ed-copy">{copy.visit.text}</p>
          <div className="ed-actions">
            <a
              className="ed-button warm-btn warm-btn--wa"
              href={bookingLink}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppGlyph size={17} /> {copy.visit.book_button}
            </a>
            <Link to="/packages" className="ed-button warm-btn warm-btn--ivory">
              {copy.visit.packages_button}
            </Link>
          </div>
        </section>
        <section className="ed-wrap pb-16 sm:pb-24">
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-onyx/10 pt-10">
            <div>
              <h2>{copy.visit.map_heading}</h2>
              <p className="ed-copy mt-3">{address}</p>
              {contact.hours?.trim() && <p className="mt-2 text-sm">{contact.hours}</p>}
            </div>
            <a className="ed-text-button" href={directionsLink(`${SITE.name}, ${address}`)}>
              {copy.visit.directions_label} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
          <StudioMap />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
