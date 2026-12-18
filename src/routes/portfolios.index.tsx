import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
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
  return (
    <div className="editorial bg-[#FAF7F2] text-[#1C1917]">
      <header className="ed-wrap pb-12 pt-28 lg:pb-16 lg:pt-36">
        <p className="ed-kicker">Portfolios · Jetpur Studio</p>
        <h1 className="max-w-3xl">
          Stories photographed <em>without hurry.</em>
        </h1>
        <p className="ed-copy">
          Real sessions from our Jetpur studio and across Gujarat—grouped as calm stories so you can
          feel the pace and warmth of a full shoot.
        </p>
      </header>

      <PortfolioShowcase />

      <section className="border-t border-[#1C1917]/10 bg-[#F2ECE1]/70 py-16 lg:py-20">
        <div className="ed-wrap flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="ed-kicker">Transparent Pricing</p>
            <h2 className="font-display text-3xl text-[#1C1917]">
              Ready to see what each session includes?
            </h2>
            <p className="text-sm text-[#4B463E]">
              Compare session duration, studio vs outdoor options, and edited deliverables.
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
