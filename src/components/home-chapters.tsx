import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { variantSrcSet, variantUrl } from "@/lib/images";
import { studioConnected } from "@/lib/backend-mode";
import { publishedCategories } from "@/lib/published-portfolio";
import { categoriesQuery, photographyCoverQuery, siteContentQuery } from "@/lib/queries";
import { useHomeContent } from "./home-content";

// The shipped baby/family covers are landscape; these upright shots fill a 4:5 card without cropping faces.
const UPRIGHT: Record<string, string> = {
  baby: "/portfolio/baby/06482d13d24b28b6e488-medium-bf9421038c7d.webp",
  family: "/portfolio/family/a9c03d4682cf0ea51fcf-medium-88b8452f3558.webp",
};

type Session = { slug: string; name: string; title: string; caption: string };

export function HomeChapters() {
  const { chapters } = useHomeContent();
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: content } = useQuery(siteContentQuery);
  const defaults = (content?.category_defaults ?? {}) as Record<string, string>;

  return (
    <section className="ed-wrap ed-section" aria-labelledby="photography-chapters-title">
      <div className="ed-section-heading" data-reveal>
        <div>
          <p className="ed-kicker">{chapters.eyebrow}</p>
          <h2 id="photography-chapters-title">{chapters.heading}</h2>
        </div>
        <Link to="/portfolios" className="ed-text-button">
          {chapters.link_label} <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
      <div className="chapter-grid" data-reveal-stagger>
        {chapters.items.map((session, index) => {
          const category = categories.find((item) => item.slug === session.slug);
          return (
            <ChapterCard
              key={session.slug + index}
              session={session}
              index={index}
              categoryId={category?.id}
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
  categoryId,
  selectedCover,
}: {
  session: Session;
  index: number;
  categoryId?: string;
  selectedCover?: string;
}) {
  const { data: photograph } = useQuery({
    ...photographyCoverQuery(categoryId ?? ""),
    enabled: Boolean(categoryId && !selectedCover),
  });
  const familyConcept = session.slug === "family";
  const bundledCover = !studioConnected
    ? publishedCategories.find((category) => category.slug === session.slug)?.cover_image_url
    : undefined;
  const fallback = familyConcept
    ? "/editorial/family-hero.webp"
    : session.slug === "wedding" ? "/products/frame-sample-wedding.jpg" : `/demo/${session.slug}-1.svg`;
  const galleryCover = photograph ? variantUrl({
    ...photograph,
    image_url: photograph.thumbnail_url || photograph.image_url,
  }, "medium") : undefined;
  const srcSet = !selectedCover && photograph
    ? variantSrcSet(photograph, ["thumbnail", "medium"])
    : undefined;
  const shippedCover = publishedCategories.find((category) => category.slug === session.slug)?.cover_image_url;
  const chosenCover = selectedCover !== shippedCover ? selectedCover : undefined;
  const coverSrc = chosenCover || UPRIGHT[session.slug] || selectedCover || galleryCover || bundledCover || fallback;

  return (
    <Link to="/portfolios/$category" params={{ category: session.slug }} className="chapter-card">
      <div className="chapter-image">
        <img
          src={coverSrc}
          srcSet={UPRIGHT[session.slug] ? undefined : srcSet}
          sizes={srcSet ? "(max-width: 850px) 50vw, 25vw" : undefined}
          alt=""
          width="1200"
          height="1500"
          loading="lazy"
          decoding="async"
        />
        {!selectedCover && !galleryCover && !bundledCover && session.slug !== "wedding" && (
          <span>{familyConcept ? "Concept image" : "Photography pending"}</span>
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
