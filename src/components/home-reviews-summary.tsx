import { ArrowUpRight, CheckCircle2, MapPin, MessageCircle, Star } from "lucide-react";
import { whatsappLink } from "@/lib/site";

const GOOGLE_REVIEWS_URL =
  "https://www.google.com/maps/search/?api=1&query=Rajmoti+Studio+Jetpur+Google+reviews";

const HIGHLIGHTS = [
  "Warm, patient direction for babies & families",
  "Wedding & pre-wedding coverage across Saurashtra",
  "Fast old-photo restoration & memorial frames",
  "Personalised photo gifts delivered across India",
];

/**
 * Google Reviews summary — rating figures are the studio's published rating
 * (4.8★, Jetpur & Junagadh). No testimonial quotes are invented.
 */
export function HomeReviewsSummary() {
  return (
    <section className="ed-wrap ed-section" aria-labelledby="reviews-summary-heading">
      <div className="reviews-summary">
        <div>
          <p className="ed-kicker flex items-center gap-2">
            <Star size={13} aria-hidden className="text-[#d99a1f]" /> Google Reviews · Jetpur &amp; Junagadh
          </p>
          <h2 id="reviews-summary-heading" className="sr-only">
            Google reviews summary
          </h2>
          <div className="reviews-summary__score mt-3">
            <span className="reviews-summary__number">4.8</span>
            <div>
              <div className="reviews-summary__stars" aria-label="Rated 4.8 out of 5 stars">
                {[0, 1, 2, 3, 4].map((index) => (
                  <Star key={index} size={20} aria-hidden fill={index < 4 ? "currentColor" : "none"} />
                ))}
              </div>
              <p className="reviews-summary__meta">
                Rated 4.8 out of 5 by families, couples and gift buyers
              </p>
            </div>
          </div>
          <div className="reviews-summary__cities">
            <span className="reviews-summary__city">
              <MapPin size={12} aria-hidden /> Jetpur · 4.8★
            </span>
            <span className="reviews-summary__city">
              <MapPin size={12} aria-hidden /> Junagadh · 4.8★
            </span>
          </div>
        </div>
        <div>
          <p className="text-sm leading-relaxed text-[#45413a]">
            Three generations of families have trusted Rajmoti Studio since 1982 — for newborn and
            maternity sessions, weddings, family portraits, old-photo restoration and handcrafted
            devotional frames. Here is what visitors mention most in their Google reviews:
          </p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-2 text-[12.5px] leading-snug text-[#45413a]">
                <CheckCircle2 size={14} aria-hidden className="mt-0.5 shrink-0 text-[#8b6d3f]" />
                {item}
              </li>
            ))}
          </ul>
          <div className="reviews-summary__actions">
            <a
              href={GOOGLE_REVIEWS_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203e2c] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#183022]"
            >
              Read reviews on Google <ArrowUpRight size={14} aria-hidden />
            </a>
            <a
              href={whatsappLink(
                "Hello Rajmoti Studio, I saw your Google rating (4.8★) and would like to enquire about a session or custom frame.",
              )}
              target="_blank"
              rel="noreferrer"
              className="ed-text-button text-xs"
            >
              <MessageCircle size={14} aria-hidden /> Ask a question on WhatsApp
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
