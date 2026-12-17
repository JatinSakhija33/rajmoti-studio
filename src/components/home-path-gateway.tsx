import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  Film,
  Gift,
  MapPin,
  Sparkles,
} from "lucide-react";

const PHOTOGRAPHY_POINTS = [
  "Weddings & Pre-Weddings",
  "Maternity & Newborn Baby",
  "Family & Studio Portraits",
  "Modelling & Commercial (Junagadh Studio)",
];

const GIFT_POINTS = [
  "18×24 Carved Temple Frames with canopy lights & brass ghanti",
  "Glassless Acrylic God Frames — unbreakable & frameless",
  "Memorial & Pitru Tribute Frames with free photo restoration",
  "Mugs, keychains, cushions, LED lamps, plaques & collages",
];

/**
 * Home hero split-path gateway: the first decision a visitor makes is
 * “photography & films” or “devotional, memorial & personalised gifts”.
 */
export function HomePathGateway() {
  return (
    <section className="ed-wrap path-gateway" aria-labelledby="path-gateway-heading">
      <div className="path-gateway__head">
        <div>
          <p className="ed-kicker">Trusted since 1982 · Jetpur &amp; Junagadh</p>
          <h2 id="path-gateway-heading">
            Two ways to bring home
            <br />
            <em>something unforgettable.</em>
          </h2>
        </div>
        <p className="ed-copy max-w-md text-sm">
          Book a photography session or film with our studio team — or order a handcrafted frame,
          devotional portrait or personalised photo gift delivered anywhere in India.
        </p>
      </div>

      <div className="path-gateway__grid">
        <article className="path-card" aria-labelledby="path-photography-title">
          <div className="path-card__media">
            <img
              src="/editorial/family-hero.webp"
              width={1536}
              height={1024}
              alt="Rajmoti Studio family photography session"
              loading="eager"
            />
            <span className="path-card__tag">
              <Camera size={13} aria-hidden /> Photography &amp; Films
            </span>
            <h3 id="path-photography-title" className="path-card__media-title">
              Photography &amp; films
              <br />
              <em>that feel like you.</em>
            </h3>
          </div>
          <div className="path-card__body">
            <p className="path-card__price">
              <MapPin size={14} aria-hidden /> Jetpur &amp; Junagadh · Studio + on-location sessions
            </p>
            <ul className="path-card__list">
              {PHOTOGRAPHY_POINTS.map((point) => (
                <li key={point}>
                  <Check size={14} aria-hidden /> {point}
                </li>
              ))}
            </ul>
            <div className="path-card__actions">
              <Link to="/portfolios" className="ed-button">
                Explore portfolios <ArrowRight size={16} aria-hidden />
              </Link>
              <Link to="/packages" className="ed-text-button">
                <Film size={15} aria-hidden /> Session packages
              </Link>
            </div>
            <p className="path-card__hint">
              Real client stories · 4.8★ rated · Guidance from pose to print
            </p>
          </div>
        </article>

        <article className="path-card" aria-labelledby="path-gifts-title">
          <div className="path-card__media">
            <img
              src="/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg"
              width={819}
              height={1024}
              alt="Rajadhiraj Dwarkadhish 18x24 carved gold mandir temple frame with canopy spotlights and brass ghanti"
              loading="eager"
            />
            <span className="path-card__tag path-card__tag--gold">
              <Sparkles size={13} aria-hidden /> Devotional · Memorial · Gifts
            </span>
            <h3 id="path-gifts-title" className="path-card__media-title">
              Frames &amp; gifts
              <br />
              <em>made to be kept.</em>
            </h3>
          </div>
          <div className="path-card__body">
            <p className="path-card__price path-card__price--gold">
              <Gift size={14} aria-hidden /> Starting at ₹399 · Pan-India bubble-box shipping
            </p>
            <ul className="path-card__list">
              {GIFT_POINTS.map((point) => (
                <li key={point}>
                  <Check size={14} aria-hidden /> {point}
                </li>
              ))}
            </ul>
            <div className="path-card__actions">
              <Link to="/products" className="ed-button">
                Shop devotional &amp; gifts <ArrowRight size={16} aria-hidden />
              </Link>
              <Link to="/products" search={{ tab: "devotional-god-sant" }} className="ed-text-button">
                <ArrowUpRight size={15} aria-hidden /> Browse all 17 deities
              </Link>
            </div>
            <p className="path-card__hint">
              Handcrafted in Jetpur · Live size &amp; finish pricing · Checkout or WhatsApp
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
