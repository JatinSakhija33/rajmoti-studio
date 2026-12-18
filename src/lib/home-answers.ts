import catalogue from "@/lib/session-packages.json";
import { formatPrice } from "@/lib/site";

type SessionPackage = {
  id: string;
  name: string;
  category: string;
  price: number;
  features: string[];
  gownPrice?: number;
};

/** Approved Jetpur rates. session-packages.json is the single source, shared with /packages and the booking API. */
const PACKAGES = catalogue as SessionPackage[];
const pkg = (id: string) => {
  const found = PACKAGES.find((item) => item.id === id);
  if (!found) throw new Error("Missing session package: " + id);
  return found;
};
const rs = (id: string) => formatPrice(pkg(id).price);
const gown = PACKAGES.find((item) => item.gownPrice)?.gownPrice ?? 0;
const BABY_ONE = rs("baby-one-theme");
const BABY_THREE = rs("baby-three-themes");
const BABY_OUTDOOR = rs("baby-outdoor");
const NEWBORN_YEAR = rs("newborn-first-year");
const MAT_STUDIO = rs("maternity-studio");
const MAT_OUTDOOR = rs("maternity-outdoor");
const GOWN = formatPrice(gown);

/**
 * Question-and-answer copy for the homepage. The same text feeds the visible
 * FAQ and the FAQPage JSON-LD, so search engines and AI answer engines quote
 * exactly what visitors read. Prices come from session-packages.json.
 */
export const HOME_FAQ: { q: string; a: string }[] = [
  {
    q: "Which is the best modern photo studio in Jetpur?",
    a: "Rajmoti Studio is a modern photo studio in Jetpur, Gujarat, rated 4.8 stars on Google. It offers creative newborn and maternity themes, family and wedding photography, cinematic reels and editorial photo magazines, plus a gifting lab for acrylic, LED and temple frames, magic mugs and keychains shipped across India.",
  },
  {
    q: "How much does a baby photoshoot cost in Jetpur?",
    a: `At Rajmoti Studio a one-theme baby shoot costs ${BABY_ONE}. The ${BABY_THREE} package adds three themes, five edited photos, all photos taken and a complimentary 8×12 album with five prints. Outdoor with a cinematic reel is ${BABY_OUTDOOR}. The ${NEWBORN_YEAR} Newborn First Year plan covers a themed shoot every month, one family shoot with Mum and Dad and a photobook.`,
  },
  {
    q: "How much is a maternity photoshoot in Jetpur?",
    a: `A studio maternity shoot at Rajmoti Studio in Jetpur costs ${MAT_STUDIO} and includes seven to eight edited photos. An outdoor maternity shoot costs ${MAT_OUTDOOR}. You can add a designer gown for ${GOWN}. Partners and older children are welcome in the frame.`,
  },
  {
    q: "Do you deliver personalised photo gifts outside Jetpur?",
    a: "Yes. Rajmoti Studio ships personalised photo gifts across India in protective bubble-box packaging. Choose from glassless acrylic and 3D LED frames, magic mugs, sequin cushions, Spotify keychains, photo magazines and 18×24 carved temple frames with canopy lights. Upload your photo on the product page or send it on WhatsApp.",
  },
  {
    q: "Do you photograph weddings outside the Jetpur studio?",
    a: "Yes. Our only studio is in Jetpur, and the team travels for weddings, pre-wedding shoots and family events across Jetpur and nearby Saurashtra. Wedding coverage is quoted for each event, because the days, rituals and deliverables differ. Send your dates on WhatsApp for a custom quote with albums and films.",
  },
  {
    q: "How do I book a photoshoot at Rajmoti Studio?",
    a: "Pick a package on the Session Packages page and tap Book to choose your themes, preferred date and time. You can also send a WhatsApp message to +91 94290 70317 with the type of shoot and your preferred date. The studio confirms your slot before any payment.",
  },
];

export function faqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: HOME_FAQ.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

export type PriceRow = { item: string; includes: string; price: string; group: string };

const GROUPS: Record<string, string> = { baby: "Baby photography", maternity: "Maternity" };
/** "Baby · One Theme" becomes "One Theme" under its group; "Newborn · First Year" keeps "Newborn". */
const short = (name: string) =>
  /^(Baby|Maternity) · /.test(name) ? name.replace(/^\w+ · /, "") : name.replace(" · ", " ");

export const HOME_PRICES: PriceRow[] = [
  ...PACKAGES.map((item) => ({
    group: GROUPS[item.category] ?? item.category,
    item: short(item.name),
    includes: item.features.join(", "),
    price: formatPrice(item.price),
  })),
  ...(gown
    ? [
        {
          group: "Maternity",
          item: "Designer gown",
          includes: "Add to either maternity package",
          price: "+" + formatPrice(gown),
        },
      ]
    : []),
  {
    group: "Family & weddings",
    item: "Custom quote",
    includes: "Planned around your event and deliverables",
    price: "On WhatsApp",
  },
];
