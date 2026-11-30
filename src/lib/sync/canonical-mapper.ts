import type { AndroidFamilyDoc, AndroidSessionDoc, CrossSystemMapping } from "./types";
import { type AndroidStage, ANDROID_STAGES, normalizePhone } from "./firestore-contract";
import type { JobStage, StudioJob } from "../studio-jobs";

/**
 * Bidirectional Stage Mapping between Android Rajmoti OS and Web Studio Jobs
 */
const ANDROID_TO_WEB_STAGE_MAP: Record<string, JobStage> = {
  Received: "received",
  Selection: "selection",
  Editing: "editing",
  Design: "design",
  Printing: "printing",
  Frame: "framing_vendor",
  Packed: "quality_check",
  Ready: "ready",
  Delivered: "delivered",
};

const WEB_TO_ANDROID_STAGE_MAP: Record<JobStage, AndroidStage> = {
  received: "Received",
  selection: "Selection",
  editing: "Editing",
  design: "Design",
  printing: "Printing",
  framing_vendor: "Frame",
  quality_check: "Packed",
  ready: "Ready",
  delivered: "Delivered",
};

export function androidToWebStage(androidStage: string): JobStage {
  return ANDROID_TO_WEB_STAGE_MAP[androidStage] ?? "received";
}

export function webToAndroidStage(webStage: JobStage): AndroidStage {
  return WEB_TO_ANDROID_STAGE_MAP[webStage] ?? "Received";
}

/**
 * Generate a deterministic canonical ID for an entity
 */
export function generateCanonicalId(
  type: "session_job" | "family_customer" | "payment_transaction",
  identifier: string | number
): string {
  const cleanId = String(identifier).replace(/[^a-zA-Z0-9_-]/g, "_").toLowerCase();
  return `can_${type}_${cleanId}`;
}

/**
 * Strict Customer Identity Matching
 * Constraint: NEVER merge customer records automatically based solely on similar names.
 * Must match 10-digit normalized phone number.
 */
export function matchCustomerIdentity(
  candidateName: string,
  candidatePhone: string,
  existingName: string,
  existingPhone: string
): { matched: boolean; confidence: "verified" | "rejected"; reason: string } {
  const normCandPhone = normalizePhone(candidatePhone);
  const normExistPhone = normalizePhone(existingPhone);

  if (!normCandPhone || !normExistPhone) {
    return {
      matched: false,
      confidence: "rejected",
      reason: "Missing phone number on one or both records. Auto-merge prohibited.",
    };
  }

  if (normCandPhone === normExistPhone) {
    return {
      matched: true,
      confidence: "verified",
      reason: "Verified match by canonical 10-digit Indian phone number.",
    };
  }

  return {
    matched: false,
    confidence: "rejected",
    reason: `Phone numbers do not match (${normCandPhone} vs ${normExistPhone}). Name similarity ignored for safety.`,
  };
}

/**
 * Computes a deterministic content hash of comparable sync fields
 */
export function computeSyncContentHash(record: Record<string, any>): string {
  const sortedKeys = Object.keys(record).sort();
  const serialized = sortedKeys
    .map((k) => `${k}:${record[k] === null || record[k] === undefined ? "" : String(record[k])}`)
    .join("|");

  let hash = 0;
  for (let i = 0; i < serialized.length; i++) {
    hash = (hash << 5) - hash + serialized.charCodeAt(i);
    hash |= 0;
  }
  return `sync_${Math.abs(hash).toString(16)}`;
}

/**
 * Maps an Android Session + Family Document into a Web StudioJob entity.
 */
export function androidSessionToWebJob(
  session: AndroidSessionDoc,
  family: AndroidFamilyDoc | null,
  mapping?: CrossSystemMapping
): Partial<StudioJob> {
  const total = session.totalBill ?? 0;
  const advance = session.advancePaid ?? 0;
  const balance = session.balanceDue ?? Math.max(0, total - advance);

  let paymentStatus: StudioJob["payment_status"] = "unpaid";
  if (total > 0 && balance === 0) {
    paymentStatus = "paid";
  } else if (advance > 0) {
    paymentStatus = "advance";
  }

  const notesParts = [
    session.itemDescription ? `Item: ${session.itemDescription}` : "",
    session.productType ? `Product: ${session.productType}` : "",
    session.blockingReason ? `[Blocked]: ${session.blockingReason}` : "",
    session.deliveryNotes ? `Delivery: ${session.deliveryNotes}` : "",
  ].filter(Boolean);

  const dueOn = session.dueDateMs
    ? new Date(session.dueDateMs).toISOString().split("T")[0]
    : null;
  const receivedOn = session.createdDateMs
    ? new Date(session.createdDateMs).toISOString().split("T")[0]
    : new Date().toISOString().split("T")[0];

  return {
    id: mapping?.web_id ?? `web_from_android_${session.id}`,
    job_number: mapping?.web_job_number ?? session.billNumber,
    customer_id: family ? `fam_${family.id}` : null,
    customer_name: family?.name || "Walk-in Customer",
    phone: family?.mobile || "",
    source_channel: "walk_in",
    photo_type: session.productType || "Studio Session",
    template_type: "standard",
    requested_size: "Custom",
    quantity: 1,
    notes: notesParts.join(" | "),
    job_status: androidToWebStage(session.stage),
    total_amount: total,
    cost_amount: null,
    amount_received: advance,
    payment_status: paymentStatus,
    due_on: dueOn,
    received_on: receivedOn,
    version: 1,
    updated_at: session.lastModifiedMs
      ? new Date(session.lastModifiedMs).toISOString()
      : new Date().toISOString(),
  };
}

/**
 * Prepares an outgoing update payload to Android Firestore from a Web StudioJob.
 * Strictly respects field authority: only shared or Android-authoritative fields are included.
 */
export function webJobToAndroidUpdatePayload(
  job: Partial<StudioJob>,
  androidSessionId: number
): Partial<AndroidSessionDoc> {
  const total = typeof job.total_amount === "number" ? job.total_amount : null;
  const advance = typeof job.amount_received === "number" ? job.amount_received : 0;
  const balance = total !== null ? Math.max(0, total - advance) : null;

  return {
    id: androidSessionId,
    userId: "rajmoti_studio",
    stage: job.job_status ? webToAndroidStage(job.job_status) : undefined,
    totalBill: total,
    advancePaid: advance,
    balanceDue: balance,
    lastModifiedMs: Date.now(),
    dueDateMs: job.due_on ? new Date(job.due_on).getTime() : undefined,
  };
}
