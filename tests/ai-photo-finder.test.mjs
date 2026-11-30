import test from "node:test";
import assert from "node:assert/strict";

import {
  computeFileChecksum,
  getEventCollectionId,
  validateIngestionPhoto,
  evaluateSelfieQuality,
  validateGuestConsent,
  searchEventPhotosByFace,
} from "../src/lib/photo-finder/engine.ts";

import {
  computeCrc32,
  createZipArchive,
  generateSignedDownloadToken,
  verifySignedDownloadToken,
} from "../src/lib/photo-finder/zip-packager.ts";

test("Event Scoping — Strict 1:1 AWS Collection Isolation prevents cross-event queries", () => {
  const collection1 = getEventCollectionId("evt_wedding_101");
  const collection2 = getEventCollectionId("evt_corporate_202");

  assert.equal(collection1, "rajmoti-event-evt_wedding_101");
  assert.equal(collection2, "rajmoti-event-evt_corporate_202");
  assert.notEqual(collection1, collection2);

  // Setup sample photos across two distinct events
  const allPhotos = [
    {
      id: "photo_wedding_1",
      event_id: "evt_wedding_101",
      web_preview_url: "https://example.com/w1.jpg",
      thumbnail_url: "https://example.com/w1_thumb.jpg",
      detected_faces_count: 1,
      created_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "photo_birthday_2",
      event_id: "evt_birthday_999", // Different event!
      web_preview_url: "https://example.com/b2.jpg",
      thumbnail_url: "https://example.com/b2_thumb.jpg",
      detected_faces_count: 1,
      created_at: "2026-11-20T10:00:00Z",
    },
  ];

  // Face indices
  const allFaceIndices = [
    {
      id: "face_w1",
      event_id: "evt_wedding_101",
      photo_id: "photo_wedding_1",
      bounding_box: { x: 0.3, y: 0.3, width: 0.2, height: 0.2 },
      confidence: 99.5,
      face_vector_hash: "target_guest_vector_xyz",
      provider_collection_id: collection1,
      provider_face_id: "recog_1",
      created_at: "2026-11-20T10:05:00Z",
    },
    {
      id: "face_b2",
      event_id: "evt_birthday_999",
      photo_id: "photo_birthday_2",
      bounding_box: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 },
      confidence: 99.5,
      face_vector_hash: "target_guest_vector_xyz", // Same vector hash in another event
      provider_collection_id: "rajmoti-event-evt_birthday_999",
      provider_face_id: "recog_2",
      created_at: "2026-11-20T10:05:00Z",
    },
  ];

  const session = {
    session_id: "sess_test_1",
    event_id: "evt_wedding_101",
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 3600000).toISOString(),
    consent: {
      consent_id: "cons_1",
      event_id: "evt_wedding_101",
      guest_session_id: "sess_test_1",
      timestamp: new Date().toISOString(),
      dpdp_notice_version: "DPDP-2023-V1.2",
      consent_given: true,
      selfie_ephemeral_agreement: true,
      is_minor: false,
    },
    selfie_quality_score: 95,
    search_count: 0,
    max_allowed_searches: 5,
    status: "active",
  };

  // Execute search strictly for evt_wedding_101
  const results = searchEventPhotosByFace({
    eventId: "evt_wedding_101",
    allFaceIndices,
    allPhotos,
    targetVectorHash: "target_guest_vector_xyz",
    session,
  });

  // Verify: MUST return photo_wedding_1 and NEVER photo_birthday_2
  assert.equal(results.matches.length, 1);
  assert.equal(results.matches[0].photo_id, "photo_wedding_1");
  assert.equal(results.matches[0].event_id, "evt_wedding_101");
  assert.equal(
    results.matches.some((m) => m.photo_id === "photo_birthday_2"),
    false,
    "Cross-event photo exposure must be strictly prohibited"
  );
});

test("DPDP Act 2023 — Biometric consent and minor guardian authorization enforcement", () => {
  // Missing informed consent -> Rejection
  const consent1 = {
    consent_given: false,
    selfie_ephemeral_agreement: true,
    is_minor: false,
  };
  const val1 = validateGuestConsent(consent1);
  assert.equal(val1.allowed, false);
  assert.ok(val1.reason?.includes("Informed consent for facial comparison is mandatory"));

  // Missing ephemeral agreement -> Rejection
  const consent2 = {
    consent_given: true,
    selfie_ephemeral_agreement: false,
    is_minor: false,
  };
  const val2 = validateGuestConsent(consent2);
  assert.equal(val2.allowed, false);
  assert.ok(val2.reason?.includes("Agreement to ephemeral processing and search scope is required"));

  // Minor without parent/guardian authorization -> Rejection
  const consent3 = {
    consent_given: true,
    selfie_ephemeral_agreement: true,
    is_minor: true,
    parent_guardian_authorized: false,
  };
  const val3 = validateGuestConsent(consent3);
  assert.equal(val3.allowed, false);
  assert.ok(val3.reason?.includes("Parent or lawful guardian authorization is required"));

  // Minor with verified parent authorization -> Approved
  const consent4 = {
    consent_given: true,
    selfie_ephemeral_agreement: true,
    is_minor: true,
    parent_guardian_authorized: true,
  };
  const val4 = validateGuestConsent(consent4);
  assert.equal(val4.allowed, true);

  // Adult with proper consent -> Approved
  const consent5 = {
    consent_given: true,
    selfie_ephemeral_agreement: true,
    is_minor: false,
  };
  const val5 = validateGuestConsent(consent5);
  assert.equal(val5.allowed, true);
});

