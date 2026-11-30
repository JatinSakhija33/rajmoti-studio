import type {
  AndroidSessionDoc,
  DeadLetterItem,
  EntityType,
  OutboxEvent,
  OutboxStatus,
  SyncDirection,
  SyncTransformationAudit,
} from "./types";
import { androidToWebStage, computeSyncContentHash, webToAndroidStage } from "./canonical-mapper";
import type { StudioJob } from "../studio-jobs";

/**
 * Generates an idempotent SHA-256-like hex key from payload parameters
 */
export function generateIdempotencyKey(
  canonicalId: string,
  action: string,
  payload: Record<string, any>
): string {
  const content = `${canonicalId}:${action}:${JSON.stringify(payload)}`;
  let hash1 = 5381;
  let hash2 = 52711;

  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash1 = (hash1 * 33) ^ char;
    hash2 = (hash2 * 33) ^ char;
  }

  const h1 = (hash1 >>> 0).toString(16).padStart(8, "0");
  const h2 = (hash2 >>> 0).toString(16).padStart(8, "0");
  return `idemp_${h1}${h2}`;
}

/**
 * Creates a queued OutboxEvent with exponential backoff configuration
 */
export function createOutboxEvent(params: {
  direction: SyncDirection;
  entity_type: EntityType;
  canonical_id: string;
  action: "create" | "update" | "stage_change" | "payment_record";
  payload: Record<string, any>;
  previous_snapshot?: Record<string, any>;
  max_retries?: number;
}): OutboxEvent {
  const idempotency_key = generateIdempotencyKey(
    params.canonical_id,
    params.action,
    params.payload
  );

  return {
    event_id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    idempotency_key,
    direction: params.direction,
    entity_type: params.entity_type,
    canonical_id: params.canonical_id,
    action: params.action,
    payload: params.payload,
    previous_snapshot: params.previous_snapshot,
    status: "pending",
    retry_count: 0,
    max_retries: params.max_retries ?? 5,
    created_at: new Date().toISOString(),
    error_history: [],
  };
}

/**
 * Calculates exponential backoff next retry timestamp in ms
 */
export function calculateNextRetry(attemptNumber: number, baseMs = 2000): number {
  const exponent = Math.min(attemptNumber, 6);
  const jitter = Math.floor(Math.random() * 500);
  return Date.now() + baseMs * Math.pow(2, exponent) + jitter;
}

/**
 * Evaluates execution of an Outbox event, managing retries or routing to Dead Letter Queue
 */
export function handleOutboxAttemptResult(
  event: OutboxEvent,
  success: boolean,
  errorMessage?: string
): { updatedEvent: OutboxEvent; deadLetter?: DeadLetterItem } {
  const nowIso = new Date().toISOString();

  if (success) {
    return {
      updatedEvent: {
        ...event,
        status: "completed",
        processed_at: nowIso,
        error_message: undefined,
      },
    };
  }

  const nextAttempt = event.retry_count + 1;
  const history = [
    ...event.error_history,
    {
      attempt: nextAttempt,
      timestamp: nowIso,
      error: errorMessage || "Unknown network/system failure",
    },
  ];

  if (nextAttempt >= event.max_retries) {
    const failedEvent: OutboxEvent = {
      ...event,
      status: "dead_letter",
      retry_count: nextAttempt,
      error_message: errorMessage,
      error_history: history,
      processed_at: nowIso,
    };

    const deadLetter: DeadLetterItem = {
      id: `dlq_${event.event_id}`,
      outbox_event: failedEvent,
      failed_at: nowIso,
      reason: `Exceeded max retries (${event.max_retries}): ${errorMessage}`,
      can_replay: true,
      can_rollback: Boolean(event.previous_snapshot),
    };

    return { updatedEvent: failedEvent, deadLetter };
  }

  const nextRetryMs = calculateNextRetry(nextAttempt);
  return {
    updatedEvent: {
      ...event,
      status: "pending",
      retry_count: nextAttempt,
      next_retry_at: new Date(nextRetryMs).toISOString(),
      error_message: errorMessage,
      error_history: history,
    },
  };
}

/**
 * Evaluates conflicts between an Android session and a Web job
 */
export function detectConflicts(
  androidDoc: AndroidSessionDoc,
  webJob: StudioJob,
  lastSyncHash?: string
): {
  hasConflict: boolean;
  divergedFields: Array<{
    field: string;
    androidValue: any;
    webValue: any;
    authoritative: "android" | "web" | "manual";
  }>;
  resolutionSuggestion: string;
} {
  const divergedFields: Array<{
    field: string;
    androidValue: any;
    webValue: any;
    authoritative: "android" | "web" | "manual";
  }> = [];

  // Stage comparison
  const webStageAsAndroid = webToAndroidStage(webJob.job_status);
  if (androidDoc.stage !== webStageAsAndroid) {
    const androidMod = androidDoc.lastModifiedMs ?? 0;
    const webMod = webJob.updated_at ? new Date(webJob.updated_at).getTime() : 0;

    let auth: "android" | "web" | "manual" = "manual";
    if (androidMod > webMod + 60000) auth = "android";
    else if (webMod > androidMod + 60000) auth = "web";

    divergedFields.push({
      field: "stage",
      androidValue: androidDoc.stage,
      webValue: webStageAsAndroid,
      authoritative: auth,
    });
  }

  // Payment comparison
  const androidAdvance = androidDoc.advancePaid ?? 0;
  const webAdvance = webJob.amount_received ?? 0;
  if (androidAdvance !== webAdvance) {
    divergedFields.push({
      field: "advancePaid",
      androidValue: androidAdvance,
      webValue: webAdvance,
      authoritative: "android", // Android in-store ledger is authoritative for store collection
    });
  }

  // Total bill comparison
  const androidTotal = androidDoc.totalBill ?? 0;
  const webTotal = webJob.total_amount ?? 0;
  if (androidTotal !== webTotal && androidTotal > 0 && webTotal > 0) {
    divergedFields.push({
      field: "totalBill",
      androidValue: androidTotal,
      webValue: webTotal,
      authoritative: "manual",
    });
  }

  const hasConflict = divergedFields.length > 0;
  let resolutionSuggestion = "Records are synchronized.";
  if (hasConflict) {
    if (divergedFields.every((f) => f.authoritative === "android")) {
      resolutionSuggestion = "Android updates take precedence per in-store financial authority.";
    } else if (divergedFields.some((f) => f.authoritative === "manual")) {
      resolutionSuggestion = "Manual review required: divergent edits detected across platforms.";
    } else {
      resolutionSuggestion = "Resolve based on latest verified timestamp.";
    }
  }

  return { hasConflict, divergedFields, resolutionSuggestion };
}

/**
 * Creates an audit log of transformed sync data
 */
export function createTransformationAudit(params: {
  direction: SyncDirection;
  entity_type: EntityType;
  source_id: string;
  target_id: string;
  transformation_rule: string;
  field_changes: Array<{ field: string; from: any; to: any }>;
  actor?: string;
  status?: "success" | "conflict_halted" | "validation_failed";
}): SyncTransformationAudit {
  return {
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    direction: params.direction,
    entity_type: params.entity_type,
    source_id: params.source_id,
    target_id: params.target_id,
    transformation_rule: params.transformation_rule,
    field_changes: params.field_changes,
    actor: params.actor ?? "system_sync_worker",
    status: params.status ?? "success",
  };
}
