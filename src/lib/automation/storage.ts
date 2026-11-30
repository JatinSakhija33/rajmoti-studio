import type {
  AutomationEvent,
  AutomationRule,
  DeadLetterQueueItem,
  ExecutionLog,
  HumanApprovalItem,
  QueueItem,
} from "./types";
import { INITIAL_AUTOMATION_RULES } from "./rules-catalog";
import {
  createQueueItem,
  processQueueItem,
  replayDeadLetterTask,
  rollbackQueueTask,
} from "./engine";

const STORAGE_KEYS = {
  RULES: "rajmoti_automation_rules",
  QUEUE: "rajmoti_automation_queue",
  APPROVALS: "rajmoti_automation_approvals",
  DLQ: "rajmoti_automation_dlq",
  LOGS: "rajmoti_automation_logs",
  GLOBAL_PAUSE: "rajmoti_automation_global_pause",
};

export interface AutomationRepositoryState {
  rules: AutomationRule[];
  queue: QueueItem[];
  approvals: HumanApprovalItem[];
  deadLetters: DeadLetterQueueItem[];
  logs: ExecutionLog[];
  globalPaused: boolean;
}

export const SEED_QUEUE_ITEMS: QueueItem[] = [
  {
    queue_id: "q_seed_01_done",
    rule_id: "rule_01_inquiry_followup",
    event_id: "evt_inq_991",
    idempotency_key: "idemp_4a91b2c3d4e5f6a1",
    trigger_name: "inquiry.confirmed",
    action_type: "create_followup_task",
    entity_id: "INQ-2026-0412",
    payload: { customer_name: "Ramesh Patel", phone: "9825102030", category: "Baby Milestone" },
    status: "completed",
    attempts: 1,
    max_attempts: 3,
    created_at: new Date(Date.now() - 3600000).toISOString(),
    executed_at: new Date(Date.now() - 3590000).toISOString(),
  },
  {
    queue_id: "q_seed_02_quiet_hours",
    rule_id: "rule_10_customer_pickup_sms",
    event_id: "evt_order_801",
    idempotency_key: "idemp_1122334455667788",
    trigger_name: "order.ready",
    action_type: "prepare_customer_pickup_sms",
    entity_id: "RJ-2026-0801",
    payload: { customer: "Jekinbhai Sakhija", phone: "8200473382", item: "20×30 Imperial Teak Frame" },
    status: "delayed_quiet_hours",
    attempts: 0,
    max_attempts: 3,
    next_attempt_at: "08:30 AM IST (Next morning delivery)",
    created_at: new Date(Date.now() - 7200000).toISOString(),
  },
  {
    queue_id: "q_seed_03_needs_approval",
    rule_id: "rule_11_balance_reminder",
    event_id: "evt_bal_803",
    idempotency_key: "idemp_9988776655443322",
    trigger_name: "balance.outstanding",
    action_type: "schedule_balance_reminder",
    entity_id: "RJ-2026-0803",
    payload: { customer: "Bhavnaben Mehta", phone: "9426712345", amount: 4000, days_overdue: 14 },
    status: "needs_approval",
    attempts: 0,
    max_attempts: 3,
    created_at: new Date(Date.now() - 14400000).toISOString(),
  },
];

export const SEED_APPROVAL_ITEMS: HumanApprovalItem[] = [
  {
    approval_id: "appr_q_seed_03_needs_approval",
    queue_id: "q_seed_03_needs_approval",
    rule_id: "rule_11_balance_reminder",
    rule_name: "Outstanding Balance Reminder Scheduler",
    entity_id: "RJ-2026-0803",
    action_type: "schedule_balance_reminder",
    proposed_action_summary: "Send ₹4,000 balance statement reminder to Bhavnaben Mehta (overdue 14 days).",
    financial_impact: { amount: 4000, description: "Uncollected balance receivable" },
    created_at: new Date(Date.now() - 14400000).toISOString(),
    status: "pending_review",
  },
];

