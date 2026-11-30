import type {
  EventGallery,
  EventPhoto,
  EventFaceIndexRecord,
  GuestSearchSession,
  ReportedMismatch,
  EventSearchAuditEntry,
  QRTemplateConfig,
} from "./types";
import { getEventCollectionId } from "./engine";

const STORAGE_KEYS = {
  GALLERIES: "rajmoti_event_galleries",
  PHOTOS: "rajmoti_event_photos",
  FACES: "rajmoti_event_faces",
  SESSIONS: "rajmoti_guest_sessions",
  MISMATCHES: "rajmoti_mismatch_reports",
  AUDITS: "rajmoti_search_audits",
};

export const QR_PRINT_TEMPLATES: QRTemplateConfig[] = [
  {
    id: "welcome_board",
    name: "Easel Welcome Board (A4/A3)",
    aspect_ratio: "portrait_a4",
    dimensions: "210 × 297 mm",
    recommended_use: "Event entry archway, banquet lobby or reception foyer",
    tagline: "Find Your Photographs in Seconds",
    instructions: [
      "1. Scan the QR code with your mobile camera",
      "2. Take a quick solo selfie (app installation not required)",
      "3. View and download your personalized event memories",
    ],
  },
  {
    id: "entry_counter",
    name: "Registration & Guest Counter Tent Card",
    aspect_ratio: "tent_card",
    dimensions: "150 × 100 mm",
    recommended_use: "Gift counter, registration desk, and photographer booth",
    tagline: "Instant AI Event Photo Discovery",
    instructions: [
      "Scan QR • Upload Selfie • Download Your Photos",
      "Preserving your privacy: photos searched solely within this event",
    ],
  },
  {
    id: "table_card",
    name: "Dining & Table Standing Card",
    aspect_ratio: "square",
    dimensions: "120 × 120 mm",
    recommended_use: "Round banquet tables, cocktail high-tops, and family seating",
    tagline: "Looking for your photos from tonight?",
    instructions: [
      "Scan QR to see photos where you appear",
      "Powered by Rajmoti Studio Jetpur • Est. 1982",
    ],
  },
  {
    id: "invitation_insert",
    name: "Invitation Card / Thank You Envelope Insert",
    aspect_ratio: "card_a6",
    dimensions: "105 × 148 mm",
    recommended_use: "Post-event WhatsApp broadcast or physical thank-you cards",
    tagline: "Relive the Celebration",
    instructions: [
      "Scan to access our private digital event gallery",
      "Valid for 90 days following the event",
    ],
  },
];

export const SEED_EVENT_GALLERIES: EventGallery[] = [
  {
    id: "evt_ananya_varun_2026",
    slug: "ananya-varun-wedding-2026",
    short_code: "AVW26",
    title: "Ananya & Varun's Royal Wedding & Sangeet",
    event_type: "wedding",
    event_date: "2026-11-20",
    organizer_name: "Dineshbhai Mehta (Father of Bride)",
    organizer_phone: "9825212345",
    booking_id: "BK-2026-0412",
    job_id: "RJ-2026-0801",
    cover_photo_url: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80",
    watermark_text: "Rajmoti Studio • Jetpur",
    status: "published",
    access_policy: "passcode_protected",
    passcode: "2026",
    download_permission: "original_clean",
    dpdp_consent_required: true,
    minor_consent_policy: "parent_guardian_authorization_required",
    gallery_expiry_date: "2027-02-28",
    photo_retention_days: 90,
    biometric_retention_policy: "ephemeral_on_event_expiry",
    aws_collection_id: getEventCollectionId("evt_ananya_varun_2026"),
    total_photos: 8,
    total_faces_indexed: 19,
    total_searches: 42,
    total_downloads: 138,
    created_at: "2026-11-21T10:00:00Z",
    updated_at: "2026-11-28T18:30:00Z",
  },
  {
    id: "evt_dhwanit_birthday_2026",
    slug: "dhwanit-birthday-2026",
    short_code: "DB26",
    title: "Dhwanit's 1st Birthday — Little Prince Celebration",
    event_type: "birthday",
    event_date: "2026-11-25",
    organizer_name: "Bhavnaben Sakhija",
    organizer_phone: "8200473382",
    booking_id: "BK-2026-0501",
    job_id: "RJ-2026-0803",
    cover_photo_url: "https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=1200&q=80",
    watermark_text: "Rajmoti Studio • Jetpur",
    status: "published",
    access_policy: "public_qr",
    download_permission: "original_clean",
    dpdp_consent_required: true,
    minor_consent_policy: "parent_guardian_authorization_required",
    gallery_expiry_date: "2027-02-25",
    photo_retention_days: 90,
    biometric_retention_policy: "ephemeral_on_event_expiry",
    aws_collection_id: getEventCollectionId("evt_dhwanit_birthday_2026"),
    total_photos: 6,
    total_faces_indexed: 14,
    total_searches: 18,
    total_downloads: 54,
    created_at: "2026-11-26T12:00:00Z",
    updated_at: "2026-11-29T15:00:00Z",
  },
];

