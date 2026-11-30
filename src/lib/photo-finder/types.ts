/**
 * RAJMOTI AI PHOTO FINDER — DATA CONTRACT & ARCHITECTURE
 * Designed for secure, event-scoped biometric search conforming to the
 * Digital Personal Data Protection Act, 2023 (India).
 */

export type EventType =
  | "wedding"
  | "reception"
  | "birthday"
  | "pre_wedding"
  | "anniversary"
  | "corporate"
  | "cultural"
  | "other";

export type EventStatus = "draft" | "indexing" | "published" | "archived" | "expired";

export type AccessPolicy = "public_qr" | "passcode_protected" | "otp_invite_only";

export type DownloadPermission = "original_clean" | "watermarked_preview" | "view_only";

export type BiometricRetentionPolicy =
  | "ephemeral_on_event_expiry"
  | "auto_wipe_30_days"
  | "auto_wipe_60_days"
  | "manual_admin_purge";

export interface EventGallery {
  id: string; // UUID
  slug: string; // e.g. "ananya-varun-wedding-2026"
  short_code: string; // e.g. "AVW26" (for quick entry or short URLs)
  title: string;
  event_type: EventType;
  event_date: string; // ISO Date YYYY-MM-DD
  organizer_name: string;
  organizer_phone: string;
  booking_id?: string | null;
  job_id?: string | null;
  cover_photo_url: string;
  banner_url?: string;
  watermark_text?: string; // e.g. "Rajmoti Studio • Jetpur"
  status: EventStatus;
  access_policy: AccessPolicy;
  passcode?: string;
  download_permission: DownloadPermission;
  dpdp_consent_required: boolean;
  minor_consent_policy: "parent_guardian_authorization_required";
  gallery_expiry_date: string; // ISO date
  photo_retention_days: number; // e.g. 90
  biometric_retention_policy: BiometricRetentionPolicy;
  aws_collection_id: string; // Strictly scoped: "rajmoti-event-${id}"
  total_photos: number;
  total_faces_indexed: number;
  total_searches: number;
  total_downloads: number;
  created_at: string;
  updated_at: string;
}

export type PhotoIndexingStatus = "pending" | "indexed" | "failed" | "skipped";

export interface EventPhoto {
  id: string;
  event_id: string;
  original_path: string; // Private storage path (never leaked to public client)
  web_preview_url: string;
  thumbnail_url: string;
  checksum_sha256: string;
  width: number;
  height: number;
  file_size_bytes: number;
  orientation_degrees: number;
  detected_faces_count: number;
  indexing_status: PhotoIndexingStatus;
  indexing_error?: string;
  created_at: string;
}

export interface EventFaceIndexRecord {
  id: string;
  event_id: string; // Strict Event Boundary
  photo_id: string;
  bounding_box: {
    x: number; // Normalized 0-1
    y: number;
    width: number;
    height: number;
  };
  confidence: number; // 0-100
  face_vector_hash: string; // Pseudonymized provider vector ID, no raw biometrics
  provider_collection_id: string; // Strictly scoped to single event
  provider_face_id: string;
  created_at: string;
}

export interface GuestConsentRecord {
  consent_id: string;
  event_id: string;
  guest_session_id: string;
  timestamp: string;
  dpdp_notice_version: string; // e.g. "DPDP-2023-V1.2"
  consent_given: boolean;
  selfie_ephemeral_agreement: boolean;
  is_minor: boolean;
  parent_guardian_authorized?: boolean;
  ip_address_hash?: string;
}

export interface GuestSearchSession {
  session_id: string;
  event_id: string;
  created_at: string;
  expires_at: string; // 2-hour window
  consent: GuestConsentRecord;
  selfie_quality_score: number; // 0-100
  search_count: number;
  max_allowed_searches: number; // Rate-limiting (default 5 per session)
  status: "active" | "expired" | "rate_limited";
}

export type ConfidenceTier = "high" | "good" | "review";

export interface PhotoMatchResult {
  photo_id: string;
  event_id: string;
  web_preview_url: string;
  thumbnail_url: string;
  similarity_percentage: number; // 0-100
  confidence_tier: ConfidenceTier;
  detected_faces_count: number;
  bounding_box: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  created_at: string;
}

export interface ReportedMismatch {
  id: string;
  event_id: string;
  photo_id: string;
  session_id: string;
  reported_issue: "not_me" | "missing_photo" | "offensive" | "minor_privacy";
  guest_notes?: string;
  created_at: string;
  status: "pending_review" | "resolved" | "dismissed";
}

export type QRPrintTemplate = "welcome_board" | "entry_counter" | "table_card" | "invitation_insert";

export interface QRTemplateConfig {
  id: QRPrintTemplate;
  name: string;
  aspect_ratio: "portrait_a4" | "square" | "tent_card" | "card_a6";
  dimensions: string;
  recommended_use: string;
  tagline: string;
  instructions: string[];
}

export interface EventSearchAuditEntry {
  audit_id: string;
  event_id: string;
  session_id: string;
  timestamp: string;
  action: "consent_recorded" | "selfie_searched" | "results_returned" | "photos_downloaded" | "mismatch_reported";
  details: Record<string, any>;
}
