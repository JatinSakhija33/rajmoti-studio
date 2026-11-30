import type {
  AutomationEvent,
  AutomationRule,
  DeadLetterQueueItem,
  ExecutionLog,
  HumanApprovalItem,
  QueueItem,
  QueueItemStatus,
  QuietHoursConfig,
} from "./types";

export const DEFAULT_QUIET_HOURS: QuietHoursConfig = {
  enabled: true,
  time_zone: "Asia/Kolkata",
  start_hour: 21.0, // 9:00 PM IST
  end_hour: 8.5, // 8:30 AM IST
};

/**
 * Generates a deterministic SHA-256-like hex idempotency key.
 * Prevents duplicate task execution across retries or webhooks.
 */
export function generateIdempotencyKey(
  ruleId: string,
  entityId: string,
  eventId: string,
  payload: Record<string, any>
): string {
  const serialized = `${ruleId}:${entityId}:${eventId}:${JSON.stringify(payload)}`;
  let h1 = 5381;
  let h2 = 52711;

  for (let i = 0; i < serialized.length; i++) {
    const char = serialized.charCodeAt(i);
    h1 = (h1 * 33) ^ char;
    h2 = (h2 * 33) ^ char;
  }

  const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `idemp_${hex1}${hex2}`;
}

/**
 * Checks whether the current moment falls within customer communication Quiet Hours in Asia/Kolkata timezone.
 * Window: 9:00 PM (21.0) to 8:30 AM (8.5) IST.
 */
export function isWithinQuietHours(
  date = new Date(),
  config: QuietHoursConfig = DEFAULT_QUIET_HOURS
): boolean {
  if (!config.enabled) return false;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: config.time_zone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hourObj = parts.find((p) => p.type === "hour");
  const minuteObj = parts.find((p) => p.type === "minute");

  const hour = parseInt(hourObj?.value ?? "12", 10);
  const minute = parseInt(minuteObj?.value ?? "0", 10);
  const decimalHour = hour + minute / 60;

  // Quiet hours: after 9:00 PM (21.0) OR before 8:30 AM (8.5)
  return decimalHour >= config.start_hour || decimalHour < config.end_hour;
}

/**
 * Checks customer messaging consent (DPDP compliance & spam avoidance)
 */
export function hasCustomerMessageConsent(
  customerPrefs: {
    whatsapp_opt_in?: boolean;
    promotional_consent?: boolean;
    dnd_active?: boolean;
  } | undefined,
  channel: "whatsapp" | "sms" = "whatsapp"
): boolean {
  if (!customerPrefs) return true; // Default transactional messaging allowed
  if (customerPrefs.dnd_active) return false;
  if (channel === "whatsapp" && customerPrefs.whatsapp_opt_in === false) return false;
  return true;
}

/**
 * Verifies rolling rate limits per entity to prevent message fatigue
 */
export function isRateLimited(
  entityId: string,
  recentLogs: ExecutionLog[],
  maxCount = 2,
  windowHours = 24
): boolean {
  const windowMs = windowHours * 3600 * 1000;
  const now = Date.now();

  const count = recentLogs.filter(
    (log) =>
      log.entity_id === entityId &&
      log.status === "success" &&
      now - new Date(log.timestamp).getTime() <= windowMs
  ).length;

  return count >= maxCount;
}

/**
 * Creates a queued Automation Task with idempotency tracking
 */
export function createQueueItem(
  rule: AutomationRule,
  event: AutomationEvent,
  previousSnapshot?: Record<string, any>
): QueueItem {
  const idempotency_key = generateIdempotencyKey(
    rule.id,
    event.entity_id,
    event.event_id,
    event.payload
  );

  return {
    queue_id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    rule_id: rule.id,
    event_id: event.event_id,
    idempotency_key,
    trigger_name: rule.trigger_event,
    action_type: rule.action_type,
    entity_id: event.entity_id,
    payload: event.payload,
    status: "pending",
    attempts: 0,
    max_attempts: rule.retry_config.max_retries,
    created_at: new Date().toISOString(),
    previous_snapshot: previousSnapshot,
  };
}