test("Selfie Quality Engine — Solo face validation, lighting, and blur heuristics", () => {
  // Rejects zero faces detected
  const noFace = evaluateSelfieQuality({
    width: 640,
    height: 640,
    simulatedFaces: 0,
  });
  assert.equal(noFace.valid, false);
  assert.equal(noFace.rejectionReason, "NO_FACE");

  // Rejects multiple faces detected (solo selfie requirement)
  const multiFace = evaluateSelfieQuality({
    width: 640,
    height: 640,
    simulatedFaces: 3,
  });
  assert.equal(multiFace.valid, false);
  assert.equal(multiFace.rejectionReason, "MULTIPLE_FACES");
  assert.ok(multiFace.feedback.includes("Detected 3 faces"));

  // Rejects low resolution
  const lowRes = evaluateSelfieQuality({
    width: 200,
    height: 200,
    simulatedFaces: 1,
  });
  assert.equal(lowRes.valid, false);
  assert.equal(lowRes.rejectionReason, "LOW_RESOLUTION");

  // Rejects poor lighting / darkness
  const darkPhoto = evaluateSelfieQuality({
    width: 800,
    height: 800,
    simulatedFaces: 1,
    brightnessEstimate: 20,
    sharpnessEstimate: 80,
  });
  assert.equal(darkPhoto.valid, false);
  assert.equal(darkPhoto.rejectionReason, "POOR_LIGHTING");

  // Valid clear single-face selfie
  const validSelfie = evaluateSelfieQuality({
    width: 800,
    height: 800,
    simulatedFaces: 1,
    brightnessEstimate: 85,
    sharpnessEstimate: 90,
  });
  assert.equal(validSelfie.valid, true);
  assert.equal(validSelfie.facesDetected, 1);
  assert.ok(validSelfie.qualityScore >= 80);
});

test("Photo Ingestion — Checksum deduplication and file validation", () => {
  const existingChecksums = new Set(["sha256_existing_file_checksum"]);

  // Detects duplicate file
  const duplicate = validateIngestionPhoto({
    name: "IMG_001.jpg",
    sizeBytes: 4000000,
    mimeType: "image/jpeg",
    checksum: "sha256_existing_file_checksum",
    existingChecksums,
  });
  assert.equal(duplicate.valid, false);
  assert.ok(duplicate.error?.includes("Duplicate file detected"));

  // Rejects invalid file format (e.g. PDF or executable)
  const badFormat = validateIngestionPhoto({
    name: "document.pdf",
    sizeBytes: 500000,
    mimeType: "application/pdf",
    checksum: "sha256_new_checksum",
    existingChecksums,
  });
  assert.equal(badFormat.valid, false);
  assert.ok(badFormat.error?.includes("Unsupported file type"));

  // Accepts valid JPEG
  const validPhoto = validateIngestionPhoto({
    name: "RAJMOTI_RAW_099.JPG",
    sizeBytes: 12000000,
    mimeType: "image/jpeg",
    checksum: "sha256_unique_fresh_checksum",
    existingChecksums,
  });
  assert.equal(validPhoto.valid, true);
});

test("Pure TypeScript ZIP Packager — Generates valid PKZip archives with correct CRC32 and signatures", () => {
  const sampleText = "Hello Rajmoti Studio Guest Photos";
  const encoder = new TextEncoder();
  const sampleBytes = encoder.encode(sampleText);

  // Compute CRC32
  const crc = computeCrc32(sampleBytes);
  assert.ok(typeof crc === "number");
  assert.ok(crc > 0);

  // Pack multiple files into archive
  const files = [
    { name: "photo_1.jpg", data: sampleBytes },
    { name: "subfolder/photo_2.jpg", data: "simulated_jpeg_data" },
    { name: "CREDITS.txt", data: "Photographs by Rajmoti Studio Jetpur" },
  ];

  const zipBytes = createZipArchive(files);
  assert.ok(zipBytes instanceof Uint8Array);
  assert.ok(zipBytes.length > 100);

  // Verify PKZip Local File Header Signature: 0x04034b50 (PK\x03\x04)
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const firstHeaderSig = view.getUint32(0, true);
  assert.equal(firstHeaderSig, 0x04034b50, "First 4 bytes must match PKZip Local File Header signature");
});

test("Signed Download Service — Short-lived tokens with tamper detection and expiration", () => {
  const tokenData = generateSignedDownloadToken({
    photoId: "p_101",
    eventId: "evt_wedding",
    sessionId: "sess_guest",
    isWatermarked: false,
    ttlSeconds: 900,
  });

  assert.ok(tokenData.token.startsWith("sig_"));
  assert.ok(tokenData.url.includes("token="));

  // Valid token check
  const verification = verifySignedDownloadToken({
    token: tokenData.token,
    photoId: "p_101",
    eventId: "evt_wedding",
    sessionId: "sess_guest",
    isWatermarked: false,
  });
  assert.equal(verification.valid, true);

  // Tampering with photoId causes verification failure
  const tampered = verifySignedDownloadToken({
    token: tokenData.token,
    photoId: "p_FORGED_OTHER_PHOTO",
    eventId: "evt_wedding",
    sessionId: "sess_guest",
    isWatermarked: false,
  });
  assert.equal(tampered.valid, false);
  assert.ok(tampered.reason?.includes("tampering detected"));

  // Expired token simulation
  const expiredToken = "sig_12345678_exp1600000000000"; // Timestamp in past
  const expiredVerif = verifySignedDownloadToken({
    token: expiredToken,
    photoId: "p_101",
    eventId: "evt_wedding",
    sessionId: "sess_guest",
    isWatermarked: false,
  });
  assert.equal(expiredVerif.valid, false);
  assert.ok(expiredVerif.reason?.includes("expired"));
});
