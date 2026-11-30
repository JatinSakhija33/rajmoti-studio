import type { AndroidFamilyDoc, AndroidSessionDoc } from "./types";

/**
 * Verified Read-Only Adapter for the Named Rajmoti OS Firestore Database.
 * Matches GitHub PR #16 Contract.
 *
 * Database ID: ai-studio-rajmotistudioai-72e2debd-055c-4ab8-a5ef-f9c759cebfaf
 * Project ID: rajmoti-os
 * Root: studios/rajmoti_studio
 */
export const STUDIO_ROOT = "studios/rajmoti_studio";
export const FIRESTORE_DATABASE_ID =
  "ai-studio-rajmotistudioai-72e2debd-055c-4ab8-a5ef-f9c759cebfaf";
export const STUDIO_TENANT = "rajmoti_studio";

export const ANDROID_STAGES = [
  "Received",
  "Selection",
  "Editing",
  "Design",
  "Printing",
  "Frame",
  "Packed",
  "Ready",
  "Delivered",
] as const;

export type AndroidStage = (typeof ANDROID_STAGES)[number];

const number = (value: any): number | null =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : typeof value === "string" && value.trim() && Number.isFinite(Number(value))
      ? Number(value)
      : null;

const string = (value: any): string =>
  typeof value === "string" ? value.trim() : "";

export function normalizePhone(value: any): string {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

export function safeEpoch(value: any): number | null {
  const parsed = number(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

/**
 * Validates and normalizes an Android session document from Firestore.
 * Rejects wrong tenants, blank bill numbers, and invalid numeric IDs.
 */
export function sessionFromDocument(
  documentId: string,
  data: any,
): AndroidSessionDoc | null {
  if (!data || data.userId !== STUDIO_TENANT) return null;

  const id = number(data.id);
  const familyId = number(data.familyId);
  const billNumber = string(data.billNumber);

  // Android requires real, positive numeric IDs and non-blank bills.
  if (!billNumber || id === null || id <= 0 || !Number.isSafeInteger(id)) {
    return null;
  }

  const stage = ANDROID_STAGES.includes(data.stage) ? data.stage : "Received";
  const total = number(data.totalBill);
  const paid = number(data.advancePaid);
  const explicitlyDue = number(data.balanceDue);
  const balanceDue =
    explicitlyDue !== null && explicitlyDue >= 0
      ? explicitlyDue
      : total !== null && paid !== null
        ? Math.max(0, total - paid)
        : null;

  return {
    documentId,
    id,
    familyId: familyId !== null && familyId > 0 ? familyId : 0,
    userId: STUDIO_TENANT,
    billNumber,
    stage,
    itemDescription: string(data.itemDescription),
    productType: string(data.productType),
    createdDateMs: safeEpoch(data.createdDate),
    dueDateMs: safeEpoch(data.dueDate),
    totalBill: total,
    advancePaid: paid,
    balanceDue,
    lastModifiedMs: safeEpoch(data.lastModifiedMs),
    blockingReason: string(data.blockingReason),
    deliveryNotes: string(data.deliveryNotes),
  };
}

/**
 * Normalizes Android family documents indexed by numeric family ID.
 */
export function familiesById(
  documents: Array<{ id: string; data: any }>,
): Map<number, AndroidFamilyDoc> {
  const families = new Map<number, AndroidFamilyDoc>();
  for (const { id: documentId, data } of documents) {
    if (data?.userId !== STUDIO_TENANT) continue;
    const id = number(data.id);
    if (id === null || id <= 0 || !Number.isSafeInteger(id)) continue;
    families.set(id, {
      documentId,
      id,
      userId: STUDIO_TENANT,
      name: string(data.name),
      mobile: normalizePhone(data.mobile),
      currentBaaki: number(data.currentBaaki),
      lifetimeSpend: number(data.lifetimeSpend),
    });
  }
  return families;
}

export interface WorkflowSummaryResult {
  jobs: Array<AndroidSessionDoc & { customer: AndroidFamilyDoc | null }>;
  activeCount: number;
  dueTodayCount: number;
  overdueCount: number;
  outstandingCount: number;
  missingContactCount: number;
}

/**
 * Joins Android sessions with families and computes summary metrics in Asia/Kolkata timezone.
 */
export function workflowSummary(
  sessionDocuments: Array<{ id: string; data: any }>,
  familyDocuments: Array<{ id: string; data: any }>,
  nowMs = Date.now(),
): WorkflowSummaryResult {
  const families = familiesById(familyDocuments);

  // Evaluate calendar dates in IST even if browser is in UTC or PST
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(nowMs));
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const start =
    Date.UTC(+date.year, +date.month - 1, +date.day) - 19800000; // 5.5 hrs IST offset
  const end = start + 86400000;

  const jobs = sessionDocuments
    .map(({ id, data }) => sessionFromDocument(id, data))
    .filter((j): j is AndroidSessionDoc => j !== null)
    .map((job) => ({
      ...job,
      customer: families.get(job.familyId) ?? null,
    }));

  const active = jobs.filter((job) => job.stage !== "Delivered");

  return {
    jobs,
    activeCount: active.length,
    dueTodayCount: active.filter(
      (job) => job.dueDateMs !== null && job.dueDateMs >= start && job.dueDateMs < end
    ).length,
    overdueCount: active.filter(
      (job) => job.dueDateMs !== null && job.dueDateMs < start
    ).length,
    outstandingCount: jobs.filter(
      (job) => job.balanceDue !== null && job.balanceDue > 0
    ).length,
    missingContactCount: jobs.filter((job) => !job.customer).length,
  };
}
