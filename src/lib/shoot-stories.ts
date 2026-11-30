/**
 * RAJMOTI STUDIO — SHOOT STORY CONTENT MODEL & STORE
 *
 * Captures complete editorial photoshoot stories with consent verification,
 * lifecycle management, ordered galleries, related packages and keepsakes.
 */

export type ConsentStatus = "consented" | "pending_consent" | "restricted";
export type StoryLifecycle = "draft" | "review" | "published" | "archived";

export interface StoryImage {
  id: string;
  url: string;
  alt: string;
  caption?: string;
  width: number;
  height: number;
  ratio?: "portrait" | "landscape" | "square" | "editorial";
  display_order: number;
  theme_tag?: string;
  focus_point?: { x: number; y: number }; // 0-100 percentage coordinates
}

export interface StoryReel {
  id: string;
  title: string;
  video_url?: string;
  thumbnail_url: string;
  duration_seconds?: number;
}

export interface RelatedProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  image: string;
  link: string;
}

export interface StoryRevision {
  timestamp: string;
  changed_by: string;
  summary: string;
}

export interface ShootStory {
  id: string;
  slug: string;
  category_slug: "wedding" | "baby" | "maternity" | "family" | string;
  subcategory_slug: string;
  category_name: string;
  subcategory_name: string;
  title: string;
  subtitle: string;
  description: string;
  narrative?: string;
  cover_image: StoryImage;
  gallery_images: StoryImage[];
  reel?: StoryReel;
  theme: string;
  tags: string[];
  occasion: string;
  package_id?: string;
  package_name?: string;
  package_slug?: string;
  package_price?: number;
  consent_status: ConsentStatus;
  consent_verified_at?: string;
  consent_notes?: string;
  client_anonymized_name?: string;
  status: StoryLifecycle;
  related_products: RelatedProduct[];
  revisions: StoryRevision[];
  created_at: string;
  updated_at: string;
}

