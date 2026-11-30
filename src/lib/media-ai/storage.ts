import type { MediaAnalysisRecord, ShootGroup } from "./types";

const STORAGE_KEYS = {
  RECORDS: "rajmoti_media_ai_records",
};

export const SEED_MEDIA_AI_RECORDS: MediaAnalysisRecord[] = [
  {
    id: "media_baby_teddy_01",
    file_name: "RAJ_BABY_TEDDY_0142.JPG",
    original_url: "https://images.unsplash.com/photo-1544126592-807ade215a0b?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1544126592-807ade215a0b?auto=format&fit=crop&w=400&q=75",
    width: 4200,
    height: 2800,
    file_size_bytes: 8400000,
    captured_at: "2026-11-15T11:20:00Z",
    shoot_group_id: "shoot_aavya_1st_bday",
    category_suggestion: {
      primary: "baby",
      confidence: 97,
      alternatives: [
        { category: "portraits", confidence: 45 },
        { category: "events", confidence: 30 },
      ],
    },
    theme_suggestions: ["Ivory Teddy Bear", "First Birthday Setup", "Minimalist Warm Cream"],
    subjects_detected: ["Baby Boy", "One Year Milestone"],
    props_detected: ["Giant Ivory Teddy Bear", "Wooden Number 1", "Pastel Balloons", "Woven Wool Rug"],
    color_palette: {
      dominant: "#F4EBD9",
      palette: ["#F4EBD9", "#D8C7B5", "#8E7C68", "#FFFFFF"],
      warmth: "warm",
      mood_description: "Gentle ivory warm tones with soft natural studio diffusion.",
    },
    quality: {
      sharpness_score: 94,
      exposure_score: 78,
      is_blurry: false,
      is_improper_exposure: false,
    },
    hero_score: 93,
    is_hero_candidate: true,
    perceptual_hash: "a4f891b0c3d4e5f6",
    is_duplicate_or_burst: false,
    suggested_captions: {
      en: "Sweet one-year milestone in an ivory teddy bear dream setup.",
      gu: "એક વર્ષના બાળકનો મનોહર આઇવરી ટેડી બેર થીમ ફોટોશૂટ.",
      alt_text: "Baby photoshoot with ivory teddy bear first birthday milestone theme, Rajmoti Studio Jetpur.",
    },
    suggested_products: [
      {
        product_name: "12×18 Flush-Mount Storybook Album",
        reason: "Ideal multi-spread layout for 1st birthday theme expressions.",
      },
      {
        product_name: "High-Gloss Beveled Acrylic Wall Art",
        reason: "Accentuates soft pastel colors and bright nursery room wall display.",
      },
    ],
    semantic_tags: ["ivory teddy bear", "first birthday setup", "baby milestone", "cream", "balloons", "one year"],
    semantic_embedding_hash: "emb_baby_teddy_9981",
    approval_status: "approved",
  },
  {
    id: "media_baby_krishna_02",
    file_name: "RAJ_BABY_KRISHNA_0201.JPG",
    original_url: "https://images.unsplash.com/photo-1519689680058-324335c77eba?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1519689680058-324335c77eba?auto=format&fit=crop&w=400&q=75",
    width: 4000,
    height: 2667,
    file_size_bytes: 7800000,
    captured_at: "2026-11-18T10:30:00Z",
    shoot_group_id: "shoot_dhwanit_krishna",
    category_suggestion: {
      primary: "baby",
      confidence: 99,
      alternatives: [
        { category: "devotional", confidence: 75 },
        { category: "portraits", confidence: 40 },
      ],
    },
    theme_suggestions: ["Blue Krishna baby theme", "Bal Gopal Janmashtami", "Traditional Devotional Setup"],
    subjects_detected: ["Baby Boy", "Bal Gopal"],
    props_detected: ["Golden Flute (Bansuri)", "Peacock Feather (Mor Pankh)", "Terracotta Butter Pot (Matki)", "Yellow Silk Dhoti"],
    color_palette: {
      dominant: "#1B3B6F",
      palette: ["#1B3B6F", "#F2BB05", "#D84A38", "#2E7D32"],
      warmth: "warm",
      mood_description: "Rich royal Krishna blue paired with golden yellow accents.",
    },
    quality: {
      sharpness_score: 96,
      exposure_score: 82,
      is_blurry: false,
      is_improper_exposure: false,
    },
    hero_score: 95,
    is_hero_candidate: true,
    perceptual_hash: "7c3b99a1f2e48d50",
    is_duplicate_or_burst: false,
    suggested_captions: {
      en: "Divine Bal Gopal avatar in signature Blue Krishna baby theme.",
      gu: "ભગવાન શ્રીકૃષ્ણના બાળ સ્વરૂપમાં મોહક ફોટોશૂટ - બાલ ગોપાલ થીમ.",
      alt_text: "Blue Krishna baby theme photoshoot with peacock feather and golden flute at Rajmoti Studio Jetpur.",
    },
    suggested_products: [
      {
        product_name: "20×30 Imperial Teak Wood Wall Frame",
        reason: "Vibrant devotional aesthetic worthy of a grand family worship room or living room.",
      },
    ],
    semantic_tags: ["blue krishna baby theme", "bal gopal", "peacock feather", "flute", "butter pot", "janmashtami"],
    semantic_embedding_hash: "emb_baby_krishna_7712",
    approval_status: "approved",
  },
  {
    id: "media_family_grandparents_03",
    file_name: "RAJ_FAMILY_HERITAGE_0088.JPG",
    original_url: "https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=400&q=75",
    width: 4500,
    height: 3000,
    file_size_bytes: 9800000,
    captured_at: "2026-11-20T16:00:00Z",
    shoot_group_id: "shoot_patel_50th_anniversary",
    category_suggestion: {
      primary: "family",
      confidence: 98,
      alternatives: [
        { category: "events", confidence: 50 },
        { category: "portraits", confidence: 45 },
      ],
    },
    theme_suggestions: ["Family portrait with grandparents", "Three Generations Legacy", "Traditional Heritage"],
    subjects_detected: ["Grandparents", "Parents", "Three Grandchildren"],
    props_detected: ["Carved Teak Heritage Bench", "Traditional Silk Zari Sarees", "Antique Brass Urli"],
    color_palette: {
      dominant: "#4A2810",
      palette: ["#4A2810", "#D4AF37", "#8C1D40", "#F7F3E9"],
      warmth: "warm",
      mood_description: "Dignified dark teak wood and antique gold tones.",
    },
    quality: {
      sharpness_score: 92,
      exposure_score: 80,
      is_blurry: false,
      is_improper_exposure: false,
    },
    hero_score: 92,
    is_hero_candidate: true,
    perceptual_hash: "e5a2b1c4d9876543",
    is_duplicate_or_burst: false,
    suggested_captions: {
      en: "Generational bonding: timeless family portrait with grandparents on their Golden Jubilee.",
      gu: "દાદા-દાદી અને પરિવાર સાથેની સ્નેહભરી પેઢીઓની અમર સ્મૃતિ.",
      alt_text: "Large multigenerational family portrait with grandparents, Rajmoti Studio Jetpur.",
    },
    suggested_products: [
      {
        product_name: "20×30 Imperial Teak Wood Wall Frame",
        reason: "Substantial heirloom wall portrait with archival canvas print.",
      },
    ],
    semantic_tags: ["family portrait with grandparents", "three generations", "heritage", "elders", "anniversary"],
    semantic_embedding_hash: "emb_family_grandparents_4410",
    approval_status: "approved",
  },
  {
    id: "media_maternity_blackdress_04",
    file_name: "RAJ_MATERNITY_GLAM_0109.JPG",
    original_url: "https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&w=400&q=75",
    width: 3800,
    height: 2533,
    file_size_bytes: 7200000,
    captured_at: "2026-11-22T14:45:00Z",
    shoot_group_id: "shoot_dr_priya_maternity",
    category_suggestion: {
      primary: "maternity",
      confidence: 96,
      alternatives: [
        { category: "portraits", confidence: 60 },
      ],
    },
    theme_suggestions: ["Maternity photos in a black dress", "Dark Studio Silhouette", "Editorial Monochrome Glamour"],
    subjects_detected: ["Expecting Mother", "Mother-to-be"],
    props_detected: ["Fitted Velvet Black Gown", "Chiffon Trail Fabric", "Directional Rim Lighting"],
    color_palette: {
      dominant: "#121212",
      palette: ["#121212", "#3A3A3A", "#C2A68D", "#FFFFFF"],
      warmth: "neutral",
      mood_description: "High-contrast dramatic lighting celebrating feminine grace.",
    },
    quality: {
      sharpness_score: 91,
      exposure_score: 75,
      is_blurry: false,
      is_improper_exposure: false,
    },
    hero_score: 90,
    is_hero_candidate: true,
    perceptual_hash: "1122334455667788",
    is_duplicate_or_burst: false,
    suggested_captions: {
      en: "Sophisticated maternity portraits in a sleek black dress celebrating motherhood.",
      gu: "માતૃત્વનો ગર્વ અને લાવણ્ય - બ્લેક ડ્રેસ સ્ટુડિયો ફોટોશૂટ.",
      alt_text: "Maternity photos in a black dress with dramatic rim lighting, Rajmoti Studio Jetpur.",
    },
    suggested_products: [
      {
        product_name: "16×24 Gallery Canvas Wrap",
        reason: "Fine-art texture enriches low-key black velvet tones.",
      },
    ],
    semantic_tags: ["maternity photos in a black dress", "pregnancy silhouette", "editorial", "black gown"],
    semantic_embedding_hash: "emb_maternity_blackdress_1109",
    approval_status: "approved",
  },
  {
    id: "media_baby_teddy_burst_01_alt",
    file_name: "RAJ_BABY_TEDDY_0143.JPG",
    original_url: "https://images.unsplash.com/photo-1544126592-807ade215a0b?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1544126592-807ade215a0b?auto=format&fit=crop&w=400&q=75",
    width: 4200,
    height: 2800,
    file_size_bytes: 8350000,
    captured_at: "2026-11-15T11:20:02Z",
    shoot_group_id: "shoot_aavya_1st_bday",
    category_suggestion: {
      primary: "baby",
      confidence: 96,
      alternatives: [{ category: "portraits", confidence: 45 }],
    },
    theme_suggestions: ["Ivory Teddy Bear", "First Birthday Setup"],
    subjects_detected: ["Baby Boy"],
    props_detected: ["Giant Ivory Teddy Bear"],
    color_palette: {
      dominant: "#F4EBD9",
      palette: ["#F4EBD9", "#D8C7B5", "#8E7C68", "#FFFFFF"],
      warmth: "warm",
      mood_description: "Burst alternative angle of ivory teddy setup.",
    },
    quality: {
      sharpness_score: 86, // Slightly softer than photo 1 (94)
      exposure_score: 78,
      is_blurry: false,
      is_improper_exposure: false,
    },
    hero_score: 83,
    is_hero_candidate: false,
    perceptual_hash: "a4f891b0c3d4e5f7", // Hamming distance 1 from photo 1 ("...f6" vs "...f7")
    is_duplicate_or_burst: true,
    suggested_captions: {
      en: "Ivory teddy burst alternative capture.",
      gu: "આઇવરી ટેડી બર્સ્ટ શોટ.",
      alt_text: "Baby photoshoot alternative burst angle.",
    },
    suggested_products: [],
    semantic_tags: ["ivory teddy bear", "first birthday setup"],
    semantic_embedding_hash: "emb_baby_teddy_9981",
    approval_status: "pending_review",
  },
  {
    id: "media_defect_blur_sample",
    file_name: "RAJ_WEDDING_CANDID_BLUR_099.JPG",
    original_url: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=400&q=75",
    width: 3600,
    height: 2400,
    file_size_bytes: 5200000,
    captured_at: "2026-11-21T21:10:00Z",
    shoot_group_id: "shoot_wedding_dance_sangeet",
    category_suggestion: {
      primary: "wedding",
      confidence: 85,
      alternatives: [{ category: "events", confidence: 60 }],
    },
    theme_suggestions: ["Sangeet Dance Performance"],
    subjects_detected: ["Dancers", "Couple"],
    props_detected: ["Dance Stage", "Fairy Lights"],
    color_palette: {
      dominant: "#221105",
      palette: ["#221105", "#FFAA33", "#440011", "#FFFFFF"],
      warmth: "warm",
      mood_description: "Night lighting with motion blur.",
    },
    quality: {
      sharpness_score: 28, // Flagged as blurry!
      exposure_score: 70,
      is_blurry: true,
      is_improper_exposure: false,
      blur_reason: "Severe camera shake or misfocused subject.",
    },
    hero_score: 35,
    is_hero_candidate: false,
    perceptual_hash: "9988776655443322",
    is_duplicate_or_burst: false,
    suggested_captions: {
      en: "Fast sangeet dance motion capture.",
      gu: "સંગીત નૃત્ય પળ.",
      alt_text: "Wedding sangeet dance performance.",
    },
    suggested_products: [],
    semantic_tags: ["wedding", "sangeet", "dance"],
    semantic_embedding_hash: "emb_wedding_dance_099",
    approval_status: "rejected",
  },
];

export interface MediaAiRepositoryState {
  records: MediaAnalysisRecord[];
}

export function loadMediaAiState(): MediaAiRepositoryState {
  if (typeof window === "undefined") {
    return { records: SEED_MEDIA_AI_RECORDS };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECORDS);
    return raw ? { records: JSON.parse(raw) } : { records: SEED_MEDIA_AI_RECORDS };
  } catch {
    return { records: SEED_MEDIA_AI_RECORDS };
  }
}

export function persistMediaAiState(state: MediaAiRepositoryState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(state.records));
  } catch (err) {
    console.warn("Failed to persist Media AI state to localStorage", err);
  }
}