export const SEED_DEAD_LETTERS: DeadLetterQueueItem[] = [
  {
    dlq_id: "dlq_seed_vendor_timeout",
    queue_item: {
      queue_id: "q_vendor_timeout_01",
      rule_id: "rule_07_vendor_deadline_alert",
      event_id: "evt_vend_401",
      idempotency_key: "idemp_556677889900aabb",
      trigger_name: "vendor.deadline_missed",
      action_type: "alert_owner_deadline_missed",
      entity_id: "PO-2026-019",
      payload: { vendor: "Ahmedabad Flush-Mount Lab", expected_date: "2026-11-20" },
      status: "dead_letter",
      attempts: 5,
      max_attempts: 5,
      error_message: "Exceeded max retries (5): SMS gateway timeout",
      created_at: new Date(Date.now() - 86400000).toISOString(),
      previous_snapshot: { alert_status: "unalerted" },
    },
    failed_at: new Date(Date.now() - 86400000).toISOString(),
    root_cause: "Exceeded max retries (5): Vendor webhook endpoint 504 Gateway Timeout",
    can_replay: true,
    can_rollback: true,
  },
];

export const SEED_LOGS: ExecutionLog[] = [
  {
    log_id: "log_seed_01",
    queue_id: "q_seed_01_done",
    rule_id: "rule_01_inquiry_followup",
    rule_name: "Enquiry Intake Follow-Up",
    trigger_name: "inquiry.confirmed",
    entity_id: "INQ-2026-0412",
    action_taken: "Executed: create_followup_task",
    status: "success",
    is_simulation: false,
    duration_ms: 24,
    timestamp: new Date(Date.now() - 3590000).toISOString(),
    details: { assigned_to: "Studio Owner", priority: "high" },
  },
  {
    log_id: "log_seed_02",
    queue_id: "q_seed_02_quiet_hours",
    rule_id: "rule_10_customer_pickup_sms",
    rule_name: "Customer Ready Pickup Notification",
    trigger_name: "order.ready",
    entity_id: "RJ-2026-0801",
    action_taken: "Held in Queue: Customer Quiet Hours active (9:00 PM - 8:30 AM IST)",
    status: "delayed_quiet_hours",
    is_simulation: false,
    duration_ms: 12,
    timestamp: new Date(Date.now() - 7200000).toISOString(),
    details: { rescheduled_window: "08:30 AM IST" },
  },
];

export function loadAutomationState(): AutomationRepositoryState {
  if (typeof window === "undefined") {
    return {
      rules: INITIAL_AUTOMATION_RULES,
      queue: SEED_QUEUE_ITEMS,
      approvals: SEED_APPROVAL_ITEMS,
      deadLetters: SEED_DEAD_LETTERS,
      logs: SEED_LOGS,
      globalPaused: false,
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
    rules: getOr(STORAGE_KEYS.RULES, INITIAL_AUTOMATION_RULES),
    queue: getOr(STORAGE_KEYS.QUEUE, SEED_QUEUE_ITEMS),
    approvals: getOr(STORAGE_KEYS.APPROVALS, SEED_APPROVAL_ITEMS),
    deadLetters: getOr(STORAGE_KEYS.DLQ, SEED_DEAD_LETTERS),
    logs: getOr(STORAGE_KEYS.LOGS, SEED_LOGS),
    globalPaused: getOr(STORAGE_KEYS.GLOBAL_PAUSE, false),
  };
}

export function persistAutomationState(state: AutomationRepositoryState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEYS.RULES, JSON.stringify(state.rules));
    localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify(state.queue));
    localStorage.setItem(STORAGE_KEYS.APPROVALS, JSON.stringify(state.approvals));
    localStorage.setItem(STORAGE_KEYS.DLQ, JSON.stringify(state.deadLetters));
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(state.logs));
    localStorage.setItem(STORAGE_KEYS.GLOBAL_PAUSE, JSON.stringify(state.globalPaused));
  } catch (err) {
    console.warn("Failed to persist automation state to localStorage", err);
  }
}
