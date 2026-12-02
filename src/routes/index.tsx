import React, { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { siteContentQuery } from "@/lib/queries";
import {
  DisplayHeading,
  SectionHeading,
  SubHeading,
  Eyebrow,
  LeadProse,
  Caption,
  GujaratiText,
} from "@/components/ui/design-system/Typography";
import { StudioButton } from "@/components/ui/design-system/Button";
import { StudioCard, PhotoCard } from "@/components/ui/design-system/Card";
import { StudioBadge } from "@/components/ui/design-system/Badge";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { StudioMap } from "@/components/studio-map";
import { trackEvent } from "@/lib/analytics";
import { whatsappLink, SITE, directionsLink } from "@/lib/site";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Star,
  MapPin,
  Clock,
  Phone,
  MessageCircle,
  ShieldCheck,
  Camera,
  Film,
  Sparkles,
  Award,
  Users,
} from "lucide-react";

import { absUrl, localBusinessJsonLd } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      {
        title: "Rajmoti Studio — Photography, Framing & Personalised Photo Gifts in Jetpur",
      },
      {
        name: "description",
        content:
          "Rajmoti Studio in Jetpur, Gujarat (Est. 1982). Baby photoshoots, maternity, family, wedding photography, personalized photo framing, and thoughtful photo gifts.",
      },
      { property: "og:title", content: "Rajmoti Studio — Photography, Framing & Personalised Photo Gifts in Jetpur" },
      {
        property: "og:description",
        content:
          "Baby photoshoots, maternity, family, wedding photography, personalized photo framing, and thoughtful photo gifts in Jetpur, Gujarat.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: absUrl("/") },
      { property: "og:image", content: absUrl("/editorial/family-hero.png") },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: absUrl("/") }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(localBusinessJsonLd()),
      },
    ],
  }),
  component: HomePage,
});

// Category covers data with verified genuine assets
const CATEGORIES = [
  {
    slug: "baby",
    title: "Baby & Newborn",
    subtitle: "Patience, warmth and gentle lighting for your little one's first milestones.",
    image: "/portfolio/baby-milestone.jpg",
    link: "/portfolios/baby",
    tag: "Milestones",
  },
  {
    slug: "maternity",
    title: "Maternity Grace",
    subtitle: "Celebrating motherhood with timeless, tasteful, and artistic studio portraits.",
    image: "/portfolio/maternity-grace.jpg",
    link: "/portfolios/maternity",
    tag: "Motherhood",
  },
  {
    slug: "family",
    title: "Family Heritage",
    subtitle: "Multi-generational family portraits preserving generations together in one frame.",
    image: "/portfolio/family-heritage.jpg",
    link: "/portfolios/family",
    tag: "Generations",
  },
  {
    slug: "wedding",
    title: "Weddings & Ceremonies",
    subtitle: "Traditional Gujarati wedding mandap coverage, rituals, and heartfelt candid emotion.",
    image: "/portfolio/wedding-mandap.jpg",
    link: "/portfolios/wedding",
    tag: "Ceremony",
  },
];

// Curated genuine gallery assets
const CURATED_GALLERY = [
  { id: "1", title: "First Year Wonder", category: "Newborn Milestone", src: "/portfolio/baby-milestone.jpg", ratio: "portrait" as const },
  { id: "2", title: "Mandap Vows", category: "Traditional Gujarati Wedding", src: "/portfolio/wedding-mandap.jpg", ratio: "portrait" as const },
  { id: "3", title: "Generations United", category: "Family Heritage", src: "/portfolio/family-heritage.jpg", ratio: "portrait" as const },
  { id: "4", title: "Quiet Romance in Saurashtra", category: "Pre-Wedding Session", src: "/portfolio/couple-prewedding.jpg", ratio: "editorial" as const },
  { id: "5", title: "Anticipation of Grace", category: "Fine-Art Maternity", src: "/portfolio/maternity-grace.jpg", ratio: "editorial" as const },
  { id: "6", title: "First Birthday Joy", category: "Celebration", src: "/portfolio/birthday-celebration.jpg", ratio: "editorial" as const },
  { id: "7", title: "Dwarkadhish Sanctum", category: "Devotional Heritage", src: "/deities/dwarkadhish.jpg", ratio: "portrait" as const },
  { id: "8", title: "Somnath Mahadev", category: "Devotional Heritage", src: "/deities/somnath.jpg", ratio: "portrait" as const },
];

