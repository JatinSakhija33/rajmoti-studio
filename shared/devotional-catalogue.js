export const DEVOTIONAL_CATEGORIES = [
  {
    id: "devotional-god-sant",
    name: "Devotional God & Sant Frames",
    description:
      "Custom God Photo Frame Jetpur — Saurashtra and all-India deity portraits in Simple, Unbreakable Glassless Acrylic, and Mandir finishes.",
    sort_order: 1,
  },
  {
    id: "memorial-tribute",
    name: "Custom Memorial & Tribute Frames (Swargiya)",
    description:
      "Memorial Swargiya Photo Frame with free studio-grade photo restoration, background retouching, and Gujarati/Hindi/English Tithi nameplate.",
    sort_order: 2,
  },
  {
    id: "carved-temple-18x24",
    name: "Grand 18x24 Carved Temple Frames (Mandir Edition with Canopy Lights & Brass Ghanti)",
    description:
      "Shrinathji & Dwarkadhish Temple Frame with Ghanti — architectural gold-embossed mandir frame with dual warm overhead spotlights and hanging brass bells.",
    sort_order: 3,
  },
];

export const DEVOTIONAL_DEITIES = [
  { id: "dwarkadhish", name: "Shree Rajadhiraj Dwarkadhish", region_group: "saurashtra", subtitle: "Dwarka", image_url: "/deities/dwarkadhish.jpg", sort_order: 1 },
  { id: "jalaram-bapa", name: "Shree Jalaram Bapa (Virpur)", region_group: "saurashtra", subtitle: "Virpur Dham", image_url: "/deities/jalaram-bapa.jpg", sort_order: 2 },
  { id: "khodiyar-maa", name: "Shree Khodiyar Maa (Matel/Rajpara)", region_group: "saurashtra", subtitle: "Matel & Rajpara", image_url: "/deities/khodiyar-mataji.jpg", sort_order: 3 },
  { id: "swaminarayan", name: "Shree Swaminarayan Bhagwan (Vadtal / BAPS / Gadhada)", region_group: "saurashtra", subtitle: "Vadtal · BAPS · Gadhada", image_url: "/deities/swaminarayan.jpg", sort_order: 4 },
  { id: "mogal-maa", name: "Shree Mogal Maa", region_group: "saurashtra", subtitle: "Bhaguda Dham", image_url: null, sort_order: 5 },
  { id: "meldi-maa", name: "Shree Meldi Maa", region_group: "saurashtra", subtitle: "Gujarat Kuldevi", image_url: null, sort_order: 6 },
  { id: "bajrangdas-bapa", name: "Shree Bajrangdas Bapa (Bagdana)", region_group: "saurashtra", subtitle: "Bagdana Dham", image_url: null, sort_order: 7 },
  { id: "ramdevpir", name: "Shree Ramdevpir Maharaj", region_group: "saurashtra", subtitle: "Runicha Dham", image_url: null, sort_order: 8 },
  { id: "chamunda-maa", name: "Shree Chamunda Maa (Chotila)", region_group: "saurashtra", subtitle: "Chotila Dungar", image_url: null, sort_order: 9 },
  { id: "somnath-mahadev", name: "Shree Somnath Mahadev", region_group: "saurashtra", subtitle: "Prabhas Patan", image_url: "/deities/somnath.jpg", sort_order: 10 },
  { id: "shrinathji", name: "Shree Shrinathji (Nathdwara)", region_group: "all_india", subtitle: "Nathdwara", image_url: "/deities/shrinathji.jpg", sort_order: 11 },
  { id: "radha-krishna", name: "Radha Krishna", region_group: "all_india", subtitle: "Vrindavan", image_url: "/deities/radha-krishna.jpg", sort_order: 12 },
  { id: "ganeshji", name: "Shree Ganeshji", region_group: "all_india", subtitle: "Vighnaharta", image_url: "/deities/ganesha.jpg", sort_order: 13 },
  { id: "hanumanji", name: "Shree Hanumanji / Salangpur Kashtabhanjan Dev", region_group: "all_india", subtitle: "Salangpur Dham", image_url: "/deities/kashtabhanjan-hanuman.jpg", sort_order: 14 },
  { id: "tirupati-balaji", name: "Shree Tirupati Balaji", region_group: "all_india", subtitle: "Tirumala", image_url: "/deities/tirupati-balaji.jpg", sort_order: 15 },
  { id: "sai-baba", name: "Shree Sai Baba", region_group: "all_india", subtitle: "Shirdi", image_url: null, sort_order: 16 },
  { id: "maa-ambe", name: "Maa Ambe / Durga", region_group: "all_india", subtitle: "Ambaji", image_url: "/deities/umiya-mataji.jpg", sort_order: 17 },
  { id: "guru-nanak", name: "Guru Nanak Dev Ji", region_group: "all_india", subtitle: "Sikh Devotional", image_url: null, sort_order: 18 },
];

