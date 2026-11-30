import test from "node:test";
import assert from "node:assert/strict";

import {
  generateIdempotencyKey,
  isWithinQuietHours,
  hasCustomerMessageConsent,
  isRateLimited,
  createQueueItem,
  processQueueItem,
  replayDeadLetterTask,
  rollbackQueueTask,
} from "../src/lib/automation/engine.ts";

import { INITIAL_AUTOMATION_RULES } from "../src/lib/automation/rules-catalog.ts";

test("Rules Catalog — Complete 15 initial automation rules configured", () => {
  assert.equal(INITIAL_AUTOMATION_RULES.length, 15);

  const ruleNumbers = INITIAL_AUTOMATION_RULES.map((r) => r.rule_number).sort((a, b) => a - b);
  assert.deepEqual(ruleNumbers, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);

  // Check specific rules
  const rule1 = INITIAL_AUTOMATION_RULES.find((r) => r.rule_number === 1);
  assert.equal(rule1?.trigger_event, "inquiry.confirmed");
  assert.equal(rule1?.action_type, "create_followup_task");

  const rule5 = INITIAL_AUTOMATION_RULES.find((r) => r.rule_number === 5);
  assert.equal(rule5?.trigger_event, "proof.approved");
  assert.equal(rule5?.action_type, "advance_production_stage");

  const rule11 = INITIAL_AUTOMATION_RULES.find((r) => r.rule_number === 11);
  assert.equal(rule11?.trigger_event, "balance.outstanding");
  assert.equal(rule11?.requires_human_approval, true); // Sensitive financial rule requires approval!

  const rule13 = INITIAL_AUTOMATION_RULES.find((r) => r.rule_number === 13);
  assert.equal(rule13?.trigger_event, "content.published");
  assert.equal(rule13?.action_type, "trigger_cache_revalidation");

  const rule14 = INITIAL_AUTOMATION_RULES.find((r) => r.rule_number === 14);
  assert.equal(rule14?.trigger_event, "event_photos.uploaded");
  assert.equal(rule14?.action_type, "queue_ai_indexing");
});

test("Idempotency Engine — Deterministic hashing guarantees zero duplicate operations", () => {
  const payload = { customer_id: "cust_77", amount: 2800, order_ref: "RJ-2026-0801" };

  const key1 = generateIdempotencyKey("rule_01", "RJ-2026-0801", "evt_101", payload);
  const key2 = generateIdempotencyKey("rule_01", "RJ-2026-0801", "evt_101", payload);
  assert.equal(key1, key2);
  assert.ok(key1.startsWith("idemp_"));

  // Different payload produces different key
  const key3 = generateIdempotencyKey("rule_01", "RJ-2026-0801", "evt_101", { ...payload, amount: 3000 });
  assert.notEqual(key1, key3);
});

test("Quiet Hours Engine — Evaluates 9:00 PM to 8:30 AM IST window and delays customer messages", () => {
  // 11:30 PM IST (UTC 18:00 on Nov 28)
  const nightTime = new Date("2026-11-28T18:00:00Z");
  assert.equal(isWithinQuietHours(nightTime), true);

  // 07:00 AM IST (UTC 01:30 on Nov 28)
  const earlyMorning = new Date("2026-11-28T01:30:00Z");
  assert.equal(isWithinQuietHours(earlyMorning), true);

  // 02:00 PM IST (UTC 08:30 on Nov 28)
  const dayTime = new Date("2026-11-28T08:30:00Z");
  assert.equal(isWithinQuietHours(dayTime), false);

  // Test Rule 10 (Pickup SMS) with quiet hours active: must transition to 'delayed_quiet_hours'
  const rule10 = INITIAL_AUTOMATION_RULES.find((r) => r.rule_number === 10);
  assert.ok(rule10 !== undefined);

  const queueItem = createQueueItem(
    rule10,
    {
      event_id: "evt_pickup_01",
      trigger_name: "order.ready",
      entity_type: "job",
      entity_id: "RJ-2026-0801",
      payload: { customer: "Jekinbhai", phone: "8200473382" },
      timestamp: new Date().toISOString(),
    }
  );

  const res = processQueueItem({
    item: queueItem,
    rule: rule10,
    quietHoursDate: nightTime, // Simulate 11:30 PM IST
  });

  assert.equal(res.status, "delayed_quiet_hours");
  assert.equal(res.updatedItem.status, "delayed_quiet_hours");
  assert.ok(res.log.action_taken.includes("Quiet Hours active"));
});

