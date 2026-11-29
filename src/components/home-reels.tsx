import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { publishedReelsQuery } from "@/lib/reels";
import { ReelCard } from "@/components/reels/reel-card";
import { studioConnected } from "@/lib/backend-mode";

/** Never display placeholder films; only actual published Rajmoti reels. */
export function HomeReels() {
  const { data: reels = [] } = useQuery({
    ...publishedReelsQuery,
    enabled: studioConnected,
  });
  const highlights = reels.filter(reel => reel.video_url && reel.poster_url).slice(0, 3);
  if (highlights.length === 0) return null;

  return (
    <section className="ed-wrap ed-section" aria-labelledby="home-reels-title">
      <div className="ed-section-heading">
        <div>
          <p className="ed-kicker">Stories in motion · Real studio work</p>
          <h2 id="home-reels-title">A moment you can <em>watch again.</em></h2>
          <p className="ed-copy">
            See our published films, find a visual style you love, and ask about creating your own.
          </p>
        </div>
        <Link to="/cinematic-reels" className="ed-text-button">
          Explore our films <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
        {highlights.map((reel) => <ReelCard key={reel.id} reel={reel} />)}
      </div>
    </section>
  );
}
