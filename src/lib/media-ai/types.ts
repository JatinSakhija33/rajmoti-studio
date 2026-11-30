/**
 * RAJMOTI STUDIO — AI-ASSISTED MEDIA ORGANIZATION SYSTEM
 * Comprehensive types for automated classification, perceptual hashing,
 * quality inspection, semantic retrieval, and editorial approval workflow.
 */

export type MediaCategory =
  | "baby"
  | "maternity"
  | "family"
  | "wedding"
  | "pre_wedding"
  | "portraits"
  | "devotional"
  | "events";

export type ApprovalStatus =
  | "pending_review"
  | "approved"
  | "rejected"
  | "published";

export interface TechnicalQualityMetrics {
  sharpness_score: number; // 0-100 (high = crisp focus)
  exposure_score: number; // 0-100 (50-85 = optimal balance, <35 = underexposed, >90 = blown highlights)
  is_blurry: boolean;
  is_improper_exposure: boolean;
  blur_reason?: string;
  exposure_reason?: string;
}

export interface ColorPalette {
  dominant: string; // Hex color (e.g. "#F4EBD9")
  palette: string[]; // 4 complementary hex colors
  warmth: "warm" | "neutral" | "cool";
  mood_description: string;
}

export interface MediaAnalysisRecord {
  id: string; // Unique photo ID
  file_name: string;
  original_url: string;
  thumbnail_url: string;
  width: number;
  height: number;
  file_size_bytes: number;
  captured_at?: string; // ISO date from EXIF
  shoot_group_id?: string; // Shoot/session cluster ID

  // Auto-Classification
  category_suggestion: {
    primary: MediaCategory;
    confidence: number; // 0-100
    alternatives: Array<{ category: MediaCategory; confidence: number }>;
  };

  // Visual Setup, Themes & Props
  theme_suggestions: string[]; // e.g. "Ivory Teddy Bear", "Blue Krishna", "Royal Rajwadi"
  subjects_detected: string[]; // e.g. "Infant", "Mother", "Grandparents", "Couple"
  props_detected: string[]; // e.g. "Wooden Cradle", "Floral Hoop", "Peacock Feather"
  color_palette: ColorPalette;

  // Technical Assessment & Hero Suitability
  quality: TechnicalQualityMetrics;
  hero_score: number; // 0-100 composite
  is_hero_candidate: boolean; // Recommended for cover/portfolio hero

  // Deduplication & Burst Grouping
  perceptual_hash: string; // 64-bit dHash string (16 hex chars)
  near_duplicate_cluster_id?: string;
  is_duplicate_or_burst: boolean;

  // Accessibility & Multilingual Captions
  suggested_captions: {
    en: string;
    gu: string;
    alt_text: string;
  };

  // Product Upsell Recommendations
  suggested_products: Array<{
    product_name: string; // e.g. "20×30 Imperial Teak Frame", "12×18 Flush Album"
    reason: string;
  }>;

  // Semantic Concepts Vector Representation
  semantic_tags: string[];
  semantic_embedding_hash: string;

  // Editorial Approval Pipeline (Human-in-the-Loop)
  approval_status: ApprovalStatus;
  user_override_category?: MediaCategory;
  user_tags?: string[];
  reviewed_by?: string;
  reviewed_at?: string;
}

export interface DuplicateCluster {
  cluster_id: string;
  primary_hero_id: string; // Recommended sharpest hero
  photos: MediaAnalysisRecord[];
  hamming_distance: number;
}

export interface ShootGroup {
  group_id: string;
  title: string;
  date: string;
  photo_count: number;
  hero_photo_url: string;
  category: MediaCategory;
  photos: MediaAnalysisRecord[];
}

export interface SemanticSearchResult {
  photo: MediaAnalysisRecord;
  similarity_score: number; // 0-100
  matched_concepts: string[];
  highlight_reason: string;
}
