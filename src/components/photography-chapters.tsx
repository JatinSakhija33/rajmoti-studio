import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { photographySessions } from "@/lib/photography-sessions";
import { publishedCategories } from "@/lib/published-portfolio";
import { categoriesQuery, siteContentQuery } from "@/lib/queries";

type Session = (typeof photographySessions)[number];

export function PhotographyChapters({ showCollectionsLink = false }: { showCollectionsLink?: boolean }) {
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: content } = useQuery(siteContentQuery);
  const defaults = (content?.category_defaults ?? {}) as Record<string, string>;

  return (
    <section className="ed-wrap ed-section" aria-labelledby="photography-chapters-title">
      <div className="ed-section-heading">
        <div>
          <p className="ed-kicker">What brings you here?</p>
          <h2 id="photography-chapters-title">Every chapter deserves a place.</h2>
        </div>
        {showCollectionsLink && (
          <Link to="/portfolios" className="ed-text-button">
            See the collections <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        )}
      </div>
      <div className="chapter-grid">
        {photographySessions.map((session, index) => {
          const category = categories.find((item) => item.slug === session.slug);
          return (
            <ChapterCard
              key={session.slug}
              session={session}
              index={index}
              selectedCover={category?.cover_image_url || (category ? defaults[session.slug] : undefined)}
            />
          );
        })}
      </div>
    </section>
  );
}

function ChapterCard({
  session,
  index,
  selectedCover,
}: {
  session: Session;
  index: number;
  selectedCover?: string;
}) {
  // Only actual studio-approved category cover assets, never synthetic examples.
  const coverSrc = selectedCover ||
    publishedCategories.find((category) => category.slug === session.slug)?.cover_image_url;

  return (
    <Link to="/portfolios/$category" params={{ category: session.slug }} className="chapter-card">
      <div className="chapter-image">
        {coverSrc ? (
          <img
            src={coverSrc}
            alt=""
            width="1200"
            height="1500"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="grid place-items-center size-full min-h-52 bg-stone-200 p-6 text-center">
            <span className="text-xs text-stone-700">Studio photographs coming soon</span>
          </div>
        )}
      </div>
      <div className="chapter-label">
        <span>{String(index + 1).padStart(2, "0")} / {session.name}</span>
        <ArrowUpRight size={17} aria-hidden="true" />
      </div>
      <h3>{session.title}</h3>
      <p>{session.caption}</p>
    </Link>
  );
}
