/**
 * RAJMOTI OS — OBSERVABLE AUTOMATION ENGINE DATA CONTRACT
 * Designed for event-driven, idempotent, safe and observable operations.
 */

export type AutomationCategory =
  | "inquiry"
  | "booking"
  | "production"
  | "vendor"
  | "delivery"
  | "finance"
  | "crm"
  | "media_ai"
  | "system";

export type TriggerEventName =
  | "inquiry.confirmed"
  | "booking.accepted"
  | "session.completed"
  | "proof.uploaded"
  | "proof.approved"
  | "vendor_order.created"
  | "vendor.deadline_missed"
  | "production.completed"
  | "qc.approved"
  | "order.ready"
  | "balance.outstanding"
  | "customer.milestone_due"
  | "content.published"
  | "event_photos.uploaded"
  | "ai_indexing.failed";

export type ActionTypeName =
  | "create_followup_task"
  | "send_prep_instructions"
  | "create_proof_selection_task"
  | "send_proof_selection_link"
  | "advance_production_stage"
  | "track_vendor_delivery"
  | "alert_owner_deadline_missed"
  | "create_qc_checklist"
  | "mark_ready_for_pickup"
  | "prepare_customer_pickup_sms"
  | "schedule_balance_reminder"
  | "suggest_milestone_session"
  | "trigger_cache_revalidation"
  | "queue_ai_indexing"
  | "surface_human_action_item";

export interface AutomationRule {
  id: string; // e.g. "rule_01_inquiry_followup"
  rule_number: number; // 1 to 15
  name: string;
  description: string;
  category: AutomationCategory;
  trigger_event: TriggerEventName;
  action_type: ActionTypeName;
  requires_human_approval: boolean; // True for financial or sensitive customer operations
  respect_quiet_hours: boolean; // True for customer WhatsApp / SMS notifications
  rate_limit_per_entity?: {
    max_count: number;
    window_hours: number;
  };
  retry_config: {
    max_retries: number;
    initial_backoff_ms: number;
    backoff_multiplier: number;
  };
  enabled: boolean;
  total_runs: number;
  success_count: number;
  failure_count: number;
  last_run_at?: string;
  last_error?: string;
}

export interface AutomationEvent {
  event_id: string; // Unique event instance
  trigger_name: TriggerEventName;
  entity_type: "inquiry" | "booking" | "job" | "vendor_order" | "customer" | "content" | "event_gallery";
  entity_id: string; // e.g. "RJ-2026-0801"
  payload: Record<string, any>;
  timestamp: string;
}

export type QueueItemStatus =
  | "pending"
  | "processing"
  | "completed"
  | "delayed_quiet_hours"
  | "needs_approval"
  | "failed"
  | "dead_letter"
  | "rolled_back";

export interface QueueItem {
  queue_id: string;
  rule_id: string;
  event_id: string;
  idempotency_key: string; // SHA-256 hash of rule + entity + event + payload
  trigger_name: TriggerEventName;
  action_type: ActionTypeName;
  entity_id: string;
  payload: Record<string, any>;
  status: QueueItemStatus;
  attempts: number;
  max_attempts: number;
  next_attempt_at?: string;
  created_at: string;
  executed_at?: string;
  error_message?: string;
  previous_snapshot?: Record<string, any>; // Enables safe rollback
}

export interface ExecutionLog {
  log_id: string;
  queue_id: string;
  rule_id: string;
  rule_name: string;
  trigger_name: TriggerEventName;
  entity_id: string;
  action_taken: string;
  status: "success" | "delayed_quiet_hours" | "needs_approval" | "failed" | "rolled_back";
  is_simulation: boolean;
  duration_ms: number;
  timestamp: string;
  details: Record<string, any>;
}

export interface HumanApprovalItem {
  approval_id: string;
  queue_id: string;
  rule_id: string;
  rule_name: string;
  entity_id: string;
  action_type: ActionTypeName;
  proposed_action_summary: string;
  financial_impact?: {
    amount: number;
    description: string;
  };
  created_at: string;
  status: "pending_review" | "approved" | "rejected";
  reviewed_by?: string;
  reviewed_at?: string;
}

export interface DeadLetterQueueItem {
  dlq_id: string;
  queue_item: QueueItem;
  failed_at: string;
  root_cause: string;
  can_replay: boolean;
  can_rollback: boolean;
}

export interface QuietHoursConfig {
  enabled: boolean;
  time_zone: string; // "Asia/Kolkata"
  start_hour: number; // 21 (9:00 PM)
  end_hour: number; // 8.5 (8:30 AM)
}
