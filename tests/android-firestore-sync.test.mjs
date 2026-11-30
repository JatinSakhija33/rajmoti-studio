import test from "node:test";
import assert from "node:assert/strict";

import {
  sessionFromDocument,
  familiesById,
  workflowSummary,
  normalizePhone,
  STUDIO_ROOT,
  STUDIO_TENANT,
  FIRESTORE_DATABASE_ID,
} from "../src/lib/sync/firestore-contract.ts";

import {
  androidToWebStage,
  webToAndroidStage,
  generateCanonicalId,
  matchCustomerIdentity,
  androidSessionToWebJob,
  webJobToAndroidUpdatePayload,
} from "../src/lib/sync/canonical-mapper.ts";

import {
  createOutboxEvent,
  generateIdempotencyKey,
  handleOutboxAttemptResult,
  detectConflicts,
  calculateNextRetry,
} from "../src/lib/sync/outbox-engine.ts";

test("Firestore Contract — Enforces tenant isolation, valid bill numbers, and numeric IDs", () => {
  // Valid Rajmoti OS Android Session
  const validDoc = {
    id: 1001,
    familyId: 77,
    userId: STUDIO_TENANT,
    billNumber: "#RM1",
    stage: "Frame",
    totalBill: 2800,
    advancePaid: 1000,
    balanceDue: 1800,
  };

  const parsed = sessionFromDocument("session_1001", validDoc);
  assert.ok(parsed !== null);
  assert.equal(parsed.id, 1001);
  assert.equal(parsed.billNumber, "#RM1");
  assert.equal(parsed.stage, "Frame");
  assert.equal(parsed.balanceDue, 1800);
  assert.equal(parsed.userId, "rajmoti_studio");

  // Rejects alien tenant (cross-tenant security protection)
  const alienDoc = {
    ...validDoc,
    userId: "alien_studio_other",
  };
  assert.equal(sessionFromDocument("session_alien", alienDoc), null);

  // Rejects empty/blank bill numbers
  const blankBillDoc = {
    ...validDoc,
    billNumber: "   ",
  };
  assert.equal(sessionFromDocument("session_blank", blankBillDoc), null);

  // Rejects non-numeric / negative session IDs
  const badIdDoc = {
    ...validDoc,
    id: -5,
  };
  assert.equal(sessionFromDocument("session_bad_id", badIdDoc), null);
});

test("Firestore Contract — Normalizes customer phones and calculates IST metrics", () => {
  const families = [
    {
      id: "fam_77",
      data: {
        id: 77,
        userId: STUDIO_TENANT,
        name: "Jekinbhai Sakhija",
        mobile: "+91 82004 73382",
        currentBaaki: 1800,
      },
    },
    {
      id: "fam_bad_tenant",
      data: {
        id: 99,
        userId: "wrong_tenant",
        name: "Intruder",
        mobile: "9999999999",
      },
    },
  ];

  const map = familiesById(families);
  assert.equal(map.size, 1);
  assert.ok(map.has(77));
  assert.equal(map.get(77)?.mobile, "8200473382"); // 10-digit normalized

  // Summary calculation with IST timezone boundary handling
  const now = new Date("2026-11-28T12:00:00Z").getTime();
  const summary = workflowSummary(
    [
      {
        id: "s1",
        data: {
          id: 1001,
          familyId: 77,
          userId: STUDIO_TENANT,
          billNumber: "#RM1",
          stage: "Frame",
          totalBill: 2800,
          advancePaid: 1000,
          balanceDue: 1800,
          dueDate: now + 3600000, // Due in 1 hour
        },
      },
      {
        id: "s2",
        data: {
          id: 1002,
          familyId: 77,
          userId: STUDIO_TENANT,
          billNumber: "#RM2",
          stage: "Delivered",
          totalBill: 500,
          advancePaid: 500,
          balanceDue: 0,
        },
      },
    ],
    families,
    now
  );

  assert.equal(summary.jobs.length, 2);
  assert.equal(summary.activeCount, 1); // Only Frame is active; Delivered is closed
  assert.equal(summary.outstandingCount, 1);
});

