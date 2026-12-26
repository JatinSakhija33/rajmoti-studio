/**
 * Photos, videos and extra copy for the session landing pages.
 *
 * To add media: put the files in public/landing/<folder>/ and list them below, for example
 *   photos: [{ src: "/landing/pre-wedding/01.webp", alt: "Couple at sunset, pre-wedding shoot" }]
 *   videos: [{ src: "/landing/pre-wedding/teaser.mp4", title: "Pre-wedding teaser" }]
 *   videos: [{ youtube: "VIDEO_ID", title: "Wedding highlight" }]
 * Use only photographs the family has agreed to share.
 */
export type Photo = { src: string; alt: string };
export type Video = { title: string } & ({ src: string } | { youtube: string });
export type Landing = {
  enquiry: string;
  covers: string[];
  steps: string[];
  faqs: { q: string; a: string }[];
  photos: Photo[];
  videos: Video[];
};

export const LANDINGS: Record<string, Landing> = {
  "/portfolios/birthday-photoshoot": {
    enquiry: "Birthday photoshoot",
    covers: ["First birthday and cake smash", "Baby girl and baby boy themes", "Parents and siblings in the frame"],
    steps: ["Send your child's age and date on WhatsApp", "Choose a theme and outfits with us", "Come to the studio when your child is rested"],
    faqs: [
      { q: "What should my child wear?", a: "Bring one or two comfortable outfits that match the theme. Soft fabrics without big logos photograph well. Tell us the theme colours you like before you come." },
      { q: "Can family join the photos?", a: "Yes. Parents, grandparents and siblings can join. Tell us how many people are coming so we can plan the set." },
    ],
    photos: [],
    videos: [],
  },
  "/portfolios/pre-wedding": {
    enquiry: "Pre-wedding or engagement shoot",
    covers: ["Pre-wedding outdoor sessions", "Engagement and ring ceremony photos", "Couple portraits"],
    steps: ["Share your dates and the look you like", "We plan places and outfits together", "Shoot day, then you pick your favourites"],
    faqs: [
      { q: "Do you shoot outside Jetpur?", a: "Yes. The team travels in Jetpur, the Rajkot district and nearby Saurashtra. Tell us the place you have in mind and we confirm availability and cost." },
      { q: "How many outfits should we bring?", a: "Two or three is usually comfortable: one traditional, one casual and one dressed-up. Tell us your plan so we can match places to outfits." },
    ],
    photos: [],
    videos: [],
  },
  "/portfolios/baby-shower": {
    enquiry: "Baby shower (Simant) photography",
    covers: ["Simant ritual coverage", "Family group portraits", "Mother-to-be portraits"],
    steps: ["Send the date, venue and timings", "Tell us the rituals and people you do not want missed", "We cover the ceremony and family portraits"],
    faqs: [
      { q: "Should we book a maternity shoot separately?", a: "A studio or outdoor maternity session gives you unhurried portraits apart from the ceremony. Ask about both on WhatsApp and choose what suits your family." },
      { q: "What should we tell you before the day?", a: "Share the ritual order, the start time, the venue and the relatives who must be photographed. This helps the team be in the right place." },
    ],
    photos: [],
    videos: [],
  },
  "/studio-services/wedding-albums-editing": {
    enquiry: "Wedding album and editing",
    covers: ["Wedding photo albums", "Printed photobooks", "Photo and video editing"],
    steps: ["Tell us your photo count and album size", "Share your files with the studio", "Check the design before it is printed"],
    faqs: [
      { q: "Do you edit wedding videos?", a: "Ask us with the length of your footage and the kind of film you want. The studio confirms what it can edit from your files, the price and the timeline." },
      { q: "What files should we send?", a: "Send the original, full-size files rather than WhatsApp-forwarded copies, which lose detail in print. Keep your own backup of everything." },
    ],
    photos: [],
    videos: [],
  },
};