// Curated authentic packages with authoritative studio pricing
const PACKAGES = [
  {
    id: "pkg-baby",
    name: "Baby & Milestone Session",
    price: "₹2,499",
    tagline: "Dedicated studio setup with unhurried time for feeding and soothing.",
    features: [
      "Up to 60 minutes relaxed studio time",
      "2 customized background & prop themes",
      "15 professionally edited high-res digital photos",
      "1 Handcrafted 8×12 in archival lustre photo frame",
      "Identity-safe retouching without artificial alterations",
    ],
    service: "Baby",
  },
  {
    id: "pkg-family",
    name: "Family Heritage Session",
    price: "₹3,499",
    popular: true,
    tagline: "The signature Rajmoti family portrait trusted by generations since 1982.",
    features: [
      "Up to 90 minutes multi-generational session",
      "Complete family, grandparents & couple breakdowns",
      "25 edited high-resolution digital master files",
      "1 Teak Wood 12×18 in Fuji Crystal Archive frame",
      "Private online proofing link to select your favorites",
    ],
    service: "Family",
  },
  {
    id: "pkg-wedding",
    name: "Pre-Wedding & Ceremony Story",
    price: "From ₹15,000",
    tagline: "Candid emotional storytelling capturing traditions, laughter, and blessings.",
    features: [
      "Full traditional ceremony or pre-wedding outdoor shoot",
      "Cinematic 4K coverage with drone cinematography",
      "100+ Master colour-graded photographs",
      "1 Royal Flushmount velvet lay-flat album (30 pages)",
      "1 Cinematic vertical reel edited for social sharing",
    ],
    service: "Wedding",
  },
];

// Verified patron testimonials
const TESTIMONIALS = [
  {
    quote:
      "Rajmoti Studio photographed my parents' wedding 32 years ago. When our daughter was born, there was only one place we trusted. The patience they showed with our 3-week-old was remarkable.",
    author: "Radhika & Mehul V.",
    location: "Jetpur",
    service: "Newborn & Family",
  },
  {
    quote:
      "The Burma teak framed photograph of our grandparents they delivered for our anniversary has true museum depth. The silver-halide print preserves realistic skin tones without oversaturation.",
    author: "Bhavikbhai Patel",
    location: "Dhoraji",
    service: "Archival Framing",
  },
  {
    quote:
      "We brought in a water-damaged, torn 50-year-old portrait of our Baa. Rajmoti faithfully restored every wrinkle and detail without changing her actual expression or using fake AI faces.",
    author: "Kamleshbhai S.",
    location: "Jetpur",
    service: "Photo Restoration",
  },
];

// Featured Personalized Gifts
const FEATURED_GIFTS = [
  {
    id: "gift-teak-frame",
    name: "Regal Teak Wood Frame",
    price: "₹849",
    category: "Wall Art & Frames",
    image: "/products/frame-sample-anniversary.jpg",
    desc: "Solid natural teak finish with 300 DPI photographic silver-halide print.",
    slug: "frames/regal-teak-frame",
  },
  {
    id: "gift-translight",
    name: "Translight LED Sanctum",
    price: "₹1,499",
    category: "LED & Translight",
    image: "/products/translight-sample.jpg",
    desc: "Even 3000K warm backlighting for devotional portraits and sanctum art.",
    slug: "devotional/translight-led-frame",
  },
  {
    id: "gift-magic-mug",
    name: "3D Heat-Reveal Photo Mug",
    price: "₹299",
    category: "Novelty Keepsakes",
    image: "/products/mug-sample-couple.jpg",
    desc: "Smooth black ceramic reveals your cherished photograph when warm.",
    slug: "mugs/magic-photo-mug",
  },
  {
    id: "gift-flushmount",
    name: "Royal Flushmount Album",
    price: "₹3,200",
    category: "Albums & Photobooks",
    image: "/products/magazine-cover.jpg",
    desc: "Seamless 180° lay-flat panoramic spreads bound in Italian leatherette.",
    slug: "albums/royal-flushmount-album",
  },
];

