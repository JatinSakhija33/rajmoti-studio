import test from "node:test";
import assert from "node:assert/strict";

import {
  computeDHashFromMatrix,
  computeHammingDistance,
  clusterNearDuplicates,
  analyzeTechnicalQuality,
  calculateHeroScore,
} from "../src/lib/media-ai/quality-engine.ts";

import {
  classifyMediaPhoto,
  generateNaturalCaptions,
  recommendProductsForPhoto,
  searchMediaSemantically,
} from "../src/lib/media-ai/semantic-engine.ts";

import { SEED_MEDIA_AI_RECORDS } from "../src/lib/media-ai/storage.ts";

test("Auto-Classification — Classifies studio categories and suggests alternatives", () => {
  // Baby category classification
  const babyClass = classifyMediaPhoto(["newborn", "cradle", "bal gopal", "krishna"]);
  assert.equal(babyClass.primary, "baby");
  assert.ok(babyClass.confidence >= 90);

  // Maternity category classification
  const maternityClass = classifyMediaPhoto(["pregnancy", "maternity", "black dress", "baby bump"]);
  assert.equal(maternityClass.primary, "maternity");
  assert.ok(maternityClass.confidence >= 90);

  // Generational family classification
  const familyClass = classifyMediaPhoto(["family", "grandparents", "joint family", "elders"]);
  assert.equal(familyClass.primary, "family");
  assert.ok(familyClass.confidence >= 90);

  // Wedding classification
  const weddingClass = classifyMediaPhoto(["royal rajwadi", "mandap", "varmala", "shaadi"]);
  assert.equal(weddingClass.primary, "wedding");
  assert.ok(weddingClass.confidence >= 90);
});

test("Quality Engine — Detects blur, improper exposure, and scores hero candidates", () => {
  // Blurry photo detection
  const blurry = analyzeTechnicalQuality({
    sharpnessScore: 32,
    exposureScore: 70,
  });
  assert.equal(blurry.is_blurry, true);
  assert.equal(blurry.is_improper_exposure, false);
  assert.ok(blurry.blur_reason !== undefined);

  // Underexposed photo detection
  const underexposed = analyzeTechnicalQuality({
    sharpnessScore: 85,
    exposureScore: 24,
  });
  assert.equal(underexposed.is_blurry, false);
  assert.equal(underexposed.is_improper_exposure, true);
  assert.ok(underexposed.exposure_reason?.includes("Underexposed"));

  // Hero scoring for high-res sharp portrait
  const heroCandidate = calculateHeroScore({
    quality: {
      sharpness_score: 95,
      exposure_score: 80,
      is_blurry: false,
      is_improper_exposure: false,
    },
    width: 4200,
    height: 2800,
    faceClarityBonus: 10,
    compositionScore: 10,
  });
  assert.ok(heroCandidate.heroScore >= 85);
  assert.equal(heroCandidate.isHeroCandidate, true);

  // Blurry photo rejected from hero status
  const blurryHero = calculateHeroScore({
    quality: blurry,
    width: 4200,
    height: 2800,
  });
  assert.equal(blurryHero.isHeroCandidate, false);
});

test("Perceptual dHash — Computes 64-bit difference hashes and clusters near-duplicate burst shots", () => {
  // Test gradient hash generation
  const mockMatrix = Array(8).fill(null).map((_, r) =>
    Array(9).fill(null).map((_, c) => (c % 2 === 0 ? 200 : 100))
  );
  const dHash = computeDHashFromMatrix(mockMatrix);
  assert.equal(dHash.length, 16); // 16 hex chars = 64 bits

  // Hamming distance
  const hashA = "a4f891b0c3d4e5f6";
  const hashB = "a4f891b0c3d4e5f6"; // Identical
  const hashC = "a4f891b0c3d4e5f7"; // Differ by 1 bit in last char (6 vs 7)

  assert.equal(computeHammingDistance(hashA, hashB), 0);
  assert.equal(computeHammingDistance(hashA, hashC), 1);

  // Clustering near-duplicate burst shots from seed data
  const clusters = clusterNearDuplicates(SEED_MEDIA_AI_RECORDS, 6);
  assert.ok(clusters.length >= 1);

  const burstCluster = clusters.find((c) =>
    c.photos.some((p) => p.id === "media_baby_teddy_01") &&
    c.photos.some((p) => p.id === "media_baby_teddy_burst_01_alt")
  );

  assert.ok(burstCluster !== undefined);
  assert.equal(burstCluster.hamming_distance, 1);
  // Auto-promotes the sharper shot (score 94) as primary hero over the softer shot (score 86)
  assert.equal(burstCluster.primary_hero_id, "media_baby_teddy_01");
});

test("Semantic Natural Language Search — Successfully retrieves specific setups", () => {
  // 1. "Ivory teddy bear first birthday setup"
  const teddyResults = searchMediaSemantically(
    "Ivory teddy bear first birthday setup",
    SEED_MEDIA_AI_RECORDS
  );
  assert.ok(teddyResults.length > 0);
  assert.equal(teddyResults[0].photo.id, "media_baby_teddy_01");
  assert.ok(teddyResults[0].similarity_score >= 90);

  // 2. "Family portrait with grandparents"
  const grandparentsResults = searchMediaSemantically(
    "Family portrait with grandparents",
    SEED_MEDIA_AI_RECORDS
  );
  assert.ok(grandparentsResults.length > 0);
  assert.equal(grandparentsResults[0].photo.id, "media_family_grandparents_03");
  assert.ok(grandparentsResults[0].similarity_score >= 90);

  // 3. "Maternity photos in a black dress"
  const maternityResults = searchMediaSemantically(
    "Maternity photos in a black dress",
    SEED_MEDIA_AI_RECORDS
  );
  assert.ok(maternityResults.length > 0);
  assert.equal(maternityResults[0].photo.id, "media_maternity_blackdress_04");
  assert.ok(maternityResults[0].similarity_score >= 90);

  // 4. "Blue Krishna baby theme"
  const krishnaResults = searchMediaSemantically(
    "Blue Krishna baby theme",
    SEED_MEDIA_AI_RECORDS
  );
  assert.ok(krishnaResults.length > 0);
  assert.equal(krishnaResults[0].photo.id, "media_baby_krishna_02");
  assert.ok(krishnaResults[0].similarity_score >= 90);
});

test("Captions & Product Up-Sell — Generates bilingual captions and frame/album recommendations", () => {
  const captions = generateNaturalCaptions({
    category: "family",
    themes: ["Three Generations Heritage"],
    subjects: ["Grandparents", "Parents"],
    props: ["Teak Carved Bench"],
  });

  assert.ok(captions.en.includes("family portrait"));
  assert.ok(captions.gu.includes("રાજમોતી"));
  assert.ok(captions.alt_text.includes("Rajmoti Studio Jetpur"));

  const products = recommendProductsForPhoto({
    category: "family",
    isHero: true,
    width: 4000,
    height: 3000,
  });

  assert.ok(products.some((p) => p.product_name.includes("Imperial Teak Wood")));
});
