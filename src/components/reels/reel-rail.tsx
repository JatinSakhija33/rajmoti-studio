import { useRef } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { publicReelTitle, type Reel } from "@/lib/reels";
import { waMessage, whatsappLink } from "@/lib/site";
import { absUrl } from "@/lib/seo";
import { formatPrice } from "@/lib/site";
import { ReelScreen } from "./reel-screen";

export function reelBookingLink(reel: Reel) {
  return whatsappLink(
    waMessage.reel({
      title: publicReelTitle(reel),
      category: reel.categories?.name,
      reelUrl: absUrl(`/reel/${reel.short_id}`),
      packageName: reel.packages?.name,
      price: reel.packages?.price != null ? formatPrice(reel.packages.price, reel.packages.currency) : null,
    }),
  );
}

/** Swipeable row of vertical films (native scroll snap; arrows for mouse and keyboard). */
export function ReelRail({ reels, bookLabel }: { reels: Reel[]; bookLabel: string }) {
  const track = useRef<HTMLUListElement>(null);
  const move = (direction: 1 | -1) => {
    const list = track.current;
    const card = list?.querySelector("li");
    list?.scrollBy({ left: direction * ((card?.clientWidth ?? 280) + 16), behavior: "smooth" });
  };
  return (
    <div className="reel-rail">
      <ul ref={track}>
        {reels.map((reel) => (
          <li key={reel.id}>
            <ReelScreen
              poster={reel.poster_url}
              video={reel.video_url}
              title={publicReelTitle(reel)}
              ratio={reel.aspect_ratio}
            />
            <h3>
              <Link to="/reel/$shortId" params={{ shortId: reel.short_id }}>
                {publicReelTitle(reel)}
              </Link>
            </h3>
            <a className="ed-text-button" href={reelBookingLink(reel)} target="_blank" rel="noreferrer">
              {bookLabel} <ArrowRight size={14} aria-hidden />
            </a>
          </li>
        ))}
      </ul>
      {reels.length > 1 && (
        <div className="reel-rail__controls">
          <button type="button" onClick={() => move(-1)} aria-label="Previous films">
            <ArrowLeft size={18} aria-hidden />
          </button>
          <button type="button" onClick={() => move(1)} aria-label="Next films">
            <ArrowRight size={18} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