test("Customer Consent & Rate Limiting — Protects against spam and message fatigue", () => {
  // DND active -> Consent denied
  const optOut = hasCustomerMessageConsent({ dnd_active: true });
  assert.equal(optOut, false);

  // WhatsApp opt-out -> Denied for WhatsApp
  const waOptOut = hasCustomerMessageConsent({ whatsapp_opt_in: false }, "whatsapp");
  assert.equal(waOptOut, false);

  // Opted-in -> Allowed
  const allowed = hasCustomerMessageConsent({ whatsapp_opt_in: true, dnd_active: false });
  assert.equal(allowed, true);

  // Rate limiting: 2 messages already sent within last 24h -> Rate limited
  const recentLogs = [
    {
      log_id: "l1",
      queue_id: "q1",
      rule_id: "rule_10",
      rule_name: "Customer Pickup SMS",
      trigger_name: "order.ready",
      entity_id: "CUST_99",
      action_taken: "SMS sent",
      status: "success",
      is_simulation: false,
      duration_ms: 20,
      timestamp: new Date(Date.now() - 3600000).toISOString(), // 1h ago
      details: {},
    },
    {
      log_id: "l2",
      queue_id: "q2",
      rule_id: "rule_10",
      rule_name: "Customer Pickup SMS",
      trigger_name: "order.ready",
      entity_id: "CUST_99",
      action_taken: "SMS sent",
      status: "success",
      is_simulation: false,
      duration_ms: 20,
      timestamp: new Date(Date.now() - 7200000).toISOString(), // 2h ago
      details: {},
    },
  ];

  assert.equal(isRateLimited("CUST_99", recentLogs, 2, 24), true);
  assert.equal(isRateLimited("CUST_OTHER_FRESH", recentLogs, 2, 24), false);
});

test("Human-in-the-Loop — Sensitive financial rules require studio owner sign-off", () => {
  const rule11 = INITIAL_AUTOMATION_RULES.find((r) => r.rule_number === 11);
  assert.ok(rule11 !== undefined);
  assert.equal(rule11.requires_human_approval, true);

  const queueItem = createQueueItem(
    rule11,
    {
      event_id: "evt_bal_99",
      trigger_name: "balance.outstanding",
      entity_type: "job",
      entity_id: "RJ-2026-0803",
      payload: { customer: "Bhavnaben", amount: 4000 },
      timestamp: new Date().toISOString(),
    }
  );

  const res = processQueueItem({
    item: queueItem,
    rule: rule11,
    isSimulation: false,
  });

  // Must not auto-execute; must route to human approval tray!
  assert.equal(res.status, "needs_approval");
  assert.ok(res.humanApprovalItem !== undefined);
  assert.equal(res.humanApprovalItem.entity_id, "RJ-2026-0803");
  assert.equal(res.humanApprovalItem.financial_impact?.amount, 4000);
});

test("Fault Tolerance & DLQ — Exponential retry backoff, Dead-Letter Queue quarantine and rollback", () => {
  const rule1 = INITIAL_AUTOMATION_RULES.find((r) => r.rule_number === 1);
  assert.ok(rule1 !== undefined);

  let item = createQueueItem(
    rule1,
    {
      event_id: "evt_inq_retry",
      trigger_name: "inquiry.confirmed",
      entity_type: "inquiry",
      entity_id: "INQ-2026-FAIL",
      payload: { name: "Test" },
      timestamp: new Date().toISOString(),
    },
    { previous_task_state: "unassigned" }
  );

  // Attempt 1 failure -> retry scheduled with backoff
  const att1 = processQueueItem({ item, rule: rule1, simulateFailure: true });
  assert.equal(att1.status, "pending");
  assert.equal(att1.updatedItem.attempts, 1);
  assert.ok(att1.updatedItem.next_attempt_at !== undefined);

  // Attempt 2 failure
  const att2 = processQueueItem({ item: att1.updatedItem, rule: rule1, simulateFailure: true });
  assert.equal(att2.updatedItem.attempts, 2);

  // Attempt 3 failure (Exceeds max_retries = 3) -> Routed to Dead-Letter Queue
  const att3 = processQueueItem({ item: att2.updatedItem, rule: rule1, simulateFailure: true });
  assert.equal(att3.status, "dead_letter");
  assert.ok(att3.dlqItem !== undefined);
  assert.equal(att3.dlqItem.can_replay, true);
  assert.equal(att3.dlqItem.can_rollback, true);

  // Replay DLQ Item -> Resets attempts to 0 and status to pending
  const replayed = replayDeadLetterTask(att3.dlqItem);
  assert.equal(replayed.status, "pending");
  assert.equal(replayed.attempts, 0);

  // Rollback state -> Reverts to previous snapshot
  const rollback = rollbackQueueTask(att3.updatedItem);
  assert.equal(rollback.success, true);
  assert.equal(rollback.revertedSnapshot?.previous_task_state, "unassigned");
});
