import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { giftSample } from "@/features/catalogue/GiftDiscovery";
import { minimumGiftPrice } from "@/features/catalogue/gift-pricing";
import { useProducts, type Product } from "@/features/catalogue/store";
import { useHomeContent } from "./home-content";

type Slide = {
  id: string;
  title: string;
  category: string;
  badge: string;
  note: string;
  image: string;
  alt: string;
  product: string;
  options: string;
};

function pickGift(products: Product[], category: string, pattern: RegExp) {
  const inCategory = products.filter((product) => product.category === category && product.id !== "DEVOTIONAL-FRAMES");
  return inCategory.find((product) => pattern.test(product.name)) || inCategory[0];
}

function giftImage(product: Product) {
  if (product.image && (product.image.startsWith("/products/") || product.image.startsWith("/editorial/"))) {
    return product.image.startsWith("/products/") ? product.image : "/editorial/gift-still-life.webp";
  }
  return giftSample(product.category, product.id);
}

export function HomeBestSellers() {
  const [products] = useProducts();
  const { gifts } = useHomeContent();
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const slides = useMemo<Slide[]>(() => {
    const giftDefs: { category: string; pattern: RegExp; fallbackNote: string }[] = [
      { category: "drinkware", pattern: /magic|ceramic/i, fallbackNote: "Photo mugs — ceramic, magic colour-changing & inner-colour finishes." },
      { category: "keychains", pattern: /acrylic|spotify|wooden/i, fallbackNote: "Acrylic & wooden keychains, single or double-sided, with name or QR." },
      { category: "textiles", pattern: /sequin|cushion/i, fallbackNote: "Sequin magic, fur and couple-photo cushions printed with your favourite frame." },
      { category: "led", pattern: /lamp|led/i, fallbackNote: "Engraved LED photo lamps and 3D illusion lights for anniversaries & birthdays." },
    ];
    const giftSlides: Slide[] = [];
    const seen = new Set<string>();
    for (const def of giftDefs) {
      const product = pickGift(products, def.category, def.pattern);
      if (!product || seen.has(product.id)) continue;
      seen.add(product.id);
      const minPrice = minimumGiftPrice(product);
      giftSlides.push({
        id: product.id,
        product: product.id,
        options: "",
        title: product.name,
        category: "Personalized Photo Gifts",
        badge: minPrice != null ? `Starting at ₹${minPrice.toLocaleString("en-IN")}` : "Personalized to order",
        note: `${product.description || def.fallbackNote} ${product.variants.length} options · custom text & photo upload.`,
        image: giftImage(product),
        alt: `${product.name} personalised by Rajmoti Studio`,
      });
    }
    const frames = gifts.slides.map((slide, index) => ({ ...slide, id: `${slide.product}-${index}` }));
    return [...frames, ...giftSlides].slice(0, 8);
  }, [products, gifts.slides]);

  const goTo = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track) return;
      const clamped = Math.min(slides.length - 1, Math.max(0, index));
      const child = track.children[clamped] as HTMLElement | undefined;
      if (child) {
        track.scrollTo({ left: child.offsetLeft - track.offsetLeft, behavior: "smooth" });
      }
      setActive(clamped);
    },
    [slides.length],
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const children = [...track.children] as HTMLElement[];
        let nearest = 0;
        let distance = Number.POSITIVE_INFINITY;
        children.forEach((child, index) => {
          const delta = Math.abs(child.offsetLeft - track.offsetLeft - track.scrollLeft);
          if (delta < distance) {
            distance = delta;
            nearest = index;
          }
        });
        setActive((current) => (current === nearest ? current : nearest));
      });
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      track.removeEventListener("scroll", onScroll);
    };
  }, []);

  function onTrackKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(active + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(active - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      goTo(slides.length - 1);
    }
  }

  return (
    <section className="ed-wrap ed-section" aria-labelledby="best-sellers-heading">
      <div className="ed-section-heading">
        <div>
          <p className="ed-kicker">{gifts.eyebrow}</p>
          <h2 id="best-sellers-heading">
            {gifts.heading} <em>{gifts.heading_italic}</em>
          </h2>
        </div>
        <Link to="/products" className="ed-button outline">
          {gifts.button} <ArrowRight size={16} aria-hidden />
        </Link>
      </div>

      <div
        className="bs-carousel"
        role="region"
        aria-roledescription="carousel"
        aria-label="Featured best-selling frames and personalized gifts"
      >
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">{gifts.note}</p>
          <div className="bs-carousel__toolbar">
            <span className="bs-carousel__count" aria-live="polite">
              {String(active + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
            </span>
            <button
              type="button"
              className="bs-carousel__btn"
              onClick={() => goTo(active - 1)}
              disabled={active <= 0}
              aria-label="Previous best-seller"
            >
              <ChevronLeft size={19} aria-hidden />
            </button>
            <button
              type="button"
              className="bs-carousel__btn"
              onClick={() => goTo(active + 1)}
              disabled={active >= slides.length - 1}
              aria-label="Next best-seller"
            >
              <ChevronRight size={19} aria-hidden />
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          className="bs-carousel__track"
          tabIndex={0}
          role="group"
          aria-label="Best-seller slides — use left and right arrow keys to browse"
          onKeyDown={onTrackKeyDown}
        >
          {slides.map((slide, index) => (
            <article
              key={slide.id}
              className="bs-slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${slides.length}: ${slide.title}`}
            >
              <div className="bs-slide__media">
                <span className="bs-slide__badge">
                  <Sparkles size={11} aria-hidden /> {slide.badge}
                </span>
                <img
                  src={slide.image}
                  alt={slide.alt}
                  width={600}
                  height={680}
                  loading={index < 3 ? "eager" : "lazy"}
                  draggable={false}
                />
              </div>
              <div className="bs-slide__body">
                <p className="bs-slide__cat">{slide.category}</p>
                <h3 className="bs-slide__title">{slide.title}</h3>
                <p className="bs-slide__note">{slide.note}</p>
                <Link
                  to="/products/$slug"
                  params={{ slug: slide.product }}
                  search={slide.options ? Object.fromEntries(new URLSearchParams(slide.options)) : undefined}
                  className="bs-slide__link"
                >
                  View &amp; order <ArrowRight size={14} aria-hidden />
                </Link>
              </div>
            </article>
          ))}
        </div>

        <div className="bs-carousel__dots" aria-hidden="true">
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              tabIndex={-1}
              className={`bs-carousel__dot ${index === active ? "is-active" : ""}`}
              onClick={() => goTo(index)}
              aria-label={`Go to slide ${index + 1}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