export const SEED_SHOOT_STORIES: ShootStory[] = [
  {
    id: "story-wedding-mandap-anand-priya",
    slug: "sacred-mandap-vows-saurashtra",
    category_slug: "wedding",
    subcategory_slug: "traditional-mandap",
    category_name: "Wedding & Ceremonies",
    subcategory_name: "Traditional Mandap & Rituals",
    title: "Sacred Mandap Vows & Saurashtra Heritage",
    subtitle: "A traditional Gujarati lagan ceremony in Jetpur celebrating eternal vows, family blessings, and timeless emotion.",
    description: "Photographed under handcrafted floral mandap architecture in Saurashtra, this ceremony captures the reverence of the Hasta Milap, sacred fire circumambulation, and joyful family candids.",
    narrative: "When families celebrate in Saurashtra, tradition and warmth intertwine. We focused on authentic expressions — the quiet gravity of the sacred mantras, elder blessings bestowed with yellow rice, and the tender smiles exchanged between bride and groom as vows were solemnized.",
    cover_image: {
      id: "img-mandap-01",
      url: "/portfolio/wedding-mandap.jpg",
      alt: "Traditional Gujarati wedding ceremony and sacred vows under decorated mandap in Saurashtra",
      caption: "Sacred vows and circumambulation around the holy fire in Jetpur.",
      width: 1200,
      height: 1500,
      ratio: "portrait",
      display_order: 0,
      theme_tag: "Sacred Rituals",
      focus_point: { x: 50, y: 40 },
    },
    gallery_images: [
      {
        id: "img-mandap-01",
        url: "/portfolio/wedding-mandap.jpg",
        alt: "Sacred vows at the mandap",
        caption: "Sacred vows under the traditional Saurashtra floral mandap.",
        width: 1200,
        height: 1500,
        ratio: "portrait",
        display_order: 0,
        theme_tag: "Mandap Ceremony",
      },
      {
        id: "img-mandap-02",
        url: "/products/visuals/royal-wedding-portrait.jpg",
        alt: "Royal Gujarati bridal portrait with traditional jewellery",
        caption: "Bespoke bridal portrait showcasing ancestral Gujarati gold jewellery and intricate silk embroidery.",
        width: 1200,
        height: 1500,
        ratio: "portrait",
        display_order: 1,
        theme_tag: "Bridal Elegance",
      },
      {
        id: "img-mandap-03",
        url: "/portfolio/couple-prewedding.jpg",
        alt: "Golden hour sunset couple portrait in Saurashtra countryside",
        caption: "Quiet sunset intimacy along the Saurashtra countryside during the pre-wedding session.",
        width: 1200,
        height: 1500,
        ratio: "editorial",
        display_order: 2,
        theme_tag: "Golden Hour Romance",
      },
      {
        id: "img-mandap-04",
        url: "/products/visuals/album-flushmount-wedding.jpg",
        alt: "Handcrafted flush-mount wedding album spread",
        caption: "Heirloom lay-flat panoramic spread preserving the day's milestones for generations.",
        width: 1200,
        height: 1500,
        ratio: "landscape",
        display_order: 3,
        theme_tag: "Heirloom Album",
      },
    ],
    reel: {
      id: "reel-wedding-01",
      title: "Vows in Motion: Traditional Gujarati Wedding Teaser",
      thumbnail_url: "/portfolio/wedding-mandap.jpg",
      duration_seconds: 45,
    },
    theme: "Saurashtra Regal Heritage",
    tags: ["wedding", "mandap", "gujarati-tradition", "saurashtra", "bridal", "ceremony"],
    occasion: "Traditional Gujarati Wedding & Reception",
    package_id: "pkg-wedding",
    package_name: "Pre-Wedding & Ceremony Story",
    package_slug: "wedding",
    package_price: 15000,
    consent_status: "consented",
    consent_verified_at: "2026-11-20T10:00:00Z",
    consent_notes: "Written client release signed for public portfolio and studio album display.",
    client_anonymized_name: "Anand & Priya",
    status: "published",
    related_products: [
      {
        id: "FRM-001",
        name: "Royal Heritage Wedding Frame",
        category: "Photo Frames",
        price: 1499,
        image: "/products/frame-sample-wedding.jpg",
        link: "/products/frames/royal-heritage",
      },
      {
        id: "ALB-001",
        name: "Artisan Lay-Flat Flush Mount Wedding Album",
        category: "Albums & Photobooks",
        price: 2999,
        image: "/products/visuals/album-flushmount-wedding.jpg",
        link: "/products/magazines/couple-story",
      },
    ],
    revisions: [
      {
        timestamp: "2026-11-20T10:00:00Z",
        changed_by: "Rajmoti Studio Lead Photographer",
        summary: "Curated 4 highlight photographs and verified client consent release.",
      },
    ],
    created_at: "2026-11-20T10:00:00Z",
    updated_at: "2026-11-25T14:30:00Z",
  },
  {
    id: "story-baby-milestone-dhyey",
    slug: "gentle-infant-milestones-jetpur",
    category_slug: "baby",
    subcategory_slug: "newborn-portraits",
    category_name: "Baby & milestones",
    subcategory_name: "Newborn Portraits",
    title: "Gentle Infant Milestones & Pure Wonder",
    subtitle: "Temperature-controlled, natural-light infant portraiture crafted with patience and gentle pacing at our Jetpur studio.",
    description: "A calm, unhurried baby session that accommodates feeding, resting, and spontaneous toddler smiles in comfortable handcrafted wooden sets.",
    narrative: "Photographing infants requires patience above all else. At Rajmoti Studio, our dedicated nursery studio is kept warm and sanitized. We never rush babies into unnatural poses, allowing their genuine expressions and tiny gestures to shine.",
    cover_image: {
      id: "img-baby-01",
      url: "/portfolio/baby-milestone.jpg",
      alt: "Natural light baby milestone portraiture in Jetpur studio",
      caption: "Innocent gaze and natural warmth in our temperature-controlled Jetpur studio.",
      width: 1200,
      height: 1500,
      ratio: "portrait",
      display_order: 0,
      theme_tag: "Studio Natural Light",
      focus_point: { x: 50, y: 35 },
    },
    gallery_images: [
      {
        id: "img-baby-01",
        url: "/portfolio/baby-milestone.jpg",
        alt: "Baby milestone portrait",
        caption: "Serene infant expression in warm studio light.",
        width: 1200,
        height: 1500,
        ratio: "portrait",
        display_order: 0,
        theme_tag: "Milestone",
      },
      {
        id: "img-baby-02",
        url: "/portfolio/baby/dac390d7fe8c318b8b42-large-dac390d7fe8c.webp",
        alt: "Smiling toddler with star wand",
        caption: "Playful toddler milestone portrait with handcrafted celestial props.",
        width: 1920,
        height: 1255,
        ratio: "editorial",
        display_order: 1,
        theme_tag: "Creative Theme",
      },
      {
        id: "img-baby-03",
        url: "/portfolio/baby/65f7241adf402c114b90-medium-a8cd7d676dcf.webp",
        alt: "Newborn sleeping peacefully on textured knit blanket",
        caption: "Quiet newborn slumber nestled in organic cotton textures.",
        width: 1080,
        height: 720,
        ratio: "landscape",
        display_order: 2,
        theme_tag: "Newborn Sleep",
      },
      {
        id: "img-baby-04",
        url: "/portfolio/baby/fe074abe9cf9c4a7937f-medium-cde0100abed5.webp",
        alt: "First birthday milestone celebration portrait",
        caption: "First birthday celebration captured with pure laughter and joy.",
        width: 1080,
        height: 720,
        ratio: "landscape",
        display_order: 3,
        theme_tag: "First Birthday",
      },
    ],
    theme: "Organic Warmth & Infant Innocence",
    tags: ["baby", "newborn", "milestone", "first-birthday", "studio-portraits", "jetpur"],
    occasion: "Infant Milestone & 1st Birthday",
    package_id: "pkg-baby",
    package_name: "Baby & Milestone Story",
    package_slug: "baby",
    package_price: 3500,
    consent_status: "consented",
    consent_verified_at: "2026-11-18T14:00:00Z",
    consent_notes: "Parental consent verified for public portfolio showcase.",
    client_anonymized_name: "Baby Dhyey & Parents",
    status: "published",
    related_products: [
      {
        id: "FRM-002",
        name: "Storybook Archival Nursery Frame",
        category: "Photo Frames",
        price: 999,
        image: "/portfolio/baby-milestone.jpg",
        link: "/products/frames/tabletop-milestone",
      },
    ],
    revisions: [
      {
        timestamp: "2026-11-18T14:00:00Z",
        changed_by: "Studio Operations",
        summary: "Created story with parental consent verification.",
      },
    ],
    created_at: "2026-11-18T14:00:00Z",
    updated_at: "2026-11-22T09:15:00Z",
  },
  {
    id: "story-family-heritage-patel",
    slug: "three-generations-jetpur-legacy",
    category_slug: "family",
    subcategory_slug: "three-generation-portrait",
    category_name: "Family",
    subcategory_name: "Three-Generation Portraits",
    title: "Three Generations of Jetpur Family Heritage",
    subtitle: "Honouring elders, shared laughter, and roots that anchor generations together in Saurashtra.",
    description: "Preserving the lineage and shared bonds of Gujarati families across three generations, from grandparents to grandchildren.",
    narrative: "Since 1982, Rajmoti Studio has been privileged to photograph Gujarat families through the seasons of life. In this session, the grandparents' blessings meet the joyful energy of their grandchildren, creating an irreplaceable heirloom for their home.",
    cover_image: {
      id: "img-family-01",
      url: "/portfolio/family-heritage.jpg",
      alt: "Multi-generational family portrait in Jetpur studio",
      caption: "Generational warmth and laughter preserved for family archives.",
      width: 1200,
      height: 1500,
      ratio: "portrait",
      display_order: 0,
      theme_tag: "Family Heritage",
      focus_point: { x: 50, y: 35 },
    },
    gallery_images: [
      {
        id: "img-family-01",
        url: "/portfolio/family-heritage.jpg",
        alt: "Generational family portrait",
        caption: "Elder blessings and family unity in calibrated studio lighting.",
        width: 1200,
        height: 1500,
        ratio: "portrait",
        display_order: 0,
        theme_tag: "Family Heritage",
      },
      {
        id: "img-family-02",
        url: "/portfolio/family/8078c206caa42114f4da-large-03fae45dbaa3.webp",
        alt: "Grandparents and grandchildren candid moment",
        caption: "Tender moments of story-telling between grandparents and grandchildren.",
        width: 1920,
        height: 1255,
        ratio: "editorial",
        display_order: 1,
        theme_tag: "Generational Bond",
      },
      {
        id: "img-family-03",
        url: "/portfolio/family/a9c03d4682cf0ea51fcf-medium-88b8452f3558.webp",
        alt: "Formal studio family portrait with grandparents",
        caption: "Distinguished family heirloom portrait suitable for large living room display.",
        width: 1080,
        height: 720,
        ratio: "landscape",
        display_order: 2,
        theme_tag: "Formal Heirloom",
      },
    ],
    theme: "Generational Rootedness & Heritage",
    tags: ["family", "three-generations", "heritage", "grandparents", "jetpur", "anniversary"],
    occasion: "Silver Jubilee & Family Reunion",
    package_id: "pkg-family",
    package_name: "Heritage Family Legacy",
    package_slug: "family",
    package_price: 6500,
    consent_status: "consented",
    consent_verified_at: "2026-11-15T11:30:00Z",
    consent_notes: "Signed studio display release from family representative.",
    client_anonymized_name: "Patel Family",
    status: "published",
    related_products: [
      {
        id: "FRM-003",
        name: "Teak Wood Grand Living Room Frame (16×24)",
        category: "Wall Heirloom Frames",
        price: 2499,
        image: "/products/visuals/frame-teak-living-room.jpg",
        link: "/products/frames/teak-grand-heirloom",
      },
    ],
    revisions: [
      {
        timestamp: "2026-11-15T11:30:00Z",
        changed_by: "Rajmoti Studio Lead",
        summary: "Created three-generation story and configured teak heirloom cross-sell.",
      },
    ],
    created_at: "2026-11-15T11:30:00Z",
    updated_at: "2026-11-24T16:00:00Z",
  },
  {
    id: "story-maternity-grace-mansi",
    slug: "gentle-maternal-grace-anticipation",
    category_slug: "maternity",
    subcategory_slug: "indoor-maternity",
    category_name: "Maternity",
    subcategory_name: "Studio Maternity",
    title: "Maternal Grace & Quiet Anticipation",
    subtitle: "Subtle silhouettes, warm natural tones, and tender couple embrace celebrating new life.",
    description: "An intimate, artistic maternity session focusing on maternal warmth, peaceful anticipation, and couple connection.",
    narrative: "Motherhood begins with quiet reverence. We use soft directional lighting that sculpts gentle contours while maintaining total comfort. Every pose is natural and supportive, celebrating this fleeting chapter before baby arrives.",
    cover_image: {
      id: "img-mat-01",
      url: "/portfolio/maternity-grace.jpg",
      alt: "Warm studio maternity portrait in Jetpur",
      caption: "Gentle studio warmth celebrating the beauty of motherhood.",
      width: 1200,
      height: 1500,
      ratio: "portrait",
      display_order: 0,
      theme_tag: "Maternal Silhouette",
      focus_point: { x: 50, y: 35 },
    },
    gallery_images: [
      {
        id: "img-mat-01",
        url: "/portfolio/maternity-grace.jpg",
        alt: "Maternity grace portrait",
        caption: "Tender maternal portrait in warm natural tones.",
        width: 1200,
        height: 1500,
        ratio: "portrait",
        display_order: 0,
        theme_tag: "Silhouette",
      },
      {
        id: "img-mat-02",
        url: "/portfolio/maternity/9ea4868277a6b703a682-medium-7b857711de2b.webp",
        alt: "Studio maternity quiet reflection",
        caption: "Serene reflection celebrating the quiet anticipation of motherhood.",
        width: 1080,
        height: 720,
        ratio: "landscape",
        display_order: 1,
        theme_tag: "Reflection",
      },
      {
        id: "img-mat-03",
        url: "/portfolio/maternity/b8150e4ecb996dd94bc5-medium-38d9b5e35786.webp",
        alt: "Couple maternity embrace",
        caption: "Shared joy and tender partnership as parents anticipate their newborn.",
        width: 1080,
        height: 720,
        ratio: "landscape",
        display_order: 2,
        theme_tag: "Couple Embrace",
      },
    ],
    theme: "Intimate Maternal Warmth",
    tags: ["maternity", "motherhood", "couple-maternity", "studio-maternity", "jetpur"],
    occasion: "Maternity Milestone",
    package_id: "pkg-maternity",
    package_name: "Maternity Grace Collection",
    package_slug: "maternity",
    package_price: 4500,
    consent_status: "consented",
    consent_verified_at: "2026-11-19T16:00:00Z",
    consent_notes: "Client signed consent for portfolio display.",
    client_anonymized_name: "Mansi & Hardik",
    status: "published",
    related_products: [
      {
        id: "FRM-004",
        name: "Classic Gold Bevel Archival Frame (12×18)",
        category: "Photo Frames",
        price: 1299,
        image: "/portfolio/maternity-grace.jpg",
        link: "/products/frames/gold-bevel-maternity",
      },
    ],
    revisions: [
      {
        timestamp: "2026-11-19T16:00:00Z",
        changed_by: "Lead Stylist",
        summary: "Published story with verified consent.",
      },
    ],
    created_at: "2026-11-19T16:00:00Z",
    updated_at: "2026-11-23T11:00:00Z",
  },
];

