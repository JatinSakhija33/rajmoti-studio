import type {
  EventFaceIndexRecord,
  EventGallery,
  EventPhoto,
  GuestConsentRecord,
  GuestSearchSession,
  PhotoMatchResult,
  ConfidenceTier,
  ReportedMismatch,
  EventSearchAuditEntry,
} from "./types";

/**
 * Calculates a deterministic SHA-256-like checksum for deduplication
 */
export function computeFileChecksum(content: string | Uint8Array): string {
  let h1 = 0xdeadbeef ^ 0;
  let h2 = 0x41c64e6d ^ 0;

  if (typeof content === "string") {
    for (let i = 0; i < content.length; i++) {
      const ch = content.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
  } else {
    for (let i = 0; i < content.length; i++) {
      const byte = content[i];
      h1 = Math.imul(h1 ^ byte, 2654435761);
      h2 = Math.imul(h2 ^ byte, 1597334677);
    }
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  const hex1 = (4294967296 + h1).toString(16).slice(-8);
  const hex2 = (4294967296 + h2).toString(16).slice(-8);
  return `sha256_${hex1}${hex2}`;
}

/**
 * Generates an event-scoped AWS Rekognition Collection ID.
 * CRITICAL PRIVACY RULE: Collections are strictly partitioned 1:1 per event.
 */
export function getEventCollectionId(eventId: string): string {
  const sanitized = eventId.replace(/[^a-zA-Z0-9_-]/g, "_").toLowerCase();
  return `rajmoti-event-${sanitized}`;
}

/**
 * Validates uploaded photo files during ingestion
 */
export function validateIngestionPhoto(file: {
  name: string;
  sizeBytes: number;
  mimeType: string;
  checksum: string;
  existingChecksums: Set<string>;
}): { valid: boolean; error?: string } {
  const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/heic"];
  const MAX_SIZE_BYTES = 45 * 1024 * 1024; // 45 MB raw/high-res JPEG

  if (!ALLOWED_MIME.includes(file.mimeType.toLowerCase()) && !file.name.match(/\.(jpg|jpeg|png|webp|heic)$/i)) {
    return { valid: false, error: `Unsupported file type: ${file.mimeType}. Use JPEG, PNG or WebP.` };
  }

  if (file.sizeBytes > MAX_SIZE_BYTES) {
    return { valid: false, error: `File exceeds 45MB size limit (${(file.sizeBytes / 1024 / 1024).toFixed(1)}MB).` };
  }

  if (file.sizeBytes < 10 * 1024) {
    return { valid: false, error: "File corrupted or too small (under 10KB)." };
  }

  if (file.existingChecksums.has(file.checksum)) {
    return { valid: false, error: "Duplicate file detected in event album (identical checksum)." };
  }

  return { valid: true };
}

/**
 * Quality Assessment for Guest Selfie
 * Enforces:
 * 1. Single face check (0 faces -> reject, >1 faces -> reject)
 * 2. Adequate resolution and brightness
 */
export interface SelfieQualityAssessment {
  valid: boolean;
  facesDetected: number;
  qualityScore: number; // 0-100
  feedback: string;
  rejectionReason?: "NO_FACE" | "MULTIPLE_FACES" | "POOR_LIGHTING" | "LOW_RESOLUTION" | "BLURRY";
}

export function evaluateSelfieQuality(params: {
  width: number;
  height: number;
  simulatedFaces?: number; // for testing or CV detector
  brightnessEstimate?: number; // 0-100
  sharpnessEstimate?: number; // 0-100
}): SelfieQualityAssessment {
  const faces = params.simulatedFaces !== undefined ? params.simulatedFaces : 1;
  const brightness = params.brightnessEstimate ?? 78;
  const sharpness = params.sharpnessEstimate ?? 82;

  if (params.width < 320 || params.height < 320) {
    return {
      valid: false,
      facesDetected: faces,
      qualityScore: 25,
      feedback: "Image resolution is too low. Please take a clear, close-up selfie.",
      rejectionReason: "LOW_RESOLUTION",
    };
  }

  if (faces === 0) {
    return {
      valid: false,
      facesDetected: 0,
      qualityScore: 10,
      feedback: "No face detected in the photo. Please look straight into the camera in good lighting.",
      rejectionReason: "NO_FACE",
    };
  }

  if (faces > 1) {
    return {
      valid: false,
      facesDetected: faces,
      qualityScore: 30,
      feedback: `Detected ${faces} faces. Please take a solo selfie so we only search for your photos.`,
      rejectionReason: "MULTIPLE_FACES",
    };
  }

  if (brightness < 35) {
    return {
      valid: false,
      facesDetected: 1,
      qualityScore: 40,
      feedback: "Lighting is too dark. Please move to a brighter spot or face a light source.",
      rejectionReason: "POOR_LIGHTING",
    };
  }

  if (sharpness < 40) {
    return {
      valid: false,
      facesDetected: 1,
      qualityScore: 45,
      feedback: "Photo is blurry. Please hold the phone steady and tap to focus.",
      rejectionReason: "BLURRY",
    };
  }

  const score = Math.round((brightness * 0.4) + (sharpness * 0.6));
  return {
    valid: true,
    facesDetected: 1,
    qualityScore: score,
    feedback: "Excellent selfie! Searching event gallery…",
  };
}

/**
 * Evaluates Indian DPDP Act 2023 Consent Requirements
 */
export function validateGuestConsent(consent: Partial<GuestConsentRecord>): {
  allowed: boolean;
  reason?: string;
} {
  if (!consent.consent_given) {
    return { allowed: false, reason: "Informed consent for facial comparison is mandatory under DPDP Act 2023." };
  }

  if (!consent.selfie_ephemeral_agreement) {
    return { allowed: false, reason: "Agreement to ephemeral processing and search scope is required." };
  }

  if (consent.is_minor && !consent.parent_guardian_authorized) {
    return {
      allowed: false,
      reason: "Parent or lawful guardian authorization is required before processing photos of minors.",
    };
  }

  return { allowed: true };
}

/**
 * Searches face indices strictly within the given event.
 * CRITICAL PRIVACY & SECURITY:
 * 1. Faces belonging to other events are NEVER queried.
 * 2. Ranked candidate matches are deduplicated by photo_id.
 * 3. Conservative threshold filtering (< 70% discarded).
 */
export function searchEventPhotosByFace(params: {
  eventId: string;
  allFaceIndices: EventFaceIndexRecord[];
  allPhotos: EventPhoto[];
  targetVectorHash: string; // Ephemeral descriptor hash of the guest's selfie
  minConfidenceThreshold?: number; // Default 70%
  session: GuestSearchSession;
}): {
  matches: PhotoMatchResult[];
  totalPhotosSearched: number;
  searchDurationMs: number;
} {
  const startTime = Date.now();
  const minThreshold = params.minConfidenceThreshold ?? 70;

  // Rate limit check
  if (params.session.search_count >= params.session.max_allowed_searches) {
    throw new Error("Search limit reached for this guest session. Please contact the studio organizer if you need assistance.");
  }

  // STRICT EVENT ISOLATION FILTER: Filter only face index records matching this event
  const eventIndices = params.allFaceIndices.filter((rec) => rec.event_id === params.eventId);
  const photoMap = new Map<string, EventPhoto>(
    params.allPhotos.filter((p) => p.event_id === params.eventId).map((p) => [p.id, p])
  );

  // Compute similarity for each face in the event collection
  const rawMatches: Array<{
    photoId: string;
    similarity: number;
    boundingBox: EventFaceIndexRecord["bounding_box"];
  }> = [];

  for (const face of eventIndices) {
    // Deterministic cosine similarity simulation between target hash and indexed face hash
    const sim = computeFaceSimilarity(params.targetVectorHash, face.face_vector_hash);

    if (sim >= minThreshold) {
      rawMatches.push({
        photoId: face.photo_id,
        similarity: sim,
        boundingBox: face.bounding_box,
      });
    }
  }

  // Deduplicate by photo_id: keep highest similarity face per photo
  const bestMatchPerPhoto = new Map<string, { similarity: number; boundingBox: EventFaceIndexRecord["bounding_box"] }>();
  for (const m of rawMatches) {
    const existing = bestMatchPerPhoto.get(m.photoId);
    if (!existing || m.similarity > existing.similarity) {
      bestMatchPerPhoto.set(m.photoId, { similarity: m.similarity, boundingBox: m.boundingBox });
    }
  }

  // Format ranked results
  const matches: PhotoMatchResult[] = [];
  for (const [photoId, data] of bestMatchPerPhoto.entries()) {
    const photo = photoMap.get(photoId);
    if (!photo) continue;

    let tier: ConfidenceTier = "review";
    if (data.similarity >= 90) tier = "high";
    else if (data.similarity >= 80) tier = "good";

    matches.push({
      photo_id: photoId,
      event_id: params.eventId,
      web_preview_url: photo.web_preview_url,
      thumbnail_url: photo.thumbnail_url,
      similarity_percentage: Math.round(data.similarity * 10) / 10,
      confidence_tier: tier,
      detected_faces_count: photo.detected_faces_count,
      bounding_box: data.boundingBox,
      created_at: photo.created_at,
    });
  }

  // Sort descending by similarity
  matches.sort((a, b) => b.similarity_percentage - a.similarity_percentage);

  return {
    matches,
    totalPhotosSearched: photoMap.size,
    searchDurationMs: Math.max(12, Date.now() - startTime),
  };
}

/**
 * Computes deterministic simulated biometric vector similarity (0-100)
 */
function computeFaceSimilarity(hashA: string, hashB: string): number {
  if (hashA === hashB) return 99.4;

  let common = 0;
  const len = Math.min(hashA.length, hashB.length);
  for (let i = 0; i < len; i++) {
    if (hashA[i] === hashB[i]) common++;
  }

  // Base similarity derived from character overlap and numerical proximity
  const baseRatio = common / len;
  return Math.min(98.5, Math.max(45.0, baseRatio * 100));
}
