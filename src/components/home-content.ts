/**
 * Default wording for the home and reels pages. Admin → Website content edits
 * these; saved values live in site_content under "home" and "reels".
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { siteContentQuery } from "@/lib/queries";
import { homeFaq } from "@/lib/home-answers";
import { useSessionCatalogue, type SessionPackage } from "@/lib/session-catalogue";
import { photographySessions } from "@/lib/photography-sessions";
import { mergeContent } from "./home-merge";

export const homeDefaults = (catalogue?: SessionPackage[]) => {
  const faq = homeFaq(catalogue);
  return {
  trust: {
    rating: "4.8 Google rating",
    location: "Studio in Jetpur, shoots across Saurashtra",
    shipping: "Gifts shipped across India",
  },
  chapters: {
    eyebrow: "What brings you here?",
    heading: "Every chapter deserves a place.",
    link_label: "See the collections",
    items: photographySessions.map(({ slug, name, title, caption }) => ({ slug, name, title, caption })),
  },
  reel_teaser: {
    heading: "Your story,",
    heading_italic: "in motion.",
    text: "A cinematic reel directed, filmed and edited by our studio team, with your expressions, your people and your music.",
    button: "Explore reel packages",
  },
  gifts: {
    eyebrow: "Handcrafted in Jetpur · Shipped across India",
    heading: "Frames and gifts",
    heading_italic: "from our studio.",
    button: "Explore all products",
    note: "Swipe or use the arrows. Every frame page shows live prices for all size and finish options.",
    slides: [
      {
        image: "/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg",
        alt: "Rajadhiraj Dwarkadhish 18x24 carved gold mandir temple frame with dual canopy spotlights and brass ghanti bells",
        title: "18×24 Carved Temple Frame (Canopy Lights & Brass Ghanti)",
        category: "Grand Carved Temple Frames · 18×24 Mandir Edition",
        badge: "₹5,799 · Complete Mandir Edition",
        note: "Dual warm overhead spotlights, twin hanging brass ghanti & carved gold cornices — delivered in a crate-style box.",
        product: "dwarkadhish-temple-frame",
        options: "",
      },
      {
        image: "/products/temple-frames/jalaram-bapa-18x24-temple-frame.jpg",
        alt: "Shree Jalaram Bapa devotional photo frame in carved gold mandir border with canopy spotlights and brass bells",
        title: "Devotional God & Sant Frames — Simple to Temple",
        category: "Devotional God & Sant Frames",
        badge: "Starting at ₹399",
        note: "17 deities including Dwarkadhish, Shrinathji, Khodiyar Maa, Jalaram Bapa & Salangpur Hanumanji, in 8 priced sizes.",
        product: "jalaram-bapa-temple-frame",
        options: "",
      },
      {
        image: "/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg",
        alt: "Custom Memorial Swargiya Pitru Tribute frame with Gujarati name and Tithi plate, canopy spotlights and brass ghanti",
        title: "Memorial & Pitru Tribute Frames (Swargiya)",
        category: "Memorial & Pitru Tribute Frames",
        badge: "From ₹399",
        note: "Background retouching and a custom Gujarati / Hindi / English nameplate with Tithi.",
        product: "memorial-tribute-temple-frame",
        options: "",
      },
      {
        image: "/deities/shrinathji.jpg",
        alt: "Shrinathji devotional portrait available in unbreakable glassless acrylic frame",
        title: "Glassless Acrylic Shrinathji Frame (Unbreakable)",
        category: "Devotional God & Sant Frames · Glassless Acrylic",
        badge: "From ₹850 · Unbreakable",
        note: "Frameless crystal-clear acrylic that is shatterproof and moisture-resistant — ideal for pooja rooms and family homes.",
        product: "dwarkadhish-temple-frame",
        options: "finish=acrylic&size=12x18",
      },
    ],
  },
  prices: {
    heading: "How much does a photoshoot cost in",
    heading_italic: "Jetpur",
    intro: faq[1].a,
    caption: "Rajmoti Studio photoshoot prices in Jetpur, 2026",
    button: "Book a slot on WhatsApp",
    link_label: "See packages & book",
  },
  steps: {
    heading: "From first message to your",
    heading_italic: "favourite",
    heading_end: "frame",
    text: "Booking takes a few WhatsApp messages. The fun part happens at the studio.",
    items: [
      { title: "Say hello on WhatsApp", text: "Share the occasion, your date and the look you love. Send reference photos if you have them." },
      { title: "Pick your themes", text: "Choose sets, props, outfits and add-ons like a cinematic reel or a designer gown." },
      { title: "Shoot day", text: "Bright sets, playful direction and plenty of breaks for little ones." },
      { title: "Edits, prints & gifts", text: "Pick your favourites, then turn them into albums, magazines, frames or gifts." },
    ],
  },
  reviews: {
    heading: "What do Jetpur families say about",
    heading_italic: "us",
    text: "Rajmoti Studio holds a 4.8 out of 5 star rating on Google from parents, couples and gift buyers who booked shoots and ordered gifts at our Jetpur studio. Tap the rating to read every review on Google Maps, or leave your own after your session or order.",
    rating: "4.8",
    url: "https://www.google.com/maps/search/?api=1&query=Rajmoti+Studio+Jetpur+Google+reviews",
    button: "Read all reviews on Google",
  },
  faq: {
    heading: "Questions families",
    heading_italic: "ask",
    heading_end: "us",
    items: faq,
  },
  visit: {
    heading: "Ready for your shoot?",
    text: "Tell us the date and the occasion. We'll send slots, themes and prices on WhatsApp.",
    book_button: "Book on WhatsApp",
    packages_button: "View packages",
    map_heading: "Visit our Jetpur studio",
    directions_label: "Get directions",
  },
  };
};

/** Defaults quote the published package prices, so they follow Admin → Packages. */
export function useHomeDefaults() {
  const catalogue = useSessionCatalogue();
  return useMemo(() => homeDefaults(catalogue), [catalogue]);
}

