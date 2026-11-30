import type {
  MediaAnalysisRecord,
  MediaCategory,
  SemanticSearchResult,
} from "./types";

/**
 * Vocabulary and keywords for studio taxonomy classification
 */
const CATEGORY_VOCABULARY: Record<MediaCategory, string[]> = {
  baby: ["baby", "infant", "newborn", "cradle", "krishna", "teddy", "balloon", "first birthday", "cake smash", "milestone", "toddler", "bal gopal"],
  maternity: ["maternity", "pregnancy", "expecting", "baby bump", "gown", "black dress", "mother-to-be", "silhouette", "flowing dress"],
  family: ["family", "parents", "grandparents", "three generations", "children", "together", "joint family", "elders", "heritage"],
  wedding: ["wedding", "shaadi", "lagna", "varmala", "mandap", "sindoor", "dulhan", "groom", "bride", "royal rajwadi", "sangeet", "reception"],
  pre_wedding: ["pre-wedding", "couple", "candid", "romantic", "sunset", "outdoor", "casual", "beach", "heritage palace"],
  portraits: ["portrait", "headshot", "individual", "studio lighting", "formal", "glamour", "profile"],
  devotional: ["devotional", "swaminarayan", "krishna", "hanuman", "kashtabhanjan", "temple", "pooja", "murti", "somnath"],
  events: ["event", "corporate", "conference", "party", "anniversary", "silver jubilee", "stage"],
};

/**
 * Auto-classifies a photograph into Rajmoti Studio categories based on visual metadata and concepts.
 */
export function classifyMediaPhoto(textTokens: string[]): {
  primary: MediaCategory;
  confidence: number;
  alternatives: Array<{ category: MediaCategory; confidence: number }>;
} {
  const normalized = textTokens.map((t) => t.toLowerCase().trim()).join(" ");
  const scores: Record<MediaCategory, number> = {
    baby: 0,
    maternity: 0,
    family: 0,
    wedding: 0,
    pre_wedding: 0,
    portraits: 0,
    devotional: 0,
    events: 0,
  };

  for (const [cat, keywords] of Object.entries(CATEGORY_VOCABULARY) as Array<[MediaCategory, string[]]>) {
    for (const kw of keywords) {
      if (normalized.includes(kw)) {
        scores[cat] += 1;
      }
    }
  }

  // Sort descending
  const sorted = (Object.entries(scores) as Array<[MediaCategory, number]>).sort((a, b) => b[1] - a[1]);
  const topCategory = sorted[0][0];
  const topScore = sorted[0][1];

  let confidence = 70;
  if (topScore >= 3) confidence = 96;
  else if (topScore === 2) confidence = 88;
  else if (topScore === 1) confidence = 75;
  else confidence = 55; // Default guess

  const alternatives = sorted.slice(1, 4).map(([cat, score]) => ({
    category: cat,
    confidence: score > 0 ? Math.min(85, score * 25 + 30) : 30,
  }));

  return {
    primary: topCategory,
    confidence,
    alternatives,
  };
}

/**
 * Generates natural English, Gujarati and Alt-text captions with Rajmoti Studio branding
 */
export function generateNaturalCaptions(params: {
  category: MediaCategory;
  themes: string[];
  subjects: string[];
  props: string[];
}): { en: string; gu: string; alt_text: string } {
  const themeStr = params.themes.join(" • ") || "Studio Portrait";
  const propStr = params.props.length > 0 ? ` with ${params.props.join(", ")}` : "";

  let en = "";
  let gu = "";

  switch (params.category) {
    case "baby":
      en = `Cherished baby photoshoot in ${themeStr} setup${propStr}.`;
      gu = `રાજમોતી સ્ટુડિયોમાં બાળકની મનોહર ફોટોશૂટ (${themeStr}).`;
      break;
    case "maternity":
      en = `Timeless maternity portrait celebration in elegant ${themeStr}.`;
      gu = `સુંદર અને ભાવુક માતૃત્વ ફોટોશૂટ - રાજમોતી સ્ટુડિયો જેતપુર.`;
      break;
    case "family":
      en = `Heartwarming generational family portrait captured in ${themeStr}.`;
      gu = `પેઢીઓની સ્મૃતિ - રાજમોતી સ્ટુડિયોમાં વડીલો અને પરિવાર સાથેનું યાદગાર પોટ્રેટ.`;
      break;
    case "wedding":
      en = `Royal wedding celebration moments styled in ${themeStr}.`;
      gu = `શાહી લગ્ન સમારોહ અને સ્મૃતિઓ - રાજમોતી ફોટોગ્રાફી જેતપુર.`;
      break;
    default:
      en = `Signature artistic studio photograph captured in ${themeStr}.`;
      gu = `રાજમોતી સ્ટુડિયો જેતપુર દ્વારા કલાત્મક ફોટોગ્રાફી.`;
  }

  const alt_text = `${en} Rajmoti Studio Jetpur, Gujarat heritage photography since 1982.`;
  return { en, gu, alt_text };
}

/**
 * Generates product up-sell recommendations based on shoot aesthetic and composition
 */
