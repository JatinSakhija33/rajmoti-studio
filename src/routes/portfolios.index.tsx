import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Camera } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { recentPortfolioUploadsQuery } from "@/lib/queries";
import { publicImageTitle, variantUrl, variantSrcSet } from "@/lib/images";
import taxonomy from "@/lib/published-portfolio-taxonomy.json";
import "@/features/editorial/portfolio-refresh.css";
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

function PortfoliosIndex() {
  const { data: recent = [] } = useQuery(recentPortfolioUploadsQuery);
  return (
    <div className="editorial bg-[#FAF7F2] text-[#1C1917]">
      <header className="ed-wrap portfolio-intro">
        <div className="portfolio-intro-copy"><p className="ed-kicker">Portfolios · Jetpur Studio</p>
        <h1 className="max-w-3xl">
          Stories photographed <em>without hurry.</em>
        </h1>
        <p className="ed-copy">
          Real sessions from our Jetpur studio and across Gujarat—grouped as calm stories so you can
          feel the pace and warmth of a full shoot.
        </p><div className="portfolio-intro-actions"><a href="#portfolio-stories" className="ed-button">Explore stories <ArrowRight size={16} /></a><Link to="/packages" className="ed-button outline">Explore session prices</Link></div></div>
        <div className="portfolio-intro-photos">{taxonomy.map(category => <Link key={category.slug} to="/portfolios/$category" params={{category:category.slug}} className="portfolio-cover"><img src={category.cover} alt={`${category.name} photography by Rajmoti Studio`} className="size-full object-contain" loading="eager" decoding="async" /><span>{category.name}<ArrowRight size={15} aria-hidden="true" /></span></Link>)}</div>
      </header>

      {recent.length > 0 && <section className="ed-wrap portfolio-recent" aria-labelledby="recent-portfolio-title">
        <div className="portfolio-recent-heading"><div><p className="ed-kicker">From the studio</p><h2 id="recent-portfolio-title">Recently added</h2></div><span><Camera size={16} aria-hidden="true" /> New portfolio photographs</span></div>
        <div className="portfolio-recent-grid">{recent.filter(photo => photo.short_id).map(photo => <Link key={photo.id} to="/photo/$shortId" params={{shortId:photo.short_id}} className="portfolio-recent-photo">
          <img src={variantUrl(photo, "medium")} srcSet={variantSrcSet(photo)} sizes="(max-width:640px) 45vw, (max-width:1000px) 30vw, 22vw" alt={photo.alt_text || publicImageTitle(photo.title) || "Rajmoti Studio photograph"} loading="lazy" decoding="async" />
          <span>{publicImageTitle(photo.title) || "View photograph"} <ArrowRight size={14} /></span>
        </Link>)}</div>
      </section>}
      <div id="portfolio-stories"><PortfolioShowcase /></div>

      <section className="border-t border-[#1C1917]/10 bg-[#F2ECE1]/70 py-16 lg:py-20">
        <div className="ed-wrap flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="ed-kicker">Transparent Pricing</p>
            <h2 className="font-display text-3xl text-[#1C1917]">
              Ready to see what each session includes?
            </h2>
            <p className="text-sm text-[#4B463E]">
              Compare package prices, studio and outdoor options, edited photographs and included albums.
            </p>
          </div>
          <Link to="/packages" className="ed-button">
            View Session Packages <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