export const DEVOTIONAL_PRICING_MATRIX = [
  { id: "8x12-simple", size_code: "8x12", size_label: "8 x 12 Inch", finish_code: "simple", finish_label: "Simple Frame", price_inr: 399, sku: "RM-DF-8X12-SMP", sort_order: 1 },
  { id: "10x14-simple", size_code: "10x14", size_label: "10 x 14 Inch", finish_code: "simple", finish_label: "Simple Frame", price_inr: 499, sku: "RM-DF-10X14-SMP", sort_order: 2 },
  { id: "12x18-simple", size_code: "12x18", size_label: "12 x 18 Inch", finish_code: "simple", finish_label: "Simple Frame", price_inr: 650, sku: "RM-DF-12X18-SMP", sort_order: 3 },
  { id: "12x18-acrylic", size_code: "12x18", size_label: "12 x 18 Inch", finish_code: "acrylic", finish_label: "Glassless Acrylic Frame (Unbreakable)", price_inr: 850, sku: "RM-DF-12X18-ACR", sort_order: 4 },
  { id: "16x24-simple", size_code: "16x24", size_label: "16 x 24 Inch", finish_code: "simple", finish_label: "Simple Frame", price_inr: 1499, sku: "RM-DF-16X24-SMP", sort_order: 5 },
  { id: "16x24-acrylic", size_code: "16x24", size_label: "16 x 24 Inch", finish_code: "acrylic", finish_label: "Glassless Acrylic Frame (Unbreakable)", price_inr: 1850, sku: "RM-DF-16X24-ACR", sort_order: 6 },
  { id: "18x24-acrylic", size_code: "18x24", size_label: "18 x 24 Inch", finish_code: "acrylic", finish_label: "Glassless Acrylic Frame (Unbreakable)", price_inr: 1950, sku: "RM-DF-18X24-ACR", sort_order: 7 },
  { id: "18x24-temple", size_code: "18x24", size_label: "18 x 24 Inch", finish_code: "temple", finish_label: "Carved Temple Frame (Mandir Edition with Dual Overhead Spotlights & Hanging Brass Ghanti)", price_inr: 5799, sku: "RM-MANDIR-1824", sort_order: 8 },
];