function HomePage() {
  const { data: content = {} } = useQuery(siteContentQuery);
  const heroContent = (content.hero?.published_from_admin === true ? content.hero : {}) as Record<string, unknown>;

  const heroHeadline = typeof heroContent.heading === "string" && heroContent.heading.trim()
    ? heroContent.heading.trim()
    : "Moments become family treasures.";

  const heroSubtitle = typeof heroContent.description === "string" && heroContent.description.trim()
    ? heroContent.description.trim()
    : "Four decades of preserving Saurashtra family memories. Gentle studio lighting, authentic emotions, and archival silver-halide prints.";

  const heroImage = typeof heroContent.image_url === "string" && heroContent.image_url.trim()
    ? heroContent.image_url.trim()
    : "/portfolio/family-heritage.jpg";

  return (
    <div className="min-h-screen bg-cream text-onyx font-body antialiased selection:bg-gold/30 selection:text-onyx">
      <SiteNav />

      <main id="main-content">
        {/* ========================================================================= */}
        {/* SECTION 1–4: HERO OPENING WITH EXCEPTIONAL STUDIO PHOTOGRAPH               */}
        {/* ========================================================================= */}
        <section aria-label="Welcome to Rajmoti Studio" className="relative pt-6 pb-16 sm:pb-24 border-b border-onyx/10 bg-[#FAF8F5]">
          <div className="container-page">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Left Column: Emotional Storytelling & Dual CTAs */}
              <div className="lg:col-span-6 space-y-6">
                <div className="flex items-center gap-2">
                  <Eyebrow>Jetpur, Gujarat · Est. 1982</Eyebrow>
                  <StudioBadge variant="gold" size="sm">40+ Years of Trust</StudioBadge>
                </div>

                <DisplayHeading className="text-4xl sm:text-5xl lg:text-6xl text-onyx">
                  {heroHeadline}
                </DisplayHeading>

                <LeadProse className="max-w-xl">
                  {heroSubtitle}
                </LeadProse>

                {/* Primary & Secondary CTAs */}
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    to="/contact"
                    search={{ session: "Family" }}
                    onClick={() => trackEvent("begin_enquiry", { service: "Hero_Primary" })}
                    className="inline-flex items-center justify-center font-medium uppercase tracking-[0.12em] transition-all duration-200 select-none cursor-pointer focus-ring touch-target bg-onyx text-cream hover:bg-black active:scale-[0.99] h-12 min-h-[48px] px-7 text-xs font-semibold gap-2.5 rounded-sm shadow-sm"
                  >
                    <span>Book a Session</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>

                  <Link
                    to="/portfolios"
                    onClick={() => trackEvent("view_category", { category: "All_Portfolios" })}
                    className="inline-flex items-center justify-center font-medium uppercase tracking-[0.12em] transition-all duration-200 select-none cursor-pointer focus-ring touch-target bg-transparent text-onyx border border-onyx/25 hover:border-onyx hover:bg-onyx/5 h-12 min-h-[48px] px-6 text-xs gap-2 rounded-sm"
                  >
                    <span>Explore Photography</span>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>

                {/* Local Heritage Note */}
                <div className="pt-4 border-t border-onyx/10 flex items-center gap-3 text-xs text-muted-foreground">
                  <Camera className="size-4 text-gold shrink-0" aria-hidden="true" />
                  <span>
                    Gujarati consultation available · <GujaratiText className="text-onyx font-medium">ગુજરાતીમાં પરામર્શ ઉપલબ્ધ છે</GujaratiText>
                  </span>
                </div>
              </div>

              {/* Right Column: Hero Real Studio Photograph */}
              <div className="lg:col-span-6">
                <div className="relative rounded-sm overflow-hidden border border-onyx/15 shadow-lg bg-[#ECE5DC] aspect-[4/3] sm:aspect-[16/11]">
                  <img
                    src={heroImage}
                    alt="Multi-generational Gujarati family portrait at Rajmoti Studio"
                    width={1536}
                    height={1024}
                    // Load hero photo with high priority; defer others
                    fetchPriority="high"
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute bottom-3 right-3 bg-white/90 backdrop-blur-xs text-[0.625rem] font-semibold uppercase tracking-wider text-onyx px-3 py-1 rounded-xs shadow-xs">
                    Rajmoti Studio Archive · Jetpur
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 5: CATEGORY COVERS (BABY, MATERNITY, FAMILY, WEDDING)              */}
        {/* ========================================================================= */}
        <section aria-label="Photography Departments" className="py-16 sm:py-24 border-b border-onyx/10 bg-white">
          <div className="container-page">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
              <div className="max-w-2xl">
                <Eyebrow className="mb-2">Photography Departments</Eyebrow>
                <SectionHeading>Capturing What Words Cannot</SectionHeading>
                <LeadProse className="mt-2 text-sm sm:text-base">
                  Every chapter of family life deserves unhurried artistry, natural expression, and authentic warmth.
                </LeadProse>
              </div>
              <Link
                to="/portfolios"
                className="text-xs font-semibold uppercase tracking-widest text-gold hover:text-onyx flex items-center gap-1.5 transition-colors focus-ring p-1"
              >
                <span>View all categories</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {CATEGORIES.map((cat) => (
                <Link
                  key={cat.slug}
                  to={cat.link}
                  onClick={() => trackEvent("view_category", { category: cat.slug })}
                  className="group block focus-ring rounded-sm"
                >
                  <StudioCard hoverEffect className="h-full flex flex-col bg-white">
                    <div className="relative aspect-[4/5] bg-[#ECE5DC] overflow-hidden">
                      <img
                        src={cat.image}
                        alt={cat.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      />
                      <span className="absolute top-3 left-3 bg-white/95 backdrop-blur-xs text-[0.5625rem] font-semibold uppercase tracking-widest text-onyx px-2.5 py-1 rounded-xs shadow-xs">
                        {cat.tag}
                      </span>
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-display text-xl text-onyx font-medium group-hover:text-gold transition-colors mb-2">
                          {cat.title}
                        </h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {cat.subtitle}
                        </p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-onyx/10 flex items-center justify-between text-xs font-semibold text-onyx">
                        <span>View Portfolio</span>
                        <ArrowRight className="size-4 text-gold group-hover:translate-x-1 transition-transform" />
                      </div>
                    </div>
                  </StudioCard>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 6: CAREFULLY CURATED COLLECTION OF EXCEPTIONAL REAL PHOTOGRAPHS    */}
        {/* ========================================================================= */}
        <section aria-label="Curated Studio Photographs" className="py-16 sm:py-24 border-b border-onyx/10 bg-[#FAF8F5]">
          <div className="container-page">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <Eyebrow className="mb-2">Real Studio Archive</Eyebrow>
              <SectionHeading>Genuine Moments. Zero Artificial Faces.</SectionHeading>
              <LeadProse className="mt-2 text-sm sm:text-base">
                We believe in genuine human expression. Every photograph below was photographed, retouched, and approved at Rajmoti Studio.
              </LeadProse>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {CURATED_GALLERY.map((photo) => (
                <PhotoCard
                  key={photo.id}
                  src={photo.src}
                  alt={photo.title}
                  title={photo.title}
                  category={photo.category}
                  aspectRatio={photo.ratio}
                />
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 7: OPTIONAL PUBLISHED VIDEO REELS SECTION                         */}
        {/* ========================================================================= */}
        <section aria-label="Cinematic Video Reels" className="py-16 sm:py-24 border-b border-onyx/10 bg-white">
          <div className="container-page">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
              <div>
                <Eyebrow className="mb-2">Cinematic Video & Motion</Eyebrow>
                <SectionHeading>Moving Moments in 4K</SectionHeading>
                <LeadProse className="mt-2 text-sm sm:text-base">
                  Wedding teasers, maternity silhouettes, and toddler laughter brought to life in vertical cinematic motion.
                </LeadProse>
              </div>
              <Link
                to="/cinematic-reels"
                className="text-xs font-semibold uppercase tracking-widest text-gold hover:text-onyx flex items-center gap-1.5 transition-colors focus-ring p-1"
              >
                <span>Browse all reels</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            {/* Responsive Reel Showcase Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <StudioCard hoverEffect className="p-4 bg-white flex flex-col justify-between">
                <div className="aspect-[9/16] bg-onyx rounded-xs overflow-hidden relative mb-4">
                  <img
                    src="/portfolio/wedding-mandap.jpg"
                    alt="Gujarati Wedding Teaser Video"
                    className="w-full h-full object-cover opacity-85"
                  />
                  <div className="absolute inset-0 grid place-items-center bg-black/20 hover:bg-black/30 transition-colors cursor-pointer">
                    <div className="size-14 rounded-full bg-white/90 text-onyx grid place-items-center shadow-lg">
                      <Film className="size-6 text-gold fill-gold" />
                    </div>
                  </div>
                  <span className="absolute bottom-3 left-3 bg-black/70 text-white text-[0.625rem] px-2 py-0.5 rounded-xs">
                    0:45 · 4K UHD
                  </span>
                </div>
                <div>
                  <h4 className="font-display text-lg font-medium mb-1">Traditional Mandap Highlights</h4>
                  <p className="text-xs text-muted-foreground">Saurashtra wedding vows and family blessings.</p>
                </div>
              </StudioCard>

              <StudioCard hoverEffect className="p-4 bg-white flex flex-col justify-between">
                <div className="aspect-[9/16] bg-onyx rounded-xs overflow-hidden relative mb-4">
                  <img
                    src="/portfolio/couple-prewedding.jpg"
                    alt="Pre-Wedding Romance in Saurashtra"
                    className="w-full h-full object-cover opacity-85"
                  />
                  <div className="absolute inset-0 grid place-items-center bg-black/20 hover:bg-black/30 transition-colors cursor-pointer">
                    <div className="size-14 rounded-full bg-white/90 text-onyx grid place-items-center shadow-lg">
                      <Film className="size-6 text-gold fill-gold" />
                    </div>
                  </div>
                  <span className="absolute bottom-3 left-3 bg-black/70 text-white text-[0.625rem] px-2 py-0.5 rounded-xs">
                    0:58 · 4K UHD
                  </span>
                </div>
                <div>
                  <h4 className="font-display text-lg font-medium mb-1">Golden Hour Pre-Wedding</h4>
                  <p className="text-xs text-muted-foreground">Sunset candid moments in natural Saurashtra landscape.</p>
                </div>
              </StudioCard>

              <StudioCard hoverEffect className="p-4 bg-white flex flex-col justify-between">
                <div className="aspect-[9/16] bg-onyx rounded-xs overflow-hidden relative mb-4">
                  <img
                    src="/portfolio/baby-milestone.jpg"
                    alt="First Birthday Milestone Film"
                    className="w-full h-full object-cover opacity-85"
                  />
                  <div className="absolute inset-0 grid place-items-center bg-black/20 hover:bg-black/30 transition-colors cursor-pointer">
                    <div className="size-14 rounded-full bg-white/90 text-onyx grid place-items-center shadow-lg">
                      <Film className="size-6 text-gold fill-gold" />
                    </div>
                  </div>
                  <span className="absolute bottom-3 left-3 bg-black/70 text-white text-[0.625rem] px-2 py-0.5 rounded-xs">
                    0:35 · 4K UHD
                  </span>
                </div>
                <div>
                  <h4 className="font-display text-lg font-medium mb-1">First Birthday Giggles</h4>
                  <p className="text-xs text-muted-foreground">Pure baby laughter and cake smash joy in studio.</p>
                </div>
              </StudioCard>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 8: FEATURED PHOTOGRAPHY PACKAGES WITH AUTHORITATIVE PRICING        */}
        {/* ========================================================================= */}
        <section aria-label="Photography Packages & Pricing" className="py-16 sm:py-24 border-b border-onyx/10 bg-[#FAF8F5]">
          <div className="container-page">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <Eyebrow className="mb-2">Transparent Studio Pricing</Eyebrow>
              <SectionHeading>Tailored Sessions. No Hidden Add-ons.</SectionHeading>
              <LeadProse className="mt-2 text-sm sm:text-base">
                Clear deliverables, dedicated unhurried studio time, and museum-grade physical prints included.
              </LeadProse>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
              {PACKAGES.map((pkg) => (
                <StudioCard
                  key={pkg.id}
                  hoverEffect
                  className={`p-6 sm:p-8 flex flex-col justify-between ${
                    pkg.popular ? "border-gold/80 bg-white ring-1 ring-gold/40 shadow-md relative" : "bg-white"
                  }`}
                >
                  {pkg.popular && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                      <StudioBadge variant="gold" size="sm">Most Cherished by Families</StudioBadge>
                    </div>
                  )}

                  <div>
                    <h3 className="font-display text-2xl text-onyx font-medium mb-1">{pkg.name}</h3>
                    <p className="text-xs text-muted-foreground mb-6 min-h-[32px]">{pkg.tagline}</p>

                    <div className="mb-6 pb-6 border-b border-onyx/10">
                      <span className="font-display text-4xl text-onyx font-normal">{pkg.price}</span>
                      <span className="text-xs text-muted-foreground ml-2">all-inclusive</span>
                    </div>

                    <ul className="space-y-3 mb-8 text-xs text-onyx/90">
                      {pkg.features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <Check className="size-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    to="/contact"
                    search={{ session: pkg.service }}
                    onClick={() => trackEvent("view_package", { package: pkg.id, price: Number(String(pkg.price).replace(/[^\d.]/g, "")) || 0 })}
                    className={`inline-flex items-center justify-center font-medium uppercase tracking-[0.12em] transition-all duration-200 select-none cursor-pointer focus-ring touch-target h-11 px-5 text-xs gap-2 rounded-sm w-full ${
                      pkg.popular
                        ? "bg-gold text-white hover:bg-[#9E7843]"
                        : "bg-onyx text-cream hover:bg-black"
                    }`}
                  >
                    <span>Reserve Session</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </StudioCard>
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 9: AUTHENTIC TESTIMONIALS & PROOF OF STUDIO EXPERIENCE            */}
        {/* ========================================================================= */}
        <section aria-label="Customer Testimonials and Studio Trust" className="py-16 sm:py-24 border-b border-onyx/10 bg-white">
          <div className="container-page">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <Eyebrow className="mb-2">Client Trust Since 1982</Eyebrow>
              <SectionHeading>Generations of Saurashtra Patrons</SectionHeading>
              <div className="flex items-center justify-center gap-1.5 mt-3 text-gold">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="size-4 fill-gold text-gold" />
                ))}
                <span className="text-xs font-semibold text-onyx ml-2">4.8 Rating · Over 250 Google Reviews</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {TESTIMONIALS.map((t, idx) => (
                <StudioCard key={idx} className="p-6 sm:p-8 bg-[#FAF8F5] border border-onyx/10 flex flex-col justify-between">
                  <p className="font-display italic text-onyx/90 text-sm sm:text-base leading-relaxed mb-6">
                    "{t.quote}"
                  </p>
                  <div className="pt-4 border-t border-onyx/10 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-xs text-onyx">{t.author}</p>
                      <p className="text-[0.6875rem] text-muted-foreground">{t.location} · {t.service}</p>
                    </div>
                    <ShieldCheck className="size-5 text-gold" aria-label="Verified Patron" />
                  </div>
                </StudioCard>
              ))}
            </div>

            {/* Studio Heritage Badges */}
            <div className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-6 pt-12 border-t border-onyx/10 text-center">
              <div>
                <p className="font-display text-3xl sm:text-4xl text-onyx font-medium">1982</p>
                <Caption className="mt-1">Established in Jetpur</Caption>
              </div>
              <div>
                <p className="font-display text-3xl sm:text-4xl text-onyx font-medium">10,000+</p>
                <Caption className="mt-1">Families Photographed</Caption>
              </div>
              <div>
                <p className="font-display text-3xl sm:text-4xl text-onyx font-medium">300 DPI</p>
                <Caption className="mt-1">Archival Lab Quality</Caption>
              </div>
              <div>
                <p className="font-display text-3xl sm:text-4xl text-onyx font-medium">100%</p>
                <Caption className="mt-1">Original Photo Privacy</Caption>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 10: PERSONALIZED GIFT DISCOVERY (NON-DISRUPTIVE COMMERCE)          */}
        {/* ========================================================================= */}
        <section aria-label="Personalized Photo Gifts" className="py-16 sm:py-24 border-b border-onyx/10 bg-[#FAF8F5]">
          <div className="container-page">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
              <div className="max-w-2xl">
                <Eyebrow className="mb-2">Off Your Phone. Into Your Home.</Eyebrow>
                <SectionHeading>Handcrafted Photo Keepsakes & Frames</SectionHeading>
                <LeadProse className="mt-2 text-sm sm:text-base">
                  Turn your cherished digital photographs into physical heirlooms. Printed on Fuji Crystal Archive paper with custom teak, gold, or acrylic finishes.
                </LeadProse>
              </div>
              <Link
                to="/products"
                onClick={() => trackEvent("select_occasion", { occasion: "Homepage_Store_Link" })}
                className="text-xs font-semibold uppercase tracking-widest text-gold hover:text-onyx flex items-center gap-1.5 transition-colors focus-ring p-1"
              >
                <span>Explore all gifts & frames</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {FEATURED_GIFTS.map((gift) => (
                <StudioCard key={gift.id} hoverEffect className="p-4 bg-white flex flex-col justify-between">
                  <div>
                    <div className="aspect-[4/3] bg-[#ECE5DC] rounded-xs overflow-hidden mb-4">
                      <img
                        src={gift.image}
                        alt={gift.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-[0.5625rem] font-semibold uppercase tracking-widest text-gold">
                      {gift.category}
                    </span>
                    <h4 className="font-display text-lg font-medium text-onyx mt-1 mb-1">{gift.name}</h4>
                    <p className="text-xs text-muted-foreground leading-relaxed mb-4">{gift.desc}</p>
                  </div>
                  <div className="pt-3 border-t border-onyx/10 flex items-center justify-between">
                    <span className="font-semibold text-sm text-onyx">{gift.price}</span>
                    <Link
                      to="/products"
                      className="text-xs font-medium text-gold hover:text-onyx flex items-center gap-1"
                    >
                      <span>Customize</span>
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                </StudioCard>
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 11: VISIT & CONTACT SECTION (JETPUR DIRECTIONS & WHATSAPP)         */}
        {/* ========================================================================= */}
        <section aria-label="Visit Rajmoti Studio" className="py-16 sm:py-24 bg-white">
          <div className="container-page">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              {/* Left Column: Direct Studio Information */}
              <div className="lg:col-span-5 space-y-8">
                <div>
                  <Eyebrow className="mb-2">Visit Rajmoti Studio</Eyebrow>
                  <SectionHeading>We Look Forward to Welcoming You</SectionHeading>
                  <LeadProse className="mt-3 text-sm sm:text-base">
                    Conveniently located in the heart of Jetpur. Walk-ins welcome for consultations, passport photographs, and portrait viewings.
                  </LeadProse>
                </div>

                <div className="space-y-4 text-xs text-onyx">
                  <div className="flex items-start gap-3">
                    <MapPin className="size-5 text-gold shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <strong className="block text-sm mb-0.5">Physical Studio Location</strong>
                      <span>Opp. Old Bus Stand, Station Road, Jetpur, Gujarat — 360370</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Clock className="size-5 text-gold shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <strong className="block text-sm mb-0.5">Studio Hours</strong>
                      <span>Monday – Saturday: 9:00 AM – 8:30 PM</span>
                      <span className="block text-muted-foreground">Sunday: 9:30 AM – 1:30 PM</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Phone className="size-5 text-gold shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <strong className="block text-sm mb-0.5">Direct Studio Contact</strong>
                      <a href="tel:+919429070317" className="underline hover:text-gold">+91 94290 70317</a>
                    </div>
                  </div>
                </div>

                {/* Direct Action Buttons */}
                <div className="flex flex-wrap gap-4 pt-2">
                  <a
                    href={directionsLink("Rajmoti Studio, Opp. Old Bus Stand, Jetpur")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center font-medium uppercase tracking-[0.12em] transition-all duration-200 select-none cursor-pointer focus-ring touch-target bg-onyx text-cream hover:bg-black h-11 px-5 text-xs gap-2 rounded-sm"
                  >
                    <MapPin className="size-4" aria-hidden="true" />
                    <span>Get Directions</span>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </a>

                  <a
                    href={whatsappLink("Hello Rajmoti Studio! I am visiting your website and would like to inquire about a photography session.")}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent("whatsapp_click", { source: "Homepage_Footer" })}
                    className="inline-flex items-center justify-center font-semibold tracking-normal transition-all duration-200 select-none cursor-pointer focus-ring touch-target bg-[#25D366] text-white hover:bg-[#1EBE5D] h-11 px-5 text-xs gap-2 rounded-sm shadow-sm"
                  >
                    <MessageCircle className="size-4" aria-hidden="true" />
                    <span>Chat on WhatsApp</span>
                  </a>
                </div>

                <div className="bg-[#FAF8F5] p-4 rounded-sm border border-onyx/10 text-xs">
                  <GujaratiText className="text-onyx font-medium">
                    ગુજરાતીમાં વાત કરવી છે? અમને WhatsApp પર મેસેજ કરો અથવા સીધો ફોન કરો.
                  </GujaratiText>
                </div>
              </div>

              {/* Right Column: Studio Map */}
              <div className="lg:col-span-7">
                <div className="border border-onyx/15 rounded-sm overflow-hidden shadow-sm bg-[#ECE5DC] h-[380px] sm:h-[460px]">
                  <StudioMap />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
