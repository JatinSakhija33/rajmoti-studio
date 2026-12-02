import type {
  AndroidFamilyDoc,
  AndroidSessionDoc,
  CrossSystemMapping,
  DeadLetterItem,
  OutboxEvent,
  SyncTransformationAudit,
} from "./types";
import {
  sessionFromDocument,
  familiesById,
  workflowSummary,
} from "./firestore-contract";
import {
  androidSessionToWebJob,
  computeSyncContentHash,
  generateCanonicalId,
} from "./canonical-mapper";
import {
  createOutboxEvent,
  detectConflicts,
  createTransformationAudit,
} from "./outbox-engine";

const STORAGE_KEYS = {
  MAPPINGS: "rajmoti_sync_mappings",
  OUTBOX: "rajmoti_sync_outbox",
  DLQ: "rajmoti_sync_dlq",
  AUDIT: "rajmoti_sync_audit",
  ANDROID_SESSIONS: "rajmoti_sync_android_sessions",
  ANDROID_FAMILIES: "rajmoti_sync_android_families",
};

// Seed Android data representing verified Rajmoti OS Firestore documents
export const SEED_ANDROID_SESSIONS: Array<{ id: string; data: any }> = [
  {
    id: "session_1001",
    data: {
      id: 1001,
      familyId: 77,
      userId: "rajmoti_studio",
      billNumber: "#RM1",
      stage: "Frame",
      itemDescription: "20×30 Imperial Teak Teakwood Frame",
      productType: "Photo Frame",
      totalBill: 2800,
      advancePaid: 1000,
      balanceDue: 1800,
      createdDate: Date.now() - 86400000 * 2,
      dueDate: Date.now() + 86400000 * 3,
      lastModifiedMs: Date.now() - 3600000,
      blockingReason: "",
      deliveryNotes: "Studio collection by brother",
    },
  },
  {
    id: "session_1002",
    data: {
      id: 1002,
      familyId: 78,
      userId: "rajmoti_studio",
      billNumber: "#RM2",
      stage: "Delivered",
      itemDescription: "Passport Urgent (8 copies) + Digital Softcopy",
      productType: "Passport",
      totalBill: 150,
      advancePaid: 150,
      balanceDue: 0,
      createdDate: Date.now() - 86400000 * 5,
      dueDate: Date.now() - 86400000 * 4,
      lastModifiedMs: Date.now() - 86400000 * 4,
      blockingReason: "",
      deliveryNotes: "Delivered across counter",
    },
  },
  {
    id: "session_1003",
    data: {
      id: 1003,
      familyId: 79,
      userId: "rajmoti_studio",
      billNumber: "#RM3",
      stage: "Selection",
      itemDescription: "Baby Photoshoot (Prince Theme) + 12×18 Flush Album",
      productType: "Baby Session",
      totalBill: 6500,
      advancePaid: 2500,
      balanceDue: 4000,
      createdDate: Date.now() - 86400000 * 1,
      dueDate: Date.now() + 86400000 * 7,
      lastModifiedMs: Date.now() - 7200000,
      blockingReason: "Waiting for parent shortlist of 25 pictures",
      deliveryNotes: "Courier to Gondal",
    },
  },
];

export const SEED_ANDROID_FAMILIES: Array<{ id: string; data: any }> = [
  {
    id: "family_77",
    data: {
      id: 77,
      userId: "rajmoti_studio",
      name: "Jekinbhai Sakhija",
      mobile: "8200473382",
      currentBaaki: 1800,
      lifetimeSpend: 15400,
    },
  },
  {
    id: "family_78",
    data: {
      id: 78,
      userId: "rajmoti_studio",
      name: "Pareshbhai Patel",
      mobile: "9825212345",
      currentBaaki: 0,
      lifetimeSpend: 4200,
    },
  },
  {
    id: "family_79",
    data: {
      id: 79,
      userId: "rajmoti_studio",
      name: "Bhavnaben Mehta",
      mobile: "9426712345",
      currentBaaki: 4000,
      lifetimeSpend: 12000,
    },
  },
];