export const REELS_DEFAULTS = {
  hero: {
    kicker: "Cinematic reels · Jetpur",
    heading: "Your moment,",
    heading_italic: "in motion.",
    text: "Directed, filmed and edited to music by Rajmoti Studio. You bring your people; we guide the movement, the expressions and the timing.",
    button: "Book your reel on WhatsApp",
    link_label: "See reel packages",
    stills_caption: "Photographs from our studio",
    // Shown only until a reel is published.
    stills: [
      { image: "/portfolio/baby/06482d13d24b28b6e488-medium-bf9421038c7d.webp", alt: "Child in a Boss Baby theme photographed at Rajmoti Studio" },
      { image: "/portfolio/maternity/985da6394e166b385fb5-medium-218cee58b2eb.webp", alt: "Maternity portrait photographed at Rajmoti Studio" },
      { image: "/portfolio/family/a9c03d4682cf0ea51fcf-medium-88b8452f3558.webp", alt: "Family portrait photographed at Rajmoti Studio" },
    ],
  },
  showcase: {
    heading: "Watch the",
    heading_italic: "films.",
    text: "Swipe through, tap any film for sound.",
    book_label: "Book a reel like this",
  },
  packages: {
    heading: "Reel packages",
    book_button: "Book on WhatsApp",
    ask_title: "Plan your reel",
    ask_text: "Tell us the occasion and date. We'll reply with availability and pricing on WhatsApp.",
  },
  steps: {
    heading: "How it works",
    items: [
      { title: "Choose your style", text: "Studio or outdoor." },
      { title: "Plan your shoot", text: "We discuss look, mood and concept together." },
      { title: "We film", text: "Direction on set: movement, expression, timing." },
      { title: "We edit", text: "Music, pacing, colour and finishing." },
      { title: "Your reel", text: "You receive the finished film, ready to share." },
    ],
  },
  closing: {
    heading: "Ready to see your story",
    heading_italic: "in motion?",
    text: "Send us your date and the occasion.",
    button: "WhatsApp the studio",
    call_button: "Call the studio",
  },
};

export function useHomeContent() {
  const { data } = useQuery(siteContentQuery);
  return mergeContent(useHomeDefaults(), data?.home);
}

export function useReelsContent() {
  const { data } = useQuery(siteContentQuery);
  return mergeContent(REELS_DEFAULTS, data?.reels);
}
