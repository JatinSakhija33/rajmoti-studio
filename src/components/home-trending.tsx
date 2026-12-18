import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

type Trend = {
  title: string;
  note: string;
  image: string;
  alt: string;
  to: "/products" | "/cinematic-reels" | "/portfolios" | "/albums";
};

/** Formats customers usually travel to Rajkot or Ahmedabad for. */
const TRENDS: Trend[] = [
  {
    title: "Real baby albums",
    note: "Swipe through Mahir's and Jeeva's albums, the kind included with our packages.",
    image: "/albums/mahir/01-small.webp",
    alt: "Opening spread of Mahir's baby photo album from Rajmoti Studio",
    to: "/albums",
  },
  {
    title: "Cinematic reels",
    note: "Short films for Instagram, edited with music and colour.",
    image: "/products/translight-sample.jpg",
    alt: "Couple under warm fairy lights, a still from a cinematic reel shoot",
    to: "/cinematic-reels",
  },
  {
    title: "Creative newborn themes",
    note: "Little Krishna, cake smash, balloons and props built in-studio.",
    image: "/portfolio/baby/9fe70fc2384d5b306ce4-medium-4ae69613274a.webp",
    alt: "Sleeping newborn baby on a soft themed studio set in Jetpur",
    to: "/portfolios",
  },
  {
    title: "Magic mugs & sequin cushions",
    note: "Photo appears when the mug warms; cushions flip to reveal.",
    image: "/products/collections/mugs-cushions.webp",
    alt: "Personalised photo mug on a warm sandstone backdrop",
    to: "/products",
  },
  {
    title: "Glassless acrylic & LED frames",
    note: "Unbreakable, frameless and lit from within.",
    image: "/products/collections/frames-clocks.webp",
    alt: "Glossy acrylic photo clock with a sunset print",
    to: "/products",
  },
  {
    title: "Spotify & photo keychains",
    note: "Scan to play your song. From small keepsakes to car charms.",
    image: "/products/collections/keychains-rakhi.webp",
    alt: "Clear acrylic photo keychain with a flower photograph",
    to: "/products",
  },
  {
    title: "18×24 carved temple frames",
    note: "Canopy spotlights and a hanging brass ghanti for your mandir.",
    image: "/products/temple-frames/jalaram-bapa-18x24-temple-frame.jpg",
    alt: "Carved temple frame with canopy lights and brass bells",
    to: "/products",
  },
];

export function HomeTrending() {
  return (
    <section className="ed-wrap ed-section warm-trending" aria-labelledby="trending-heading">
      <div className="warm-head" data-reveal>
        <h2 id="trending-heading">
          New-gen formats, made <em>here</em> in Jetpur
        </h2>
        <p className="ed-copy">
          Metro-style photo products and trending gifts you would usually order from a big city,
          designed and finished at our Jetpur studio.
        </p>
      </div>
      <ul className="warm-trending__track" data-reveal-stagger>
        {TRENDS.map((trend) => (
          <li key={trend.title}>
            <Link to={trend.to} className="warm-card">
              <span className="warm-card__media">
                <img src={trend.image} alt={trend.alt} loading="lazy" width={600} height={600} />
              </span>
              <span className="warm-card__body">
                <strong>{trend.title}</strong>
                <span>{trend.note}</span>
              </span>
              <ArrowUpRight className="warm-card__go" size={18} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
