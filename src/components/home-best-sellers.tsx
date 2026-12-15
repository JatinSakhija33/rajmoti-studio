import { Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";

const BEST_SELLERS = [
  {
    id: "dwarkadhish-temple-frame",
    title: "18×24 Carved Temple Frame (Canopy Lights & Brass Ghanti)",
    badge: "₹5,799 · Complete Mandir Edition",
    category: "Grand Carved Temple Frames",
    image: "/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg",
    alt: "Rajadhiraj Dwarkadhish 18x24 carved gold mandir temple frame with dual canopy spotlights and brass ghanti bells",
    to: "/products/$slug" as const,
    params: { slug: "dwarkadhish-temple-frame" },
  },
  {
    id: "jalaram-bapa-temple-frame",
    title: "Glassless Acrylic & Devotional God Frames",
    badge: "Starting at ₹399",
    category: "Devotional God & Sant Frames",
    image: "/products/temple-frames/jalaram-bapa-temple-frame.jpg".replace(
      "jalaram-bapa-temple-frame.jpg",
      "jalaram-bapa-18x24-temple-frame.jpg",
    ),
    alt: "Shree Jalaram Bapa devotional photo frame in carved gold mandir border",
    to: "/products/$slug" as const,
    params: { slug: "jalaram-bapa-temple-frame" },
  },
  {
    id: "memorial-tribute-temple-frame",
    title: "Memorial & Pitru Tribute Frames (Free Restoration)",
    badge: "Starting at ₹399",
    category: "Swargiya Tribute Frames",
    image: "/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg",
    alt: "Custom Memorial Swargiya Pitru Tribute frame with Gujarati name and Tithi plate",
    to: "/products/$slug" as const,
    params: { slug: "memorial-tribute-temple-frame" },
  },
  {
    id: "personalized-gifts",
    title: "Personalized Mugs, Keychains, Cushions & LED Lamps",
    badge: "Starting at ₹399",
    category: "Personalized Photo Gifts",
    image: "/products/mug-sample-couple.jpg",
    alt: "Personalized photo mugs, cushions, keychains and LED photo lamps by Rajmoti Studio",
    to: "/products" as const,
    params: undefined,
  },
];

export function HomeBestSellers() {
  return (
    <section className="ed-wrap ed-section" aria-labelledby="best-sellers-heading">
      <div className="ed-section-heading">
        <div>
          <p className="ed-kicker">Pan-India Bubble-Box Shipping · Jetpur Craftsmanship</p>
          <h2 id="best-sellers-heading">
            Featured Best-Sellers
            <br />
            <em>from our studio.</em>
          </h2>
        </div>
        <Link to="/products" className="ed-button outline">
          Explore all products <ArrowRight size={16} />
        </Link>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {BEST_SELLERS.map((item) => (
          <article
            key={item.id}
            className="flex flex-col overflow-hidden rounded-2xl border border-onyx/10 bg-white shadow-sm transition hover:shadow-md"
          >
            <div className="relative bg-[#f5efe4] p-3">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#203e2c] px-2.5 py-1 text-[11px] font-semibold text-white">
                <Sparkles size={11} aria-hidden /> {item.badge}
              </span>
              <img
                src={item.image}
                alt={item.alt}
                width={600}
                height={800}
                loading="lazy"
                className="mx-auto mt-2 aspect-[3/4] w-full rounded-lg object-contain"
              />
            </div>
            <div className="flex flex-1 flex-col gap-2 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                {item.category}
              </p>
              <h3 className="font-display text-lg leading-snug text-[#203e2c]">{item.title}</h3>
              {item.params ? (
                <Link
                  to="/products/$slug"
                  params={item.params}
                  className="ed-text-button mt-auto pt-2"
                >
                  Configure &amp; order <ArrowRight size={15} />
                </Link>
              ) : (
                <Link to="/products" className="ed-text-button mt-auto pt-2">
                  Browse all gifts <ArrowRight size={15} />
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