const STORAGE_KEY = "rajmoti:shoot_stories:v1";

/**
 * Load shoot stories from localStorage or seed fallbacks.
 */
export function getStoredStories(): ShootStory[] {
  if (typeof window === "undefined") return SEED_SHOOT_STORIES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_SHOOT_STORIES));
      return SEED_SHOOT_STORIES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_SHOOT_STORIES;
  } catch {
    return SEED_SHOOT_STORIES;
  }
}

/**
 * Save shoot stories to browser local storage.
 */
export function saveStories(stories: ShootStory[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stories));
  } catch (err) {
    console.error("Failed to persist shoot stories to localStorage:", err);
  }
}

/**
 * Get published stories filtered by optional category, theme, or search.
 */
export function getPublishedStories(filter?: {
  category?: string;
  theme?: string;
  occasion?: string;
  query?: string;
}): ShootStory[] {
  const all = getStoredStories();
  return all.filter((story) => {
    // Only published and consented stories are ever public
    if (story.status !== "published" || story.consent_status !== "consented") return false;

    if (filter?.category && story.category_slug !== filter.category) return false;
    if (filter?.theme && story.theme.toLowerCase() !== filter.theme.toLowerCase()) return false;
    if (filter?.occasion && !story.occasion.toLowerCase().includes(filter.occasion.toLowerCase())) return false;
    if (filter?.query) {
      const q = filter.query.toLowerCase();
      const haystack = [
        story.title,
        story.subtitle,
        story.description,
        story.theme,
        story.occasion,
        ...story.tags,
      ].join(" ").toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Get a specific shoot story by its slug or ID.
 */
export function getStoryBySlug(slugOrId: string): ShootStory | null {
  const all = getStoredStories();
  return all.find((s) => s.slug === slugOrId || s.id === slugOrId) ?? null;
}
