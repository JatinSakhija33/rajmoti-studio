import { useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, Check, Phone } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { MobileCtaBar, MobileCtaSpacer } from "@/components/mobile-cta-bar";
import { WhatsAppGlyph } from "@/components/whatsapp-glyph";
import { ReelScreen } from "@/components/reels/reel-screen";
import { ReelRail, reelBookingLink } from "@/components/reels/reel-rail";
import { useReelsContent } from "@/components/home-content";
import { cinematicPackagesQuery, publicReelTitle, publishedReelsQuery } from "@/lib/reels";
import { useSessionCatalogue, type SessionPackage } from "@/lib/session-catalogue";
import base from "@/lib/session-packages.json";
import { formatPrice, telLink, waMessage, whatsappLink } from "@/lib/site";
import { absUrl, breadcrumbJsonLd, serviceJsonLd } from "@/lib/seo";
import { useReveal } from "@/lib/use-reveal";
import "@/features/editorial/home-reels.css";

const TITLE = "Cinematic Reels & Video Shoots in Jetpur | Rajmoti Studio";
const DESC =
  "Cinematic reels by Rajmoti Studio, Jetpur — directed, filmed and edited to music. See reel packages and book on WhatsApp.";

export const Route = createFileRoute("/cinematic-reels")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:url", content: absUrl("/cinematic-reels") },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: absUrl("/cinematic-reels") }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(
          serviceJsonLd({ name: "Cinematic Reels & Video Shoots", description: DESC, path: "/cinematic-reels" }),
        ),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify(
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Cinematic Reels", path: "/cinematic-reels" },
          ]),
        ),
      },
    ],
  }),
  component: CinematicReelsPage,
});

// Used only if the packages table is unreachable or has no reel packages.
const REEL_SESSION_IDS = base.filter((item) => item.features.includes("Cinematic reel")).map((item) => item.id);
const asReelPackage = (item: SessionPackage) => ({
  id: item.id,
  name: item.name,
  price: item.price,
  currency: "INR",
  description: item.description ?? null,
  duration: null,
  features: item.features,
});

function CinematicReelsPage() {
  const copy = useReelsContent();
  const { data: reels = [] } = useQuery(publishedReelsQuery);
  const packagesResult = useQuery(cinematicPackagesQuery);
  const sessions = useSessionCatalogue();
  const packages = packagesResult.data?.length
    ? packagesResult.data.map((item) => ({ ...item, features: (item.package_features ?? []).map((f) => f.label) }))
    : packagesResult.isPending
      ? []
      : sessions.filter((item) => REEL_SESSION_IDS.includes(item.id)).map(asReelPackage);
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);

  const featured = reels.find((reel) => reel.featured) ?? reels[0];
  const others = reels.filter((reel) => reel.id !== featured?.id);
  const prices = packages.flatMap((item) => (item.price != null ? [item.price] : []));
  const bookingLink = whatsappLink(waMessage.cinematic());

  return (
    <div ref={root} className="editorial reels-page">
      <SiteNav />
      <main className="ed-wrap">
        <header className="reel-hero">
          <div>
            <p className="ed-kicker">{copy.hero.kicker}</p>
            <h1>
              {copy.hero.heading} <em>{copy.hero.heading_italic}</em>
            </h1>
            <p className="ed-copy">{copy.hero.text}</p>
            {prices.length > 0 && <p className="reel-price">From {formatPrice(Math.min(...prices))}</p>}
            <div className="ed-actions">
              <a className="ed-button" href={featured ? reelBookingLink(featured) : bookingLink} target="_blank" rel="noreferrer">
                <WhatsAppGlyph size={17} /> {copy.hero.button}
              </a>
              <a className="ed-button outline" href="#reel-packages">
                {copy.hero.link_label} <ArrowDown size={16} aria-hidden />
              </a>
            </div>
          </div>
          {featured ? (
            <div className="reel-hero__media">
              <ReelScreen
                poster={featured.poster_url}
                video={featured.video_url}
                title={publicReelTitle(featured)}
                ratio={featured.aspect_ratio}
              />
            </div>
          ) : (
            <figure className="reel-hero__media reel-stills">
              {copy.hero.stills.slice(0, 3).map((still) => (
                <img key={still.image} src={still.image} alt={still.alt} decoding="async" />
              ))}
              <figcaption>{copy.hero.stills_caption}</figcaption>
            </figure>
          )}
        </header>

        <div className={"reel-layout" + (others.length ? " has-films" : "")}>
          {others.length > 0 && (
            <section aria-labelledby="reel-films-heading" className="reel-rail">
              <h2 id="reel-films-heading">
                {copy.showcase.heading} <em>{copy.showcase.heading_italic}</em>
              </h2>
              <p className="ed-copy">{copy.showcase.text}</p>
              <ReelRail reels={others} bookLabel={copy.showcase.book_label} />
            </section>
          )}
          <section id="reel-packages" className="reel-packages" aria-labelledby="reel-packages-heading">
            <h2 id="reel-packages-heading">{copy.packages.heading}</h2>
            <div className="reel-packages__grid">
              {packages.map((item) => {
                const price = item.price != null ? formatPrice(item.price, item.currency) : null;
                return (
                  <article key={item.id} className="reel-package">
                    <h3>{item.name}</h3>
                    {price && <strong>{price}</strong>}
                    {item.description && <p>{item.description}</p>}
                    {item.duration && <p>{item.duration}</p>}
                    {item.features.length > 0 && (
                      <ul>
                        {item.features.map((feature) => (
                          <li key={feature}>
                            <Check size={15} aria-hidden /> {feature}
                          </li>
                        ))}
                      </ul>
                    )}
                    <a
                      className="ed-button"
                      target="_blank"
                      rel="noreferrer"
                      href={whatsappLink(waMessage.reelPackage({ packageName: item.name, price: price ?? "price on request" }))}
                    >
                      <WhatsAppGlyph size={16} /> {copy.packages.book_button}
                    </a>
                  </article>
                );
              })}
              <article className="reel-package">
                <h3>{copy.packages.ask_title}</h3>
                <p>{copy.packages.ask_text}</p>
                <a className="ed-button outline" href={bookingLink} target="_blank" rel="noreferrer">
                  <WhatsAppGlyph size={16} /> {copy.packages.book_button}
                </a>
              </article>
            </div>
          </section>
        </div>

        <section className="reel-steps" aria-labelledby="reel-steps-heading">
          <h2 id="reel-steps-heading">{copy.steps.heading}</h2>
          <ol data-reveal-stagger>
            {copy.steps.items.map((step, index) => (
              <li key={index}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="reel-closing" data-reveal>
          <h2>
            {copy.closing.heading} <em>{copy.closing.heading_italic}</em>
          </h2>
          <p>{copy.closing.text}</p>
          <div className="ed-actions">
            <a className="ed-button" href={bookingLink} target="_blank" rel="noreferrer">
              <WhatsAppGlyph size={17} /> {copy.closing.button}
            </a>
            <a className="ed-button outline" href={telLink()}>
              <Phone size={16} aria-hidden /> {copy.closing.call_button}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
      <MobileCtaSpacer />
      <MobileCtaBar message={waMessage.cinematic()} />
    </div>
  );
}