export const DEVOTIONAL_PRODUCTS = [
  {
    id: "dwarkadhish-temple-frame",
    sku: "RM-MANDIR-DWARKA-1824",
    category_id: "carved-temple-18x24",
    title: "Rajadhiraj Dwarkadhish 18x24 Temple Frame with Canopy Lights & Brass Ghanti",
    tagline:
      "Grand carved gold-finish mandir frame with overhead canopy spotlights and hanging brass temple bells (ghanti).",
    description:
      "Bring the divine aura of Dwarka into your home mandir or living room. This 18x24-inch custom temple frame features a rich, high-definition portrait of Shree Rajadhiraj Dwarkadhish set inside an intricate antique gold-embossed frame. Mounted on a sturdy white mandir-style architectural backing with ornate gold cornices, it comes fitted with two warm overhead canopy spotlights that illuminate the portrait from above and two hanging golden temple bells (ghanti) on delicate chains.",
    image_url: "/products/temple-frames/dwarkadhish-18x24-temple-frame.jpg",
    alt_text:
      "Rajadhiraj Dwarkadhish 18x24 carved gold mandir temple photo frame with dual warm overhead canopy spotlights and twin hanging brass ghanti bells",
    default_deity_id: "dwarkadhish",
    is_memorial: false,
    is_temple_edition: true,
    starting_badge: "₹5,799 — Complete Mandir Edition",
    specs: [
      { label: "Inner Photo Size", value: "18 x 24 Inches (with extended temple canopy & base ledge)" },
      { label: "Canopy Lighting", value: "Dual warm-white overhead spotlights built into the top temple arch" },
      { label: "Hardware", value: "Twin metal chains with real brass ghanti (bells) & heavy-duty wall-mount hooks" },
      { label: "Print & Finish", value: "High-definition archival photo print with protective scratch-resistant lamination and carved gold molding" },
      { label: "Customization", value: "Custom deity portraits (Shrinathji, Radha Krishna, Swaminarayan, Ganesha, etc.) and custom nameplate text available" },
    ],
  },
  {
    id: "jalaram-bapa-temple-frame",
    sku: "RM-MANDIR-JALARAM-1824",
    category_id: "devotional-god-sant",
    title: "Shree Jalaram Bapa 18x24 Temple Frame with Canopy Lights & Brass Ghanti",
    tagline:
      "Virpur Jalaram Bapa mandir photo frame with carved gold border, dual overhead spotlights, and hanging brass bells.",
    description:
      "A timeless devotional centerpiece crafted for devotees of Jalaram Bapa. Featuring a vibrant, high-clarity portrait framed in traditional gold filigree, this 18x24-inch temple structure includes a built-in top canopy with dual warm spotlights that cast a serene glow over the portrait, flanked by hanging golden bells (ghanti) and a bottom shelf-style ledge.",
    image_url: "/products/temple-frames/jalaram-bapa-18x24-temple-frame.jpg",
    alt_text:
      "Shree Jalaram Bapa 18x24 carved gold mandir temple photo frame with || જય જલારામ || nameplate, dual overhead spotlights, and hanging brass bells",
    default_deity_id: "jalaram-bapa",
    is_memorial: false,
    is_temple_edition: false,
    starting_badge: "Starting at ₹399",
    specs: [
      { label: "Inner Photo Size", value: "8x12 to 18x24 Inches (Simple, Glassless Acrylic & Mandir Canopy Edition)" },
      { label: "Canopy Lighting", value: "Dual warm overhead spotlights with concealed wiring (18x24 Mandir Edition)" },
      { label: "Hardware", value: "Pair of hanging brass temple bells (ghanti) + sturdy wall-mounting brackets" },
      { label: "Customization", value: "Option to add family name, custom Mantra text (e.g., || જય જલારામ ||), or switch to any Sant/Guru portrait" },
    ],
  },
  {
    id: "memorial-tribute-temple-frame",
    sku: "RM-MANDIR-MEMORIAL-1824",
    category_id: "memorial-tribute",
    title: "Custom Memorial & Pitru Tribute 18x24 Temple Frame (Swargiya Portrait)",
    tagline:
      "Dignified tribute temple frame with photo restoration, custom Gujarati/Hindi/English name & tithi plate, canopy spotlights, and brass bells.",
    description:
      "Honor the cherished memory of your loved ones with dignity and warmth. Crafted by Rajmoti Studio, this 18x24-inch memorial temple frame pairs a professionally retouched and enhanced photo print with a respectful gold-and-white mandir border. Features two soft overhead canopy spotlights, hanging brass bells (ghanti), and a clean bottom plaque customized with the departed soul's name, date, and Hindu calendar Tithi in Gujarati, Hindi, or English.",
    image_url: "/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg",
    alt_text:
      "Custom Memorial & Pitru Tribute 18x24 Swargiya temple photo frame with Gujarati name and Tithi plate, dual canopy spotlights, and brass ghanti bells",
    default_deity_id: null,
    is_memorial: true,
    is_temple_edition: false,
    starting_badge: "Starting at ₹399",
    specs: [
      { label: "Inner Photo Size", value: "8x12 to 18x24 Inches (Simple, Glassless Acrylic & Temple Canopy Edition)" },
      { label: "Free Photo Enhancement", value: "Includes studio-grade color correction, background replacement, and old photo restoration before printing" },
      { label: "Text Customization", value: "Personalized bottom nameplate in Gujarati, Hindi, or English (Name, Swargiya date, and Tithi)" },
      { label: "Lighting & Hardware", value: "Dual warm overhead spotlights + twin hanging brass ghanti bells (18x24 Mandir Edition)" },
    ],
  },
];
