import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ArrowUpRight, Star } from "lucide-react";
import { testimonialsQuery } from "@/lib/queries";

const GOOGLE_REVIEWS_URL =
  "https://www.google.com/maps/search/?api=1&query=Rajmoti+Studio+Jetpur+Google+reviews";
const RATING = 4.8;
/**
 * The testimonials table currently holds entries that cannot be traced to
 * Google (checked 2026-12-17). Cards stay hidden until the owner confirms
 * every featured row is copied from a real Google review, then flip this on.
 */
const SHOW_REVIEW_CARDS = false;

/**
 * Google rating badge plus review cards. Card text comes only from the
 * `testimonials` table (Admin → featured reviews), copied from real Google
 * reviews by the studio. No quote is written here. With no featured reviews
 * the section still shows the published 4.8 rating and a link to Google.
 */
export function HomeGoogleReviews() {
  const { data: rows = [] } = useQuery({ ...testimonialsQuery, enabled: SHOW_REVIEW_CARDS });
  const reviews = SHOW_REVIEW_CARDS ? rows : [];
  const track = useRef<HTMLUListElement>(null);

  const scrollBy = (direction: 1 | -1) => {
    const list = track.current;
    if (!list) return;
    const card = list.querySelector("li");
    list.scrollBy({ left: direction * ((card?.clientWidth ?? 320) + 20), behavior: "smooth" });
  };

  return (
    <section className="ed-wrap ed-section warm-reviews" aria-labelledby="reviews-heading">
      <div className="warm-reviews__head">
        <div className="warm-head" data-reveal>
          <h2 id="reviews-heading">
            What do Jetpur families say about <em>us</em>?
          </h2>
          <p className="warm-answer">
            Rajmoti Studio holds a 4.8 out of 5 star rating on Google from parents, couples and gift
            buyers who booked shoots and ordered gifts at our Jetpur studio. Tap the rating to read
            every review on Google Maps, or leave your own after your session or order.
          </p>
        </div>
        <a
          className="warm-rating"
          href={GOOGLE_REVIEWS_URL}
          target="_blank"
          rel="noreferrer"
          data-reveal
          aria-label="Rated 4.8 out of 5 on Google. Read all reviews on Google Maps"
        >
          <span className="warm-rating__number">{RATING.toFixed(1)}</span>
          <span className="warm-rating__stars" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((index) => (
              <span
                key={index}
                className="warm-star"
                style={{
                  ["--fill" as string]: `${Math.max(0, Math.min(1, RATING - index)) * 100}%`,
                }}
              >
                <Star size={22} />
                <Star size={22} fill="currentColor" className="warm-star__on" />
              </span>
            ))}
          </span>
          <span className="warm-rating__meta">
            Google rating <ArrowUpRight size={14} aria-hidden />
          </span>
        </a>
      </div>

      {reviews.length > 0 && (
        <>
          <ul className="warm-reviews__track" ref={track} data-reveal-stagger>
            {reviews.slice(0, 8).map((review) => (
              <ReviewCard
                key={review.id}
                author={review.author}
                role={review.role}
                rating={review.rating}
                content={review.content}
              />
            ))}
          </ul>
          {reviews.length > 1 && (
            <div className="warm-reviews__controls">
              <button type="button" onClick={() => scrollBy(-1)} aria-label="Previous reviews">
                <ArrowLeft size={18} aria-hidden />
              </button>
              <button type="button" onClick={() => scrollBy(1)} aria-label="Next reviews">
                <ArrowRight size={18} aria-hidden />
              </button>
            </div>
          )}
        </>
      )}

      <div className="ed-actions warm-reviews__links">
        <a
          className="ed-button warm-btn warm-btn--ivory"
          href={GOOGLE_REVIEWS_URL}
          target="_blank"
          rel="noreferrer"
        >
          Read all reviews on Google
        </a>
      </div>
    </section>
  );
}

function ReviewCard({
  author,
  role,
  rating,
  content,
}: {
  author: string;
  role: string | null;
  rating: number | null;
  content: string;
}) {
  const [open, setOpen] = useState(false);
  const long = content.length > 220;
  const stars = Math.max(0, Math.min(5, Math.round(rating ?? 5)));
  return (
    <li className="warm-review">
      <span className="warm-review__stars" aria-label={`${stars} out of 5 stars`}>
        {[0, 1, 2, 3, 4].map((index) => (
          <Star key={index} size={15} aria-hidden fill={index < stars ? "currentColor" : "none"} />
        ))}
      </span>
      <blockquote className={open || !long ? "" : "is-clamped"}>
        <p>{content}</p>
      </blockquote>
      {long && (
        <button
          type="button"
          className="warm-review__more"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Show less" : "Read full review"}
        </button>
      )}
      <p className="warm-review__author">
        <span aria-hidden="true">{author.trim().charAt(0).toUpperCase()}</span>
        <strong>{author}</strong>
        {role && <small>{role}</small>}
      </p>
    </li>
  );
}