test("Canonical Mapper — Bidirectional stage translation and web job mapping", () => {
  // Test Android -> Web stage mapping
  assert.equal(androidToWebStage("Frame"), "framing_vendor");
  assert.equal(androidToWebStage("Packed"), "quality_check");
  assert.equal(androidToWebStage("Ready"), "ready");
  assert.equal(androidToWebStage("Delivered"), "delivered");
  assert.equal(androidToWebStage("UnknownStage"), "received");

  // Test Web -> Android stage mapping
  assert.equal(webToAndroidStage("framing_vendor"), "Frame");
  assert.equal(webToAndroidStage("quality_check"), "Packed");
  assert.equal(webToAndroidStage("delivered"), "Delivered");

  // Test full Android Session + Family -> Web StudioJob transformation
  const session = {
    documentId: "doc_1001",
    id: 1001,
    familyId: 77,
    userId: STUDIO_TENANT,
    billNumber: "#RM1",
    stage: "Frame",
    itemDescription: "20×30 Imperial Teak Teakwood Frame",
    productType: "Photo Frame",
    totalBill: 2800,
    advancePaid: 1000,
    balanceDue: 1800,
    createdDateMs: 1764300000000,
    dueDateMs: 1764600000000,
    lastModifiedMs: 1764350000000,
  };

  const family = {
    documentId: "doc_fam_77",
    id: 77,
    userId: STUDIO_TENANT,
    name: "Jekinbhai Sakhija",
    mobile: "8200473382",
    currentBaaki: 1800,
    lifetimeSpend: 15400,
  };

  const webJob = androidSessionToWebJob(session, family);
  assert.equal(webJob.job_number, "#RM1");
  assert.equal(webJob.customer_name, "Jekinbhai Sakhija");
  assert.equal(webJob.phone, "8200473382");
  assert.equal(webJob.job_status, "framing_vendor");
  assert.equal(webJob.total_amount, 2800);
  assert.equal(webJob.amount_received, 1000);
  assert.equal(webJob.payment_status, "advance");
  assert.ok(webJob.notes?.includes("20×30 Imperial Teak"));

  // Outgoing Web -> Android Update strictly filters to authorized fields
  const androidPayload = webJobToAndroidUpdatePayload(
    {
      job_status: "quality_check",
      total_amount: 3000,
      amount_received: 3000,
      due_on: "2026-12-05",
    },
    1001
  );

  assert.equal(androidPayload.id, 1001);
  assert.equal(androidPayload.stage, "Packed");
  assert.equal(androidPayload.totalBill, 3000);
  assert.equal(androidPayload.advancePaid, 3000);
  assert.equal(androidPayload.balanceDue, 0);
  assert.ok(typeof androidPayload.lastModifiedMs === "number");
});

test("Customer Identity — Prohibits fuzzy auto-merges without verified 10-digit phone match", () => {
  // Matching phone numbers -> Verified match
  const match1 = matchCustomerIdentity(
    "Jekin Sakhija",
    "+91 82004 73382",
    "Jekinbhai Sakhija",
    "08200473382"
  );
  assert.equal(match1.matched, true);
  assert.equal(match1.confidence, "verified");

  // Identical name but DIFFERENT phone numbers -> Must be rejected (anti-fuzzy merge)
  const match2 = matchCustomerIdentity(
    "Jekinbhai Sakhija",
    "9825212345",
    "Jekinbhai Sakhija",
    "8200473382"
  );
  assert.equal(match2.matched, false);
  assert.equal(match2.confidence, "rejected");
  assert.ok(match2.reason.includes("Phone numbers do not match"));

  // Missing phone on one side -> Must be rejected
  const match3 = matchCustomerIdentity(
    "Jekinbhai Sakhija",
    "",
    "Jekinbhai Sakhija",
    "8200473382"
  );
  assert.equal(match3.matched, false);
  assert.equal(match3.confidence, "rejected");
  assert.ok(match3.reason.includes("Auto-merge prohibited"));
});

