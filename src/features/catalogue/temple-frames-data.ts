export type TempleFrameSpec = {
  label: string;
  value: string;
};

export type TempleFrameProduct = {
  id: string;
  sku: string;
  priceInr: number;
  title: string;
  category: string;
  tagline: string;
  description: string;
  image: string;
  alt: string;
  isMemorial: boolean;
  namePlaceholder: string;
  textPlaceholder: string;
  specs: TempleFrameSpec[];
};

export const TEMPLE_FRAMES: TempleFrameProduct[] = [
  {
    id: "dwarkadhish-temple-frame",
    sku: "RM-MANDIR-DWARKA-1824",
    priceInr: 5799,
    title: "Rajadhiraj Dwarkadhish 18x24 Temple Frame with Canopy Lights & Brass Ghanti",
    category: "Devotional God Temple Frames",
    tagline:
      "Grand carved gold-finish mandir frame with overhead canopy spotlights and hanging brass temple bells (ghanti).",
    description:
      "Bring the divine aura of Dwarka into your home mandir or living room. This 18x24-inch custom temple frame features a rich, high-definition portrait of Shree Rajadhiraj Dwarkadhish set inside an intricate antique gold-embossed frame. Mounted on a sturdy white mandir-style architectural backing with ornate gold cornices, it comes fitted with two warm overhead canopy spotlights that illuminate the portrait from above and two hanging golden temple bells (ghanti) on delicate chains.",
    image: "/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg",
    alt: "Rajadhiraj Dwarkadhish 18x24 carved gold mandir temple photo frame with dual warm overhead canopy spotlights and twin hanging brass ghanti bells",
    isMemorial: false,
    namePlaceholder: "e.g. Sakhija Family / Custom Deity Name",
    textPlaceholder: "e.g. || રાજાધિરાજ દ્વારકાધીશ || / Shrinathji / Ganesha",
    specs: [
      {
        label: "Inner Photo Size",
        value: "18 x 24 Inches (with extended temple canopy & base ledge)",
      },
      {
        label: "Canopy Lighting",
        value: "Dual warm-white overhead spotlights built into the top temple arch",
      },
      {
        label: "Hardware",
        value: "Twin metal chains with real brass ghanti (bells) & heavy-duty wall-mount hooks",
      },
      {
        label: "Print & Finish",
        value:
          "High-definition archival photo print with protective scratch-resistant lamination and carved gold molding",
      },
      {
        label: "Customization",
        value:
          "Custom deity portraits (Shrinathji, Radha Krishna, Swaminarayan, Ganesha, etc.) and custom nameplate text available",
      },
    ],
  },
  {
    id: "jalaram-bapa-temple-frame",
    sku: "RM-MANDIR-JALARAM-1824",
    priceInr: 5799,
    title: "Shree Jalaram Bapa 18x24 Temple Frame with Canopy Lights & Brass Ghanti",
    category: "Devotional Sant & Temple Frames",
    tagline:
      "Virpur Jalaram Bapa mandir photo frame with carved gold border, dual overhead spotlights, and hanging brass bells.",
    description:
      "A timeless devotional centerpiece crafted for devotees of Jalaram Bapa. Featuring a vibrant, high-clarity portrait framed in traditional gold filigree, this 18x24-inch temple structure includes a built-in top canopy with dual warm spotlights that cast a serene glow over the portrait, flanked by hanging golden bells (ghanti) and a bottom shelf-style ledge.",
    image: "/products/temple-frames/jalaram-bapa-18x24-temple-frame.jpg",
    alt: "Shree Jalaram Bapa 18x24 carved gold mandir temple photo frame with || જય જલારામ || nameplate, dual overhead spotlights, and hanging brass bells",
    isMemorial: false,
    namePlaceholder: "e.g. Patel Family / Sant Portrait Name",
    textPlaceholder: "e.g. || જય જલારામ || / Custom Mantra Text",
    specs: [
      {
        label: "Inner Photo Size",
        value: "18 x 24 Inches (Mandir Canopy Edition)",
      },
      {
        label: "Canopy Lighting",
        value: "Dual warm overhead spotlights with concealed wiring",
      },
      {
        label: "Hardware",
        value: "Pair of hanging brass temple bells (ghanti) + sturdy wall-mounting brackets",
      },
      {
        label: "Customization",
        value:
          "Option to add family name, custom Mantra text (e.g., || જય જલારામ ||), or switch to any Sant/Guru portrait",
      },
    ],
  },
  {
    id: "memorial-tribute-temple-frame",
    sku: "RM-MANDIR-MEMORIAL-1824",
    priceInr: 5799,
    title: "Custom Memorial & Pitru Tribute 18x24 Temple Frame (Swargiya Portrait)",
    category: "Memorial & Tribute Photo Frames",
    tagline:
      "Dignified tribute temple frame with photo restoration, custom Gujarati/Hindi/English name & tithi plate, canopy spotlights, and brass bells.",
    description:
      "Honor the cherished memory of your loved ones with dignity and warmth. Crafted by Rajmoti Studio, this 18x24-inch memorial temple frame pairs a professionally retouched and enhanced photo print with a respectful gold-and-white mandir border. Features two soft overhead canopy spotlights, hanging brass bells (ghanti), and a clean bottom plaque customized with the departed soul's name, date, and Hindu calendar Tithi in Gujarati, Hindi, or English.",
    image: "/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg",
    alt: "Custom Memorial & Pitru Tribute 18x24 Swargiya temple photo frame with Gujarati name and Tithi plate, dual canopy spotlights, and brass ghanti bells",
    isMemorial: true,
    namePlaceholder: "e.g. સ્વ. લક્ષ્મીચંદ ધુમણમલ સખીજા",
    textPlaceholder: "e.g. Nameplate in Gujarati, Hindi, or English",
    specs: [
      {
        label: "Inner Photo Size",
        value: "18 x 24 Inches (with Temple Canopy & Base Ledge)",
      },
      {
        label: "Free Photo Enhancement",
        value:
          "Includes studio-grade color correction, background replacement, and old photo restoration before printing",
      },
      {
        label: "Text Customization",
        value:
          "Personalized bottom nameplate in Gujarati, Hindi, or English (Name, Swargiya date, and Tithi)",
      },
      {
        label: "Lighting & Hardware",
        value: "Dual warm overhead spotlights + twin hanging brass ghanti bells",
      },
    ],
  },
];
