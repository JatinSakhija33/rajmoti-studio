import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { siteContentQuery } from "@/lib/queries";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, MapPin, Star, Truck } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { PhotographyChapters } from "@/components/photography-chapters";
import { StudioMap } from "@/components/studio-map";
import { HomePhotoCarousel } from "@/components/home-photo-carousel";
import { HomePathGateway } from "@/components/home-path-gateway";
import { HomeBestSellers } from "@/components/home-best-sellers";
import { HomePortfolioMasonry } from "@/components/home-portfolio-masonry";
import { HomeGoogleReviews } from "@/components/home-google-reviews";
import { HomeQuickInquiryBar } from "@/components/home-quick-bar";
import { HomeTrending } from "@/components/home-trending";
import { HomePriceGuide } from "@/components/home-price-guide";
import { HomeFaq } from "@/components/home-faq";
import { HomeGalleryMarquee } from "@/components/home-gallery-marquee";
import { InstagramFeed, type InstagramCms } from "@/components/instagram-feed";
import { WhatsAppGlyph } from "@/components/whatsapp-glyph";
import "@/features/editorial/home-gallery.css";
import "@/features/editorial/storefront.css";
import "@/features/editorial/home-warm.css";
import { useReveal } from "@/lib/use-reveal";
import { faqJsonLd } from "@/lib/home-answers";
import { directionsLink, SITE, waMessage, whatsappLink } from "@/lib/site";
import { searchPageHead, localBusinessJsonLd } from "@/lib/seo";
import searchPages from "@/lib/search-pages.json";
export const Route = createFileRoute("/")({
  head: () => ({
    ...searchPageHead(searchPages.home),
    scripts: [
      { type: "application/ld+json", children: JSON.stringify(localBusinessJsonLd()) },
      { type: "application/ld+json", children: JSON.stringify(faqJsonLd()) },
    ],
  }),
  component: Home,
});
function Home() {
  const { data: content = {} } = useQuery(siteContentQuery);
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
    <div ref={root} className="editorial home-warm home-with-quickbar">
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
            <Star size={15} aria-hidden fill="currentColor" /> 4.8 Google rating
          </li>
          <li>
            <MapPin size={15} aria-hidden /> Studio in Jetpur, shoots across Saurashtra
          </li>
          <li>
            <Truck size={15} aria-hidden /> Gifts shipped across India
          </li>
        </ul>

        <HomePathGateway />
        <HomeTrending />
        <HomeBestSellers />
        <HomePortfolioMasonry />
        <HomePriceGuide />
        <HomeGoogleReviews />
        <PhotographyChapters showCollectionsLink />

        <section className="ed-wrap ed-section" aria-labelledby="experience-heading">
          <div className="ed-section-heading" data-reveal>
            <div>
              <h2 id="experience-heading">
                From first message to your <em>favourite</em> frame
              </h2>
            </div>
            <p className="ed-copy narrow">
              Booking takes a few WhatsApp messages. The fun part happens at the studio.
            </p>
          </div>
          <div className="experience-grid" data-reveal-stagger>
            {[
              {
                n: "01",
                title: "Say hello on WhatsApp",
                text: "Share the occasion, your date and the look you love. Send reference photos if you have them.",
              },
              {
                n: "02",
                title: "Pick your themes",
                text: "Choose sets, props, outfits and add-ons like a cinematic reel or a designer gown.",
              },
              {
                n: "03",
                title: "Shoot day",
                text: "Bright sets, playful direction and plenty of breaks for little ones.",
              },
              {
                n: "04",
                title: "Edits, prints & gifts",
                text: "Pick your favourites, then turn them into albums, magazines, frames or gifts.",
              },
            ].map((s) => (
              <article key={s.n}>
                <span>{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </article>
            ))}
          </div>
        </section>

        <HomeFaq />

        <section className="ed-wrap ed-section closing-invite" data-reveal>
          <h2>
            Ready for your <em>shoot</em>?
          </h2>
          <p className="ed-copy">
            Tell us the date and the occasion. We'll send slots, themes and prices on WhatsApp.
          </p>
          <div className="ed-actions">
            <a
              className="ed-button warm-btn warm-btn--wa"
              href={bookingLink}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppGlyph size={17} /> Book on WhatsApp
            </a>
            <Link to="/packages" className="ed-button warm-btn warm-btn--ivory">
              View packages
            </Link>
          </div>
        </section>
        <HomeGalleryMarquee />
        <InstagramFeed cms={instagramCms} />
        <section className="ed-wrap pb-16 sm:pb-24">
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-onyx/10 pt-10">
            <div>
              <h2>Visit our Jetpur studio</h2>
              <p className="ed-copy mt-3">{address}</p>
              {contact.hours?.trim() && <p className="mt-2 text-sm">{contact.hours}</p>}
            </div>
            <a className="ed-text-button" href={directionsLink(`${SITE.name}, ${address}`)}>
              Get directions <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
          <StudioMap />
        </section>
      </main>
      <SiteFooter />
      <HomeQuickInquiryBar />
    </div>
  );
}