test("Outbox Engine — Idempotency hashing, retry backoff, and DLQ routing", () => {
  const payload = { stage: "Printing", totalBill: 2800 };
  const canonicalId = generateCanonicalId("session_job", 1001);

  // Deterministic Idempotency Key
  const key1 = generateIdempotencyKey(canonicalId, "stage_change", payload);
  const key2 = generateIdempotencyKey(canonicalId, "stage_change", payload);
  assert.equal(key1, key2);

  const event = createOutboxEvent({
    direction: "web_to_android",
    entity_type: "session_job",
    canonical_id: canonicalId,
    action: "stage_change",
    payload,
    previous_snapshot: { stage: "Design" },
    max_retries: 3,
  });

  assert.equal(event.status, "pending");
  assert.equal(event.retry_count, 0);

  // Attempt 1 Failure -> Stays pending with backoff
  const attempt1 = handleOutboxAttemptResult(event, false, "Connection timeout");
  assert.equal(attempt1.updatedEvent.status, "pending");
  assert.equal(attempt1.updatedEvent.retry_count, 1);
  assert.ok(attempt1.updatedEvent.next_retry_at !== undefined);
  assert.equal(attempt1.deadLetter, undefined);

  // Attempt 2 Failure
  const attempt2 = handleOutboxAttemptResult(attempt1.updatedEvent, false, "Gateway timeout");
  assert.equal(attempt2.updatedEvent.retry_count, 2);

  // Attempt 3 Failure (Exceeds max retries = 3) -> Routed to Dead-Letter Queue
  const attempt3 = handleOutboxAttemptResult(attempt2.updatedEvent, false, "Persistent Firestore error");
  assert.equal(attempt3.updatedEvent.status, "dead_letter");
  assert.ok(attempt3.deadLetter !== undefined);
  assert.equal(attempt3.deadLetter.can_replay, true);
  assert.equal(attempt3.deadLetter.can_rollback, true);
  assert.ok(attempt3.deadLetter.reason.includes("Exceeded max retries (3)"));
});

test("Conflict Detector — Identifies diverged stages and financial values", () => {
  const androidDoc = {
    documentId: "doc_1001",
    id: 1001,
    familyId: 77,
    userId: STUDIO_TENANT,
    billNumber: "#RM1",
    stage: "Frame",
    totalBill: 2800,
    advancePaid: 1500, // Android recorded additional advance
    balanceDue: 1300,
    lastModifiedMs: Date.now(),
  };

  const webJob = {
    id: "web-job-1",
    job_number: "#RM1",
    customer_id: "fam_77",
    customer_name: "Jekinbhai Sakhija",
    phone: "8200473382",
    job_status: "printing", // Web says printing, Android says Frame
    total_amount: 2800,
    amount_received: 1000, // Web hasn't received store advance yet
    payment_status: "advance",
    updated_at: new Date(Date.now() - 3600000).toISOString(),
  };

  const conflict = detectConflicts(androidDoc, webJob);
  assert.equal(conflict.hasConflict, true);
  assert.equal(conflict.divergedFields.length, 2);

  const stageConflict = conflict.divergedFields.find((f) => f.field === "stage");
  assert.ok(stageConflict !== undefined);
  assert.equal(stageConflict?.androidValue, "Frame");
  assert.equal(stageConflict?.webValue, "Printing");

  const advanceConflict = conflict.divergedFields.find((f) => f.field === "advancePaid");
  assert.ok(advanceConflict !== undefined);
  assert.equal(advanceConflict?.authoritative, "android"); // Android store ledger is authoritative
});
