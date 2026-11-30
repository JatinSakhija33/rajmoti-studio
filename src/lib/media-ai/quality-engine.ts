import type {
  DuplicateCluster,
  MediaAnalysisRecord,
  TechnicalQualityMetrics,
} from "./types";

/**
 * Computes a 64-bit Perceptual Difference Hash (dHash) represented as a 16-character hex string.
 * Tracks horizontal intensity gradients across adjacent cells.
 */
export function computeDHashFromMatrix(grayscaleMatrix9x8: number[][]): string {
  let hexString = "";
  let currentByte = 0;
  let bitCount = 0;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const left = grayscaleMatrix9x8[row]?.[col] ?? 0;
      const right = grayscaleMatrix9x8[row]?.[col + 1] ?? 0;

      // 1 if left pixel is brighter than right pixel, else 0
      const bit = left > right ? 1 : 0;
      currentByte = (currentByte << 1) | bit;
      bitCount++;

      if (bitCount === 4) {
        hexString += currentByte.toString(16);
        currentByte = 0;
        bitCount = 0;
      }
    }
  }

  return hexString.padStart(16, "0");
}

/**
 * Computes the Hamming distance (number of differing bits) between two 16-char hex dHashes.
 */
export function computeHammingDistance(hashA: string, hashB: string): number {
  if (hashA.length !== hashB.length) return 64;

  let distance = 0;
  for (let i = 0; i < hashA.length; i++) {
    const valA = parseInt(hashA[i], 16);
    const valB = parseInt(hashB[i], 16);
    let xor = valA ^ valB;

    // Count set bits in 4-bit nibble
    while (xor > 0) {
      distance += xor & 1;
      xor >>= 1;
    }
  }
  return distance;
}

/**
 * Clusters photographs into near-duplicate / burst series based on Hamming distance.
 * Threshold: distance <= 6 indicates near-duplicate or burst angle.
 */
export function clusterNearDuplicates(
  photos: MediaAnalysisRecord[],
  maxDistance = 6
): DuplicateCluster[] {
  const visited = new Set<string>();
  const clusters: DuplicateCluster[] = [];

  for (let i = 0; i < photos.length; i++) {
    const current = photos[i];
    if (visited.has(current.id)) continue;

    const group: MediaAnalysisRecord[] = [current];
    visited.add(current.id);

    for (let j = i + 1; j < photos.length; j++) {
      const candidate = photos[j];
      if (visited.has(candidate.id)) continue;

      const dist = computeHammingDistance(current.perceptual_hash, candidate.perceptual_hash);
      if (dist <= maxDistance) {
        group.push(candidate);
        visited.add(candidate.id);
      }
    }

    // Only create cluster if there are 2 or more near-duplicates
    if (group.length > 1) {
      // Pick sharpest / highest hero_score as primary recommendation
      group.sort((a, b) => (b.hero_score || b.quality.sharpness_score) - (a.hero_score || a.quality.sharpness_score));
      const hero = group[0];

      clusters.push({
        cluster_id: `cluster_${current.id}`,
        primary_hero_id: hero.id,
        photos: group,
        hamming_distance: computeHammingDistance(group[0].perceptual_hash, group[1].perceptual_hash),
      });
    }
  }

  return clusters;
}

/**
 * Assesses technical quality (sharpness, exposure, blur)
 */
export function analyzeTechnicalQuality(params: {
  sharpnessScore: number; // 0-100
  exposureScore: number; // 0-100
}): TechnicalQualityMetrics {
  const isBlurry = params.sharpnessScore < 50;
  let blurReason: string | undefined;
  if (params.sharpnessScore < 30) {
    blurReason = "Severe camera shake or misfocused subject.";
  } else if (params.sharpnessScore < 50) {
    blurReason = "Slight soft focus or motion blur.";
  }

  const isImproperExposure = params.exposureScore < 35 || params.exposureScore > 90;
  let exposureReason: string | undefined;
  if (params.exposureScore < 35) {
    exposureReason = "Underexposed: significant shadow detail loss and noise risk.";
  } else if (params.exposureScore > 90) {
    exposureReason = "Overexposed: blown highlight clipping in background or skin tones.";
  }

  return {
    sharpness_score: params.sharpnessScore,
    exposure_score: params.exposureScore,
    is_blurry: isBlurry,
    is_improper_exposure: isImproperExposure,
    blur_reason: blurReason,
    exposure_reason: exposureReason,
  };
}

/**
 * Calculates a composite Hero Score for portfolio cover selection (0-100)
 */
export function calculateHeroScore(params: {
  quality: TechnicalQualityMetrics;
  width: number;
  height: number;
  faceClarityBonus?: number; // 0-20
  compositionScore?: number; // 0-30
}): { heroScore: number; isHeroCandidate: boolean; breakdown: Record<string, number> } {
  const sharpnessWeight = (params.quality.sharpness_score / 100) * 40; // max 40
  const exposureWeight = !params.quality.is_improper_exposure ? 20 : 5; // max 20
  const resWeight = Math.min(20, (params.width * params.height) / (3000 * 2000) * 20); // max 20
  const faceBonus = params.faceClarityBonus ?? 10; // max 10
  const compBonus = params.compositionScore ?? 10; // max 10

  const total = Math.round(sharpnessWeight + exposureWeight + resWeight + faceBonus + compBonus);
  const clamped = Math.max(0, Math.min(100, total));

  return {
    heroScore: clamped,
    isHeroCandidate: clamped >= 82 && !params.quality.is_blurry && !params.quality.is_improper_exposure,
    breakdown: {
      sharpness: Math.round(sharpnessWeight),
      exposure: exposureWeight,
      resolution: Math.round(resWeight),
      faceClarity: faceBonus,
      composition: compBonus,
    },
  };
}