/**
 * Processes a single QueueItem with safety checks, quiet hours, backoff retries, and DLQ handling.
 */
export function processQueueItem(params: {
  item: QueueItem;
  rule: AutomationRule;
  isSimulation?: boolean;
  quietHoursDate?: Date;
  simulateFailure?: boolean;
}): {
  status: QueueItemStatus;
  updatedItem: QueueItem;
  log: ExecutionLog;
  dlqItem?: DeadLetterQueueItem;
  humanApprovalItem?: HumanApprovalItem;
} {
  const startTime = Date.now();
  const { item, rule, isSimulation = false, simulateFailure = false } = params;
  const nowIso = new Date().toISOString();

  // 1. Guard: Rule Disabled Check
  if (!rule.enabled && !isSimulation) {
    const log: ExecutionLog = {
      log_id: `log_${Date.now()}`,
      queue_id: item.queue_id,
      rule_id: rule.id,
      rule_name: rule.name,
      trigger_name: rule.trigger_event,
      entity_id: item.entity_id,
      action_taken: "Skipped: Automation rule is paused",
      status: "failed",
      is_simulation: isSimulation,
      duration_ms: Date.now() - startTime,
      timestamp: nowIso,
      details: { reason: "Rule is disabled by admin" },
    };
    return { status: "failed", updatedItem: { ...item, status: "failed" }, log };
  }

  // 2. Guard: Human Approval Required for Sensitive Financial Operations
  if (rule.requires_human_approval && !isSimulation) {
    const approvalItem: HumanApprovalItem = {
      approval_id: `appr_${item.queue_id}`,
      queue_id: item.queue_id,
      rule_id: rule.id,
      rule_name: rule.name,
      entity_id: item.entity_id,
      action_type: rule.action_type,
      proposed_action_summary: `Approval required for ${rule.name} on ${item.entity_id}`,
      financial_impact: item.payload?.amount
        ? { amount: item.payload.amount, description: "Balance / financial adjustment" }
        : undefined,
      created_at: nowIso,
      status: "pending_review",
    };

    const updatedItem: QueueItem = {
      ...item,
      status: "needs_approval",
    };

    const log: ExecutionLog = {
      log_id: `log_${Date.now()}`,
      queue_id: item.queue_id,
      rule_id: rule.id,
      rule_name: rule.name,
      trigger_name: rule.trigger_event,
      entity_id: item.entity_id,
      action_taken: "Routed to Human Approval Tray",
      status: "needs_approval",
      is_simulation: isSimulation,
      duration_ms: Date.now() - startTime,
      timestamp: nowIso,
      details: { approval_id: approvalItem.approval_id },
    };

    return { status: "needs_approval", updatedItem, log, humanApprovalItem: approvalItem };
  }

  // 3. Guard: Quiet Hours Delay for Customer Notifications
  if (rule.respect_quiet_hours && isWithinQuietHours(params.quietHoursDate)) {
    const updatedItem: QueueItem = {
      ...item,
      status: "delayed_quiet_hours",
      next_attempt_at: "08:30 AM IST (Next morning delivery)",
    };

    const log: ExecutionLog = {
      log_id: `log_${Date.now()}`,
      queue_id: item.queue_id,
      rule_id: rule.id,
      rule_name: rule.name,
      trigger_name: rule.trigger_event,
      entity_id: item.entity_id,
      action_taken: "Held in Queue: Customer Quiet Hours active (9:00 PM - 8:30 AM IST)",
      status: "delayed_quiet_hours",
      is_simulation: isSimulation,
      duration_ms: Date.now() - startTime,
      timestamp: nowIso,
      details: { rescheduled_window: "08:30 AM IST" },
    };

    return { status: "delayed_quiet_hours", updatedItem, log };
  }

  // 4. Simulated or Real Failure Simulation -> Retry / DLQ
  if (simulateFailure) {
    const nextAttempt = item.attempts + 1;

    if (nextAttempt >= item.max_attempts) {
      // Exceeded Max Retries -> Route to Dead-Letter Queue
      const failedItem: QueueItem = {
        ...item,
        attempts: nextAttempt,
        status: "dead_letter",
        error_message: "Network/System failure exceeded max retry attempts",
      };

      const dlqItem: DeadLetterQueueItem = {
        dlq_id: `dlq_${item.queue_id}`,
        queue_item: failedItem,
        failed_at: nowIso,
        root_cause: `Exceeded max retries (${item.max_attempts}): Service unavailable`,
        can_replay: true,
        can_rollback: Boolean(item.previous_snapshot),
      };

      const log: ExecutionLog = {
        log_id: `log_${Date.now()}`,
        queue_id: item.queue_id,
        rule_id: rule.id,
        rule_name: rule.name,
        trigger_name: rule.trigger_event,
        entity_id: item.entity_id,
        action_taken: "Fatal failure routed to Dead-Letter Queue",
        status: "failed",
        is_simulation: isSimulation,
        duration_ms: Date.now() - startTime,
        timestamp: nowIso,
        details: { dlq_id: dlqItem.dlq_id, root_cause: dlqItem.root_cause },
      };

      return { status: "dead_letter", updatedItem: failedItem, log, dlqItem };
    }

    // Schedule retry with exponential backoff
    const backoffMs =
      rule.retry_config.initial_backoff_ms *
      Math.pow(rule.retry_config.backoff_multiplier, nextAttempt);

    const retryItem: QueueItem = {
      ...item,
      attempts: nextAttempt,
      status: "pending",
      next_attempt_at: new Date(Date.now() + backoffMs).toISOString(),
      error_message: `Attempt ${nextAttempt} failed; retrying in ${(backoffMs / 1000).toFixed(1)}s`,
    };

    const log: ExecutionLog = {
      log_id: `log_${Date.now()}`,
      queue_id: item.queue_id,
      rule_id: rule.id,
      rule_name: rule.name,
      trigger_name: rule.trigger_event,
      entity_id: item.entity_id,
      action_taken: `Retry scheduled (Attempt ${nextAttempt}/${item.max_attempts})`,
      status: "failed",
      is_simulation: isSimulation,
      duration_ms: Date.now() - startTime,
      timestamp: nowIso,
      details: { backoff_ms: backoffMs },
    };

    return { status: "pending", updatedItem: retryItem, log };
  }

  // 5. Successful Execution
  const completedItem: QueueItem = {
    ...item,
    attempts: item.attempts + 1,
    status: "completed",
    executed_at: nowIso,
  };

  const log: ExecutionLog = {
    log_id: `log_${Date.now()}`,
    queue_id: item.queue_id,
    rule_id: rule.id,
    rule_name: rule.name,
    trigger_name: rule.trigger_event,
    entity_id: item.entity_id,
    action_taken: isSimulation ? `[SIMULATION] Executed: ${rule.action_type}` : `Executed: ${rule.action_type}`,
    status: "success",
    is_simulation: isSimulation,
    duration_ms: Math.max(10, Date.now() - startTime),
    timestamp: nowIso,
    details: { payload_echo: item.payload, idempotency_key: item.idempotency_key },
  };

  return { status: "completed", updatedItem: completedItem, log };
}

/**
 * Replays a failed Dead-Letter Queue task
 */
export function replayDeadLetterTask(dlqItem: DeadLetterQueueItem): QueueItem {
  return {
    ...dlqItem.queue_item,
    status: "pending",
    attempts: 0,
    next_attempt_at: undefined,
    error_message: undefined,
  };
}

/**
 * Rolls back an executed queue task to its previous snapshot
 */
export function rollbackQueueTask(
  item: QueueItem
): { success: boolean; revertedSnapshot?: Record<string, any>; error?: string } {
  if (!item.previous_snapshot) {
    return { success: false, error: "No previous snapshot recorded for rollback" };
  }

  return {
    success: true,
    revertedSnapshot: item.previous_snapshot,
  };
}