export function getInitialMappings(): CrossSystemMapping[] {
  return [
    {
      canonical_id: generateCanonicalId("session_job", 1001),
      entity_type: "session_job",
      android_id: 1001,
      android_doc_id: "session_1001",
      android_bill_number: "#RM1",
      web_id: "demo-job-1",
      web_job_number: "RJ-2026-0801",
      canonical_phone: "8200473382",
      canonical_name: "Jekinbhai Sakhija",
      sync_status: "in_sync",
      last_synced_at: new Date(Date.now() - 3600000).toISOString(),
      last_sync_hash: "sync_4a7b1c",
    },
    {
      canonical_id: generateCanonicalId("session_job", 1002),
      entity_type: "session_job",
      android_id: 1002,
      android_doc_id: "session_1002",
      android_bill_number: "#RM2",
      web_id: "demo-job-2",
      web_job_number: "RJ-2026-0802",
      canonical_phone: "9825212345",
      canonical_name: "Pareshbhai Patel",
      sync_status: "in_sync",
      last_synced_at: new Date(Date.now() - 86400000).toISOString(),
      last_sync_hash: "sync_9f2e3d",
    },
    {
      canonical_id: generateCanonicalId("session_job", 1003),
      entity_type: "session_job",
      android_id: 1003,
      android_doc_id: "session_1003",
      android_bill_number: "#RM3",
      web_id: "demo-job-3",
      web_job_number: "RJ-2026-0803",
      canonical_phone: "9426712345",
      canonical_name: "Bhavnaben Mehta",
      sync_status: "pending_sync",
      last_synced_at: new Date(Date.now() - 7200000).toISOString(),
      last_sync_hash: "sync_1a2b3c",
    },
  ];
}

export function getInitialOutboxEvents(): OutboxEvent[] {
  return [
    createOutboxEvent({
      direction: "web_to_android",
      entity_type: "session_job",
      canonical_id: generateCanonicalId("session_job", 1001),
      action: "stage_change",
      payload: {
        stage: "Printing",
        updated_by: "Lead Editor",
      },
      previous_snapshot: {
        stage: "Design",
      },
    }),
  ];
}

export function getInitialDeadLetterItems(): DeadLetterItem[] {
  const failedEvent = createOutboxEvent({
    direction: "web_to_android",
    entity_type: "session_job",
    canonical_id: generateCanonicalId("session_job", 9999),
    action: "update",
    payload: {
      stage: "Frame",
      totalBill: 4500,
    },
    previous_snapshot: {
      stage: "Design",
      totalBill: 4500,
    },
  });
  failedEvent.status = "dead_letter";
  failedEvent.retry_count = 5;
  failedEvent.error_message = "Firestore permission-denied: Target document does not exist in named database";

  return [
    {
      id: "dlq_seed_01",
      outbox_event: failedEvent,
      failed_at: new Date(Date.now() - 14400000).toISOString(),
      reason: "Exceeded max retries (5): Firestore permission-denied / non-existent target",
      can_replay: true,
      can_rollback: true,
    },
  ];
}

export interface SyncRepositoryState {
  mappings: CrossSystemMapping[];
  outbox: OutboxEvent[];
  deadLetters: DeadLetterItem[];
  audits: SyncTransformationAudit[];
  androidSessions: Array<{ id: string; data: any }>;
  androidFamilies: Array<{ id: string; data: any }>;
}

export function loadSyncState(): SyncRepositoryState {
  // Never display synthetic Android sessions or locally completed sync events
  // as verified operational data in production.
  if (!import.meta.env.DEV) {
    return { mappings: [], outbox: [], deadLetters: [], audits: [], androidSessions: [], androidFamilies: [] };
  }
  if (typeof window === "undefined") {
    return {
      mappings: getInitialMappings(),
      outbox: getInitialOutboxEvents(),
      deadLetters: getInitialDeadLetterItems(),
      audits: [],
      androidSessions: SEED_ANDROID_SESSIONS,
      androidFamilies: SEED_ANDROID_FAMILIES,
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
    mappings: getOr(STORAGE_KEYS.MAPPINGS, getInitialMappings()),
    outbox: getOr(STORAGE_KEYS.OUTBOX, getInitialOutboxEvents()),
    deadLetters: getOr(STORAGE_KEYS.DLQ, getInitialDeadLetterItems()),
    audits: getOr(STORAGE_KEYS.AUDIT, []),
    androidSessions: getOr(STORAGE_KEYS.ANDROID_SESSIONS, SEED_ANDROID_SESSIONS),
    androidFamilies: getOr(STORAGE_KEYS.ANDROID_FAMILIES, SEED_ANDROID_FAMILIES),
  };
}

export function persistSyncState(state: SyncRepositoryState): void {
  if (!import.meta.env.DEV || typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEYS.MAPPINGS, JSON.stringify(state.mappings));
    localStorage.setItem(STORAGE_KEYS.OUTBOX, JSON.stringify(state.outbox));
    localStorage.setItem(STORAGE_KEYS.DLQ, JSON.stringify(state.deadLetters));
    localStorage.setItem(STORAGE_KEYS.AUDIT, JSON.stringify(state.audits));
    localStorage.setItem(STORAGE_KEYS.ANDROID_SESSIONS, JSON.stringify(state.androidSessions));
    localStorage.setItem(STORAGE_KEYS.ANDROID_FAMILIES, JSON.stringify(state.androidFamilies));
  } catch (err) {
    console.warn("Failed to persist sync state to localStorage:", err);
  }
}