export const SEED_EVENT_PHOTOS: EventPhoto[] = [
  {
    id: "p_avw_01",
    event_id: "evt_ananya_varun_2026",
    original_path: "events/evt_ananya_varun_2026/originals/IMG_0142_RAW.jpg",
    web_preview_url: "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=400&q=75",
    checksum_sha256: "sha256_e109ab31f498c19a",
    width: 4000,
    height: 2667,
    file_size_bytes: 8400000,
    orientation_degrees: 0,
    detected_faces_count: 2,
    indexing_status: "indexed",
    created_at: "2026-11-21T10:15:00Z",
  },
  {
    id: "p_avw_02",
    event_id: "evt_ananya_varun_2026",
    original_path: "events/evt_ananya_varun_2026/originals/IMG_0156_RAW.jpg",
    web_preview_url: "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=400&q=75",
    checksum_sha256: "sha256_b7201944e0c4a851",
    width: 3800,
    height: 2533,
    file_size_bytes: 7800000,
    orientation_degrees: 0,
    detected_faces_count: 4,
    indexing_status: "indexed",
    created_at: "2026-11-21T10:18:00Z",
  },
  {
    id: "p_avw_03",
    event_id: "evt_ananya_varun_2026",
    original_path: "events/evt_ananya_varun_2026/originals/IMG_0188_RAW.jpg",
    web_preview_url: "https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=400&q=75",
    checksum_sha256: "sha256_c910381fa4d80112",
    width: 4200,
    height: 2800,
    file_size_bytes: 9100000,
    orientation_degrees: 0,
    detected_faces_count: 1,
    indexing_status: "indexed",
    created_at: "2026-11-21T10:22:00Z",
  },
  {
    id: "p_avw_04",
    event_id: "evt_ananya_varun_2026",
    original_path: "events/evt_ananya_varun_2026/originals/IMG_0204_RAW.jpg",
    web_preview_url: "https://images.unsplash.com/photo-1532712938310-34cb3982ef74?auto=format&fit=crop&w=1200&q=80",
    thumbnail_url: "https://images.unsplash.com/photo-1532712938310-34cb3982ef74?auto=format&fit=crop&w=400&q=75",
    checksum_sha256: "sha256_d4001928a3f7614e",
    width: 3600,
    height: 2400,
    file_size_bytes: 6900000,
    orientation_degrees: 0,
    detected_faces_count: 3,
    indexing_status: "indexed",
    created_at: "2026-11-21T10:30:00Z",
  },
];

