export type SyncStatus =
  | "in_sync"
  | "pending_sync"
  | "diverged"
  | "conflict"
  | "error";

export type OutboxStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "dead_letter";

export type SyncDirection = "android_to_web" | "web_to_android";

export type EntityType = "session_job" | "family_customer" | "payment_transaction";

/**
 * Android Rajmoti OS Document Contract
 * Stored in named database: ai-studio-rajmotistudioai-72e2debd-055c-4ab8-a5ef-f9c759cebfaf
 * Root: studios/rajmoti_studio
 */
export interface AndroidSessionDoc {
  documentId: string;
  id: number; // numeric session ID (e.g. 1001)
  familyId: number; // numeric family ID (e.g. 77)
  userId: string; // must match "rajmoti_studio" tenant
  billNumber: string; // non-blank bill number (e.g. "#RM1")
  stage: string; // "Received" | "Selection" | "Editing" | "Design" | "Printing" | "Frame" | "Packed" | "Ready" | "Delivered"
  itemDescription?: string;
  productType?: string;
  totalBill: number | null;
  advancePaid: number | null;
  balanceDue: number | null;
  createdDateMs: number | null;
  dueDateMs: number | null;
  lastModifiedMs: number | null;
  blockingReason?: string;
  deliveryNotes?: string;
}

export interface AndroidFamilyDoc {
  documentId: string;
  id: number; // numeric family ID (e.g. 77)
  userId: string; // "rajmoti_studio"
  name: string;
  mobile: string;
  currentBaaki: number | null;
  lifetimeSpend: number | null;
}

/**
 * Cross-system identity mapping connecting Android numeric IDs to Web UUIDs.
 */
export interface CrossSystemMapping {
  canonical_id: string; // Stable UUID representing the canonical business entity
  entity_type: EntityType;
  android_id?: number | null; // e.g. 1001
  android_doc_id?: string;
  android_bill_number?: string; // e.g. "#RM1"
  web_id?: string | null; // e.g. "demo-job-3" or UUID
  web_job_number?: string; // e.g. "RJ-2026-0103"
  canonical_phone: string; // Indian 10-digit normalized mobile number
  canonical_name: string;
  sync_status: SyncStatus;
  last_synced_at: string;
  last_sync_hash: string;
  conflict_details?: {
    field: string;
    android_value: any;
    web_value: any;
    detected_at: string;
  };
}

/**
 * Explicit Field Ownership Definition:
 * Prevents silent overwriting by declaring authoritative system per field.
 */
export type FieldAuthority = "android_authoritative" | "web_authoritative" | "shared_bidirectional";

export interface FieldOwnershipRule {
  field_name: string;
  authority: FieldAuthority;
  description: string;
}

export const FIELD_OWNERSHIP_RULES: FieldOwnershipRule[] = [
  {
    field_name: "billNumber",
    authority: "android_authoritative",
    description: "Android Rajmoti OS bill sequence (#RMxxx) is authoritative.",
  },
  {
    field_name: "stage",
    authority: "shared_bidirectional",
    description: "Production stages map 1:1 with conflict detection on last modified timestamp.",
  },
  {
    field_name: "customer_name",
    authority: "shared_bidirectional",
    description: "Never auto-merged without phone number match.",
  },
  {
    field_name: "mobile",
    authority: "shared_bidirectional",
    description: "Normalized 10-digit Indian phone acts as primary identity anchor.",
  },
  {
    field_name: "online_gift_specs",
    authority: "web_authoritative",
    description: "Customer uploaded photo references and web gift customization remain on web.",
  },
  {
    field_name: "currentBaaki",
    authority: "android_authoritative",
    description: "Android balance calculation logic governs store ledger reconciliation.",
  },
];

/**
 * Outbox Event Queue Item for Asynchronous, Event-Driven, Idempotent Replication
 */
export interface OutboxEvent {
  event_id: string; // UUID
  idempotency_key: string; // SHA-256 hash of entity + action + version
  direction: SyncDirection;
  entity_type: EntityType;
  canonical_id: string;
  action: "create" | "update" | "stage_change" | "payment_record";
  payload: Record<string, any>;
  previous_snapshot?: Record<string, any>;
  status: OutboxStatus;
  retry_count: number;
  max_retries: number;
  next_retry_at?: string;
  created_at: string;
  processed_at?: string;
  error_message?: string;
  error_history: Array<{
    attempt: number;
    timestamp: string;
    error: string;
  }>;
}

/**
 * Transformation and Audit Log Entry
 */
export interface SyncTransformationAudit {
  id: string;
  timestamp: string;
  direction: SyncDirection;
  entity_type: EntityType;
  source_id: string;
  target_id: string;
  transformation_rule: string;
  field_changes: Array<{
    field: string;
    from: any;
    to: any;
  }>;
  actor: string;
  status: "success" | "conflict_halted" | "validation_failed";
}

/**
 * Dead-Letter Queue Item
 */
export interface DeadLetterItem {
  id: string;
  outbox_event: OutboxEvent;
  failed_at: string;
  reason: string;
  can_replay: boolean;
  can_rollback: boolean;
}
