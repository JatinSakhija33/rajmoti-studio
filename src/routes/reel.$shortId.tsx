import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { MessageCircle, Phone } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { MobileCtaBar, MobileCtaSpacer } from "@/components/mobile-cta-bar";
import { ReelScreen } from "@/components/reels/reel-screen";
import { ReelRail, reelBookingLink } from "@/components/reels/reel-rail";
import { useReelsContent } from "@/components/home-content";
import "@/features/editorial/home-reels.css";
import { publicReelTitle, publishedReelsQuery, reelByShortIdQuery } from "@/lib/reels";
import { formatPrice, telLink, waMessage } from "@/lib/site";
import { absUrl } from "@/lib/seo";

export const Route = createFileRoute("/reel/$shortId")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(reelByShortIdQuery(params.shortId)),
      context.queryClient.ensureQueryData(publishedReelsQuery),
    ]),
  head: ({ loaderData, params }) => {
    const reel = loaderData?.[0];
    if (!reel) {
      return {
        meta: [
          { title: "Film unavailable | Rajmoti Studio" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const title = `${publicReelTitle(reel)} — Cinematic Reel | Rajmoti Studio, Jetpur`;
    const desc =
      reel.description?.slice(0, 155) ??
      "A cinematic reel filmed and edited by Rajmoti Studio in Jetpur.";
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "video.other" },
        { property: "og:url", content: absUrl(`/reel/${params.shortId}`) },
        { name: "twitter:card", content: "summary_large_image" },
        ...(reel.poster_url
          ? [
              // Uploads are stored as /media/... paths; crawlers need a full URL.
              { property: "og:image", content: new URL(reel.poster_url, absUrl("/")).href },
              { name: "twitter:image", content: new URL(reel.poster_url, absUrl("/")).href },
            ]
          : []),
      ],
      links: [{ rel: "canonical", href: absUrl(`/reel/${params.shortId}`) }],
    };
  },
  component: ReelPage,
});

function ReelPage() {
  const { shortId } = Route.useParams();
  const { data: reel } = useSuspenseQuery(reelByShortIdQuery(shortId));
  const { data: all } = useSuspenseQuery(publishedReelsQuery);
  const copy = useReelsContent();

  if (!reel) {
    return (
      <div className="bg-cream text-onyx min-h-dvh">
        <SiteNav />
        <div className="pt-40 pb-32 container-page text-center">
          <h1 className="font-display text-4xl mb-4">This film isn’t available</h1>
          <p className="text-muted-foreground mb-8">It may have been unpublished.</p>
          <Link to="/cinematic-reels" className="eyebrow border-b border-onyx/30 pb-1 hover:text-gold">
            See all cinematic reels →
          </Link>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const title = publicReelTitle(reel);
  const related = all
    .filter((r) => r.id !== reel.id && (!reel.category_id || r.category_id === reel.category_id))
    .slice(0, 6);
  const price = reel.packages?.price != null ? formatPrice(reel.packages.price, reel.packages.currency) : null;
  return (
    <div className="editorial reels-page">
      <SiteNav />
      <main className="ed-wrap pb-20">
        <section className="reel-single">
          <div className="reel-hero__media">
            <ReelScreen poster={reel.poster_url} video={reel.video_url} title={title} ratio={reel.aspect_ratio} />
          </div>
          <div>
            {reel.categories?.name && <p className="ed-kicker">{reel.categories.name}</p>}
            <h1 className="text-4xl md:text-5xl leading-tight">{title}</h1>
            {reel.description && <p className="ed-copy mt-5">{reel.description}</p>}
            {reel.packages?.name && (
              <p className="reel-price">
                {reel.packages.name}
                {price ? ` · ${price}` : ""}
              </p>
            )}
            <div className="ed-actions mt-6">
              <a className="ed-button" href={reelBookingLink(reel)} target="_blank" rel="noreferrer">
                <MessageCircle size={16} aria-hidden /> {copy.showcase.book_label}
              </a>
              <a className="ed-button outline" href={telLink()}>
                <Phone size={16} aria-hidden /> {copy.closing.call_button}
              </a>
            </div>
            <p className="mt-6">
              <Link to="/cinematic-reels" className="ed-text-button">{copy.hero.link_label}</Link>
              {reel.categories?.slug && (
                <Link to="/portfolios/$category" params={{ category: reel.categories.slug }} className="ed-text-button ml-6">
                  {reel.categories.name} photography
                </Link>
              )}
            </p>
          </div>
        </section>

        {related.length > 0 && (
          <section className="mt-20">
            <h2 className="text-2xl md:text-3xl">More like this</h2>
            <ReelRail reels={related} bookLabel={copy.showcase.book_label} />
          </section>
        )}
      </main>
      <SiteFooter />
      <MobileCtaSpacer />
      <MobileCtaBar message={waMessage.cinematic()} />
    </div>
  );
}