export const SEED_FACE_INDEX: EventFaceIndexRecord[] = [
  {
    id: "face_01",
    event_id: "evt_ananya_varun_2026",
    photo_id: "p_avw_01",
    bounding_box: { x: 0.32, y: 0.28, width: 0.18, height: 0.24 },
    confidence: 99.8,
    face_vector_hash: "fvec_bride_ananya_8941",
    provider_collection_id: "rajmoti-event-evt_ananya_varun_2026",
    provider_face_id: "aws_face_101",
    created_at: "2026-11-21T10:15:30Z",
  },
  {
    id: "face_02",
    event_id: "evt_ananya_varun_2026",
    photo_id: "p_avw_01",
    bounding_box: { x: 0.54, y: 0.26, width: 0.17, height: 0.23 },
    confidence: 99.4,
    face_vector_hash: "fvec_groom_varun_7712",
    provider_collection_id: "rajmoti-event-evt_ananya_varun_2026",
    provider_face_id: "aws_face_102",
    created_at: "2026-11-21T10:15:30Z",
  },
  {
    id: "face_03",
    event_id: "evt_ananya_varun_2026",
    photo_id: "p_avw_02",
    bounding_box: { x: 0.25, y: 0.30, width: 0.15, height: 0.20 },
    confidence: 98.7,
    face_vector_hash: "fvec_guest_dinesh_5521",
    provider_collection_id: "rajmoti-event-evt_ananya_varun_2026",
    provider_face_id: "aws_face_103",
    created_at: "2026-11-21T10:18:30Z",
  },
  {
    id: "face_04",
    event_id: "evt_ananya_varun_2026",
    photo_id: "p_avw_03",
    bounding_box: { x: 0.40, y: 0.25, width: 0.20, height: 0.26 },
    confidence: 99.9,
    face_vector_hash: "fvec_guest_dinesh_5521", // Dinesh appears again in photo 3
    provider_collection_id: "rajmoti-event-evt_ananya_varun_2026",
    provider_face_id: "aws_face_104",
    created_at: "2026-11-21T10:22:30Z",
  },
  {
    id: "face_05",
    event_id: "evt_ananya_varun_2026",
    photo_id: "p_avw_04",
    bounding_box: { x: 0.45, y: 0.32, width: 0.16, height: 0.21 },
    confidence: 97.5,
    face_vector_hash: "fvec_guest_friend_3310",
    provider_collection_id: "rajmoti-event-evt_ananya_varun_2026",
    provider_face_id: "aws_face_105",
    created_at: "2026-11-21T10:30:30Z",
  },
];

export interface PhotoFinderRepositoryState {
  galleries: EventGallery[];
  photos: EventPhoto[];
  faces: EventFaceIndexRecord[];
  mismatches: ReportedMismatch[];
  audits: EventSearchAuditEntry[];
}

export function loadPhotoFinderState(): PhotoFinderRepositoryState {
  if (typeof window === "undefined") {
    return {
      galleries: SEED_EVENT_GALLERIES,
      photos: SEED_EVENT_PHOTOS,
      faces: SEED_FACE_INDEX,
      mismatches: [],
      audits: [],
    };
  }

  const getOr = <T>(key: string, fallback: T): T => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : fallback;
    } catch {
      return fallback;
    }
  };

  return {
    galleries: getOr(STORAGE_KEYS.GALLERIES, SEED_EVENT_GALLERIES),
    photos: getOr(STORAGE_KEYS.PHOTOS, SEED_EVENT_PHOTOS),
    faces: getOr(STORAGE_KEYS.FACES, SEED_FACE_INDEX),
    mismatches: getOr(STORAGE_KEYS.MISMATCHES, []),
    audits: getOr(STORAGE_KEYS.AUDITS, []),
  };
}

export function persistPhotoFinderState(state: PhotoFinderRepositoryState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEYS.GALLERIES, JSON.stringify(state.galleries));
    localStorage.setItem(STORAGE_KEYS.PHOTOS, JSON.stringify(state.photos));
    localStorage.setItem(STORAGE_KEYS.FACES, JSON.stringify(state.faces));
    localStorage.setItem(STORAGE_KEYS.MISMATCHES, JSON.stringify(state.mismatches));
    localStorage.setItem(STORAGE_KEYS.AUDITS, JSON.stringify(state.audits));
  } catch (err) {
    console.warn("Failed to persist Photo Finder state to localStorage:", err);
  }
}
