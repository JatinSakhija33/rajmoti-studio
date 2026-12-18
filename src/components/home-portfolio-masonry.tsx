import { Link } from "@tanstack/react-router";
import { ArrowRight, Shield } from "lucide-react";
import { HOME_MASONRY_PHOTOS, type ShowcasePhoto } from "@/lib/portfolio-showcase-data";

const CATEGORY_LABEL: Record<string, string> = {
  baby: "Baby & Newborn",
  maternity: "Maternity",
  family: "Family",
};

/**
 * Curated six-image masonry preview of real studio sessions on the Home page.
 * Uses the same published studio library as /portfolios so every image is real.
 */
export function HomePortfolioMasonry() {
  return (
    <section className="ed-wrap ed-section" aria-labelledby="home-masonry-heading">
      <div className="ed-section-heading">
        <div>
          <p className="ed-kicker">Real sessions · No stock photography</p>
          <h2 id="home-masonry-heading">
            A few frames from
            <br />
            <em>our latest stories.</em>
          </h2>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <Link to="/portfolios" className="ed-button outline">
            View all portfolios <ArrowRight size={16} aria-hidden />
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Shield size={12} aria-hidden /> Client previews protected
          </span>
        </div>
      </div>

      <div className="home-masonry__grid">
        {HOME_MASONRY_PHOTOS.map((photo) => (
          <MasonryTile key={photo.id} photo={photo} />
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <p>
          Maternity, newborn, birthday sets and family portraits — photographed at our Jetpur studio
          and on location across Jetpur and nearby Saurashtra.
        </p>
        <Link to="/portfolios" className="ed-text-button">
          Explore story-driven galleries <ArrowRight size={15} aria-hidden />
        </Link>
      </div>
    </section>
  );
}

function MasonryTile({ photo }: { photo: ShowcasePhoto }) {
  return (
    <Link
      to="/portfolios"
      className="home-masonry__item"
      aria-label={`${photo.title} — ${CATEGORY_LABEL[photo.category] || "Studio photography"}`}
      onContextMenu={(event) => event.preventDefault()}
    >
      <img
        src={photo.thumb}
        alt={photo.alt}
        width={photo.width}
        height={photo.height}
        loading="lazy"
        decoding="async"
        draggable={false}
        onContextMenu={(event) => event.preventDefault()}
        style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
      />
      <span className="home-masonry__cap">
        <strong>{photo.title}</strong>
        <span>{CATEGORY_LABEL[photo.category] || "Studio"}</span>
      </span>
    </Link>
  );
}
