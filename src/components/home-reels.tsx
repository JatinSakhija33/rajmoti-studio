import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { cinematicPackagesQuery, publicReelTitle, publishedReelsQuery } from "@/lib/reels";
import { formatPrice } from "@/lib/site";
import { useHomeContent, useReelsContent } from "./home-content";
import "@/features/editorial/home-reels.css";

/** Home-page doorway to /cinematic-reels. Posters only: no video on the home page. */
export function HomeReelsTeaser() {
  const copy = useHomeContent().reel_teaser;
  const { hero } = useReelsContent();
  const { data: reels = [] } = useQuery(publishedReelsQuery);
  const { data: packages = [] } = useQuery(cinematicPackagesQuery);
  const posters = reels.flatMap((reel) =>
    reel.poster_url ? [{ image: reel.poster_url, alt: publicReelTitle(reel) }] : [],
  );
  const frames = (posters.length ? posters : hero.stills).slice(0, 3);
  const priced = packages.filter((item) => item.price != null);
  const from = priced.length
    ? formatPrice(Math.min(...priced.map((item) => item.price as number)), priced[0].currency)
    : null;

  return (
    <section className="ed-wrap ed-section reel-teaser" aria-labelledby="reel-teaser-heading">
      <div data-reveal>
        <h2 id="reel-teaser-heading">
          {copy.heading} <em>{copy.heading_italic}</em>
        </h2>
        <p className="ed-copy">{copy.text}</p>
        {from && <p className="reel-price">Reel packages from {from}</p>}
        <Link to="/cinematic-reels" className="ed-button">
          {copy.button} <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
      <div className="reel-stills" data-reveal-stagger>
        {frames.map((frame) => (
          <img key={frame.image} src={frame.image} alt={frame.alt} loading="lazy" decoding="async" />
        ))}
      </div>
    </section>
  );
}
