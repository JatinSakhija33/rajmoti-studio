import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { categoriesQuery, recentPortfolioUploadsQuery } from "@/lib/queries";
import { publicImageTitle, variantUrl, variantSrcSet } from "@/lib/images";
import "@/features/editorial/portfolio-refresh.css";
import { SessionLinks } from "@/components/landing-page";
import { PortfolioShowcase } from "@/components/portfolio-showcase";
import { absUrl, breadcrumbJsonLd } from "@/lib/seo";

const TITLE = "Photography Portfolios in Jetpur | Rajmoti Studio";
const DESC =
  "Browse Rajmoti Studio's story-driven photography portfolios — newborn baby, maternity, family, weddings and vintage photo restoration in Jetpur, Gujarat.";

export const Route = createFileRoute("/portfolios/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:url", content: absUrl("/portfolios") },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: absUrl("/portfolios") }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Portfolios", path: "/portfolios" },
          ]),
        ),
      },
    ],
  }),
  component: PortfoliosIndex,
});

/** Justified row: each card grows with its photo's shape, so nothing is cropped or letterboxed. */
function Cover({ category }: { category: { slug: string; name: string; cover_image_url?: string | null } }) {
  const [ratio, setRatio] = useState(1.5);
  const cover = category.cover_image_url?.startsWith("/demo/") ? null : category.cover_image_url;
  const measure = (img: HTMLImageElement | null) => {
    if (img?.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight);
  };
  return (
    <Link to="/portfolios/$category" params={{ category: category.slug }} className={`portfolio-cover${cover ? "" : " is-text"}`} style={{ flex: `${ratio} 1 calc(var(--cover-h) * ${ratio})` }}>
      {cover && <img ref={measure} onLoad={(e) => measure(e.currentTarget)} src={cover} alt={`${category.name} photography by Rajmoti Studio`} style={{ aspectRatio: ratio }} decoding="async" />}
      <span>{category.name}<ArrowRight size={15} aria-hidden="true" /></span>
    </Link>
  );
}

function PortfoliosIndex() {
  const { data: recent = [] } = useQuery(recentPortfolioUploadsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  return (
    <>
      <header className="pg-intro is-split">
        <div>
          <p className="ed-kicker">Portfolios · Jetpur Studio</p>
          <h1>Stories photographed <em>without hurry.</em></h1>
          <p className="ed-copy">
            Real sessions from our Jetpur studio and across Gujarat—grouped as calm stories so you can
            feel the pace and warmth of a full shoot.
          </p>
          <div className="pg-actions">
            <a href="#portfolio-stories" className="ed-button">Explore stories <ArrowRight size={16} /></a>
            <Link to="/packages" className="ed-button outline">Explore session prices</Link>
          </div>
        </div>
        <div className="portfolio-intro-photos">
          {categories.map((category) => <Cover key={category.slug} category={category} />)}
        </div>
      </header>

      <SessionLinks />

      {recent.length > 0 && <section className="photo-package-section" aria-labelledby="recent-portfolio-title">
        <div className="packages-section-heading"><div><p className="ed-kicker">From the studio</p><h2 id="recent-portfolio-title">Recently added</h2></div></div>
        <div className="portfolio-recent-grid">{recent.filter(photo => photo.short_id).map(photo => <Link key={photo.id} to="/photo/$shortId" params={{shortId:photo.short_id}} className="portfolio-recent-photo">
          <img src={variantUrl(photo, "medium")} srcSet={variantSrcSet(photo)} sizes="(max-width:640px) 45vw, (max-width:1000px) 30vw, 22vw" alt={photo.alt_text || publicImageTitle(photo.title) || "Rajmoti Studio photograph"} width={photo.width ?? 3} height={photo.height ?? 2} loading="lazy" decoding="async" />
          <span>{publicImageTitle(photo.title) || "View photograph"} <ArrowRight size={14} /></span>
        </Link>)}</div>
      </section>}
      <div id="portfolio-stories" className="photo-package-section"><PortfolioShowcase /></div>

      <section className="photo-package-section pg-band">
        <div>
          <h2>Ready to see what each session includes?</h2>
          <p>Compare package prices, studio and outdoor options, edited photographs and included albums.</p>
        </div>
        <Link to="/packages" className="ed-button outline">View Session Packages <ArrowRight size={16} /></Link>
      </section>
    </>
  );
}