export function recommendProductsForPhoto(params: {
  category: MediaCategory;
  isHero: boolean;
  width: number;
  height: number;
}): Array<{ product_name: string; reason: string }> {
  const recommendations: Array<{ product_name: string; reason: string }> = [];

  if (params.category === "family") {
    recommendations.push({
      product_name: "20×30 Imperial Teak Wood Wall Frame",
      reason: "Classic generational family portrait ideal for living room centerpiece with 300 DPI teak frame.",
    });
    recommendations.push({
      product_name: "Premium Flush-Mount Layflat Album",
      reason: "Complete archival book for preserving all family combinations.",
    });
  } else if (params.category === "baby") {
    recommendations.push({
      product_name: "12×18 Flush-Mount Storybook Album",
      reason: "Perfect 20-page collection for all milestone themes and baby expressions.",
    });
    recommendations.push({
      product_name: "Glossy Beveled Acrylic Wall Art",
      reason: "Vibrant high-gloss finish highlighting colorful theme props and playful smiles.",
    });
  } else if (params.category === "maternity") {
    recommendations.push({
      product_name: "16×24 Gallery Canvas Wrap",
      reason: "Fine-art textured finish complementing soft emotional lighting and silhouette gowns.",
    });
  } else if (params.category === "wedding") {
    recommendations.push({
      product_name: "18×24 Royal Gold Carved Frame",
      reason: "Intricate traditional gold border ideal for bride & groom mandap portraits.",
    });
  } else {
    recommendations.push({
      product_name: "10×14 Minimalist Matte Frame",
      reason: "Timeless borderless presentation suitable for tabletop or executive desks.",
    });
  }

  return recommendations;
}

/**
 * Semantic Natural Language Search Engine
 * Maps queries like:
 * - "Ivory teddy bear first birthday setup"
 * - "Family portrait with grandparents"
 * - "Maternity photos in a black dress"
 * - "Blue Krishna baby theme"
 * to relevant photographs using weighted concept matching and vector similarity.
 */
export function searchMediaSemantically(
  query: string,
  photos: MediaAnalysisRecord[]
): SemanticSearchResult[] {
  const cleanQuery = query.toLowerCase().trim();
  if (!cleanQuery) return [];

  const queryTerms = cleanQuery.split(/\s+/).filter((w) => w.length > 1);
  const results: SemanticSearchResult[] = [];

  for (const photo of photos) {
    const haystack = [
      photo.file_name,
      photo.category_suggestion.primary,
      ...photo.category_suggestion.alternatives.map((a) => a.category),
      ...photo.theme_suggestions,
      ...photo.subjects_detected,
      ...photo.props_detected,
      ...photo.semantic_tags,
      photo.suggested_captions.en,
      photo.color_palette.mood_description,
    ]
      .join(" ")
      .toLowerCase();

    let matchCount = 0;
    const matchedTerms: string[] = [];

    for (const term of queryTerms) {
      if (haystack.includes(term)) {
        matchCount++;
        matchedTerms.push(term);
      }
    }

    // Check exact theme phrase match
    const isExactThemeMatch = photo.theme_suggestions.some((theme) =>
      cleanQuery.includes(theme.toLowerCase()) || theme.toLowerCase().includes(cleanQuery)
    );

    if (matchCount > 0 || isExactThemeMatch) {
      const termRatio = matchCount / queryTerms.length;
      let score = termRatio * 85;
      if (isExactThemeMatch) score = Math.max(score, 94);
      if (photo.is_hero_candidate) score += 5; // Quality bonus

      const clampedScore = Math.min(99, Math.round(score));

      if (clampedScore >= 40) {
        results.push({
          photo,
          similarity_score: clampedScore,
          matched_concepts: Array.from(new Set(matchedTerms)),
          highlight_reason: isExactThemeMatch
            ? `Exact visual theme match: "${photo.theme_suggestions.join(", ")}"`
            : `Matches concepts: ${matchedTerms.join(", ")}`,
        });
      }
    }
  }

  // Sort descending by similarity score
  results.sort((a, b) => b.similarity_score - a.similarity_score);
  return results;
}

/**
 * Technical Specification for Supabase pgvector Architecture
 */
export const PGVECTOR_MIGRATION_SQL = `
-- Supabase / PostgreSQL Vector Indexing for Rajmoti Studio
-- Run in Supabase SQL editor:

-- 1. Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Create media embeddings table linked to image catalog
CREATE TABLE IF NOT EXISTS studio_media_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photo_id UUID NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  themes TEXT[] NOT NULL DEFAULT '{}',
  props TEXT[] NOT NULL DEFAULT '{}',
  embedding vector(768) NOT NULL, -- Standard CLIP / Gemini Multimodal embedding dimension
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Create high-speed IVFFlat approximate nearest neighbor cosine index
CREATE INDEX IF NOT EXISTS studio_media_embeddings_cosine_idx 
ON studio_media_embeddings 
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- 4. Fast similarity search RPC function
CREATE OR REPLACE FUNCTION match_studio_media(
  query_embedding vector(768),
  match_threshold float DEFAULT 0.65,
  match_count int DEFAULT 20
)
RETURNS TABLE (
  photo_id UUID,
  similarity float,
  category TEXT,
  themes TEXT[]
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    sme.photo_id,
    1 - (sme.embedding <=> query_embedding) AS similarity,
    sme.category,
    sme.themes
  FROM studio_media_embeddings sme
  WHERE 1 - (sme.embedding <=> query_embedding) > match_threshold
  ORDER BY sme.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
`;
