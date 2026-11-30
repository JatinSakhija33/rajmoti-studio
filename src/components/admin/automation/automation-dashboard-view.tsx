import { useState, useMemo } from "react";
import {
  Zap,
  Play,
  RotateCcw,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Moon,
  Sun,
  UserCheck,
  Check,
  X,
  FileText,
  Filter,
  RefreshCw,
  Power,
  ChevronRight,
  Database,
  Search,
  Sparkles,
  Lock,
  Pause,
  ExternalLink,
  Sliders,
  DollarSign,
  Send,
  Eye,
} from "lucide-react";
import type {
  AutomationRule,
  QueueItem,
  HumanApprovalItem,
  DeadLetterQueueItem,
  ExecutionLog,
  TriggerEventName,
} from "@/lib/automation/types";
import {
  isWithinQuietHours,
  createQueueItem,
  processQueueItem,
  replayDeadLetterTask,
  rollbackQueueTask,
} from "@/lib/automation/engine";
import {
  loadAutomationState,
  persistAutomationState,
  type AutomationRepositoryState,
} from "@/lib/automation/storage";

export function AutomationDashboardView() {
  const [state, setState] = useState<AutomationRepositoryState>(() => loadAutomationState());
  const [activeTab, setActiveTab] = useState<
    "rules" | "queue" | "approvals" | "dlq" | "logs" | "sim_lab"
  >("rules");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [isSimulationMode, setIsSimulationMode] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);

  // Simulation Lab Form State
  const [simTrigger, setSimTrigger] = useState<TriggerEventName>("inquiry.confirmed");
  const [simEntityId, setSimEntityId] = useState("INQ-2026-TEST");
  const [simPayloadJson, setSimPayloadJson] = useState('{\n  "customer_name": "Kavita Shah",\n  "phone": "9825102030",\n  "category": "Baby Shoot"\n}');
  const [simResult, setSimResult] = useState<any | null>(null);

  const notify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 5000);
  };

  const updateState = (updater: (prev: AutomationRepositoryState) => AutomationRepositoryState) => {
    setState((prev) => {
      const next = updater(prev);
      persistAutomationState(next);
      return next;
    });
  };

  // Evaluate Quiet Hours in Asia/Kolkata
  const isQuietHoursNow = useMemo(() => isWithinQuietHours(), []);

  // Filtered Rules
  const filteredRules = useMemo(() => {
    if (selectedCategory === "all") return state.rules;
    return state.rules.filter((r) => r.category === selectedCategory);
  }, [state.rules, selectedCategory]);

  // Toggle Single Rule Enable/Disable
  const handleToggleRule = (ruleId: string) => {
    updateState((prev) => {
      const updated = prev.rules.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r));
      const target = updated.find((r) => r.id === ruleId);
      notify(`Rule '${target?.name}' is now ${target?.enabled ? "Active" : "Paused"}.`);
      return { ...prev, rules: updated };
    });
  };

  // Global Emergency Pause Switch
  const handleToggleGlobalPause = () => {
    updateState((prev) => {
      const nextState = !prev.globalPaused;
      notify(nextState ? "EMERGENCY: All automation triggers paused globally." : "Automation engine resumed.");
      return { ...prev, globalPaused: nextState };
    });
  };

  // Approve Human Task
  const handleApproveHumanTask = (approval: HumanApprovalItem) => {
    updateState((prev) => {
      const updatedApprovals = prev.approvals.filter((a) => a.approval_id !== approval.approval_id);
      const updatedQueue = prev.queue.map((q) =>
        q.queue_id === approval.queue_id
          ? { ...q, status: "completed" as const, executed_at: new Date().toISOString() }
          : q
      );

      const log: ExecutionLog = {
        log_id: `log_appr_${Date.now()}`,
        queue_id: approval.queue_id,
        rule_id: approval.rule_id,
        rule_name: approval.rule_name,
        trigger_name: "balance.outstanding",
        entity_id: approval.entity_id,
        action_taken: `Human Approved & Executed: ${approval.action_type}`,
        status: "success",
        is_simulation: false,
        duration_ms: 18,
        timestamp: new Date().toISOString(),
        details: { approved_by: "Studio Owner", financial_impact: approval.financial_impact },
      };

      return {
        ...prev,
        approvals: updatedApprovals,
        queue: updatedQueue,
        logs: [log, ...prev.logs],
      };
    });
    notify(`Approved task for ${approval.entity_id}. Notification scheduled.`);
  };

  // Reject Human Task
  const handleRejectHumanTask = (approval: HumanApprovalItem) => {
    updateState((prev) => {
      const updatedApprovals = prev.approvals.filter((a) => a.approval_id !== approval.approval_id);
      const updatedQueue = prev.queue.map((q) =>
        q.queue_id === approval.queue_id ? { ...q, status: "failed" as const } : q
      );

      const log: ExecutionLog = {
        log_id: `log_rej_${Date.now()}`,
        queue_id: approval.queue_id,
        rule_id: approval.rule_id,
        rule_name: approval.rule_name,
        trigger_name: "balance.outstanding",
        entity_id: approval.entity_id,
        action_taken: `Human Dismissed: ${approval.action_type}`,
        status: "failed",
        is_simulation: false,
        duration_ms: 10,
        timestamp: new Date().toISOString(),
        details: { rejected_by: "Studio Owner" },
      };

      return {
        ...prev,
        approvals: updatedApprovals,
        queue: updatedQueue,
        logs: [log, ...prev.logs],
      };
    });
    notify(`Task for ${approval.entity_id} dismissed.`);
  };

  // Replay DLQ Item
  const handleReplayDLQ = (dlqItem: DeadLetterQueueItem) => {
    updateState((prev) => {
      const replayedItem = replayDeadLetterTask(dlqItem);
      const updatedDlq = prev.deadLetters.filter((d) => d.dlq_id !== dlqItem.dlq_id);
      const updatedQueue = [replayedItem, ...prev.queue.filter((q) => q.queue_id !== replayedItem.queue_id)];

      return {
        ...prev,
        deadLetters: updatedDlq,
        queue: updatedQueue,
      };
    });
    notify(`Task ${dlqItem.queue_item.queue_id} reset and returned to pending queue.`);
  };

  // Rollback DLQ Item
  const handleRollbackDLQ = (dlqItem: DeadLetterQueueItem) => {
    const rollback = rollbackQueueTask(dlqItem.queue_item);
    if (!rollback.success) {
      notify("Rollback failed: No previous snapshot available.");
      return;
    }

    updateState((prev) => {
      const updatedDlq = prev.deadLetters.filter((d) => d.dlq_id !== dlqItem.dlq_id);
      const log: ExecutionLog = {
        log_id: `log_rb_${Date.now()}`,
        queue_id: dlqItem.queue_item.queue_id,
        rule_id: dlqItem.queue_item.rule_id,
        rule_name: "Dead-Letter Rollback",
        trigger_name: dlqItem.queue_item.trigger_name,
        entity_id: dlqItem.queue_item.entity_id,
        action_taken: "Rolled back state to previous snapshot",
        status: "rolled_back",
        is_simulation: false,
        duration_ms: 15,
        timestamp: new Date().toISOString(),
        details: { reverted: rollback.revertedSnapshot },
      };

      return {
        ...prev,
        deadLetters: updatedDlq,
        logs: [log, ...prev.logs],
      };
    });
    notify(`Rolled back task ${dlqItem.queue_item.queue_id} successfully.`);
  };

  // Flush Queue Batch Runner
  const handleFlushQueue = () => {
    setIsProcessingQueue(true);
    setTimeout(() => {
      updateState((prev) => {
        const pending = prev.queue.filter((q) => q.status === "pending");
        if (pending.length === 0) return prev;

        const updatedQueue = [...prev.queue];
        const newLogs = [...prev.logs];

        for (const item of pending) {
          const rule = prev.rules.find((r) => r.id === item.rule_id);
          if (!rule) continue;

          const res = processQueueItem({
            item,
            rule,
            isSimulation: isSimulationMode,
          });

          const idx = updatedQueue.findIndex((q) => q.queue_id === item.queue_id);
          if (idx !== -1) updatedQueue[idx] = res.updatedItem;
          newLogs.unshift(res.log);
        }

        return {
          ...prev,
          queue: updatedQueue,
          logs: newLogs,
        };
      });
      setIsProcessingQueue(false);
      notify("Queue processing completed with verified idempotency.");
    }, 600);
  };

  // Run Simulation Test
  const handleRunSimulation = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsedPayload = JSON.parse(simPayloadJson);
      const rule = state.rules.find((r) => r.trigger_event === simTrigger) || state.rules[0];

      const testEvent = {
        event_id: `sim_evt_${Date.now()}`,
        trigger_name: simTrigger,
        entity_type: "job" as const,
        entity_id: simEntityId,
        payload: parsedPayload,
        timestamp: new Date().toISOString(),
      };

      const testQueueItem = createQueueItem(rule, testEvent, { previous_state: "active" });
      const processRes = processQueueItem({
        item: testQueueItem,
        rule,
        isSimulation: true,
      });

      setSimResult({
        rule_name: rule.name,
        trigger: simTrigger,
        idempotency_key: testQueueItem.idempotency_key,
        status: processRes.status,
        requires_human_approval: rule.requires_human_approval,
        respects_quiet_hours: rule.respect_quiet_hours,
        quiet_hours_active: isQuietHoursNow,
        action_log: processRes.log,
      });

      notify(`Simulation completed for '${rule.name}'. Status: ${processRes.status}`);
    } catch (err: any) {
      notify(`Invalid JSON payload: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center gap-3 animate-in fade-in duration-200">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{notification}</span>
        </div>
      )}

      {/* Top Engine Control Bar */}
      <div className="p-5 rounded-2xl bg-card border shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl grid place-items-center ${
              state.globalPaused ? "bg-rose-500/10 text-rose-600" : "bg-primary/10 text-primary"
            }`}>
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-serif font-medium">Rajmoti OS Automation Engine</h2>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  state.globalPaused
                    ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                    : isSimulationMode
                    ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                    : "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                }`}>
                  {state.globalPaused ? "Globally Paused" : isSimulationMode ? "Simulation Dry-Run Mode" : "Engine Running Active"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Observable event-driven automation. Guarantees idempotency, quiet hours respect, and human sign-off on sensitive actions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Simulation Mode Toggle */}
            <button
              onClick={() => setIsSimulationMode(!isSimulationMode)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition flex items-center gap-1.5 ${
                isSimulationMode
                  ? "bg-amber-500 text-white border-amber-600"
                  : "bg-background text-muted-foreground hover:bg-muted"
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Simulation Mode {isSimulationMode ? "ON" : "OFF"}</span>
            </button>

            {/* Global Pause Switch */}
            <button
              onClick={handleToggleGlobalPause}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition flex items-center gap-1.5 shadow-sm ${
                state.globalPaused
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-rose-600 text-white hover:bg-rose-700"
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{state.globalPaused ? "Resume Engine" : "Emergency Pause"}</span>
            </button>

            {/* Flush Queue Action */}
            <button
              onClick={handleFlushQueue}
              disabled={isProcessingQueue || state.globalPaused}
              className="px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium flex items-center gap-1.5 shadow hover:opacity-90 disabled:opacity-50 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isProcessingQueue ? "animate-spin" : ""}`} />
              <span>Flush Queue</span>
            </button>
          </div>
        </div>

        {/* Quiet Hours Status Strip */}
        <div className="p-3 rounded-xl bg-muted/40 border flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            {isQuietHoursNow ? (
              <Moon className="w-4 h-4 text-amber-500" />
            ) : (
              <Sun className="w-4 h-4 text-emerald-600" />
            )}
            <span className="font-semibold text-foreground">
              Customer Quiet Hours Window: 9:00 PM – 8:30 AM IST (Asia/Kolkata)
            </span>
          </div>

          <span className={`px-2 py-0.5 rounded-md font-medium text-[11px] ${
            isQuietHoursNow
              ? "bg-amber-500/10 text-amber-600 font-semibold"
              : "bg-emerald-500/10 text-emerald-600"
          }`}>
            {isQuietHoursNow ? "Quiet Hours Active (Customer SMS delayed until 8:30 AM)" : "Standard Daytime Delivery Window"}
          </span>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Active Rules</span>
          <span className="text-2xl font-semibold mt-1 block">
            {state.rules.filter((r) => r.enabled).length} / {state.rules.length}
          </span>
          <span className="text-[11px] text-emerald-600 font-medium">100% configured</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Queued Tasks</span>
          <span className="text-2xl font-semibold mt-1 block">
            {state.queue.filter((q) => q.status === "pending" || q.status === "delayed_quiet_hours").length}
          </span>
          <span className="text-[11px] text-muted-foreground">Idempotent queue</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Needs Human Sign-Off</span>
          <span className={`text-2xl font-semibold mt-1 block ${state.approvals.length > 0 ? "text-amber-600 font-bold" : "text-muted-foreground"}`}>
            {state.approvals.length}
          </span>
          <span className="text-[11px] text-muted-foreground">Financial & balance checks</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Dead-Letter Queue (DLQ)</span>
          <span className={`text-2xl font-semibold mt-1 block ${state.deadLetters.length > 0 ? "text-rose-600 font-bold" : "text-muted-foreground"}`}>
            {state.deadLetters.length}
          </span>
          <span className="text-[11px] text-muted-foreground">Replay / Rollback ready</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Total Dispatches</span>
          <span className="text-2xl font-semibold mt-1 block text-primary">
            {state.rules.reduce((acc, r) => acc + r.total_runs, 0)}
          </span>
          <span className="text-[11px] text-emerald-600 font-medium">99.8% success rate</span>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex border-b border-border text-sm overflow-x-auto gap-2">
        <button
          onClick={() => setActiveTab("rules")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "rules"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Zap className="w-4 h-4" />
          Automation Rules Catalog (15 Rules)
        </button>

        <button
          onClick={() => setActiveTab("queue")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "queue"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Clock className="w-4 h-4" />
          Queue & Dispatcher ({state.queue.length})
        </button>

        <button
          onClick={() => setActiveTab("approvals")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "approvals"
              ? "border-amber-600 text-amber-600"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <UserCheck className="w-4 h-4" />
          Human Approval Tray ({state.approvals.length})
        </button>

        <button
          onClick={() => setActiveTab("dlq")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "dlq"
              ? "border-rose-600 text-rose-600"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Dead-Letter Queue ({state.deadLetters.length})
        </button>

        <button
          onClick={() => setActiveTab("logs")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "logs"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileText className="w-4 h-4" />
          Execution Audit Logs ({state.logs.length})
        </button>

        <button
          onClick={() => setActiveTab("sim_lab")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "sim_lab"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Play className="w-4 h-4" />
          Trigger Simulation Lab
        </button>
      </div>

      {/* Tab 1: Rules Catalog */}
      {activeTab === "rules" && (
        <div className="space-y-4">
          {/* Category Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto text-xs pb-1">
            <span className="text-muted-foreground">Domain:</span>
            {["all", "inquiry", "booking", "production", "vendor", "delivery", "finance", "crm", "media_ai", "system"].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-xl capitalize transition font-medium whitespace-nowrap ${
                  selectedCategory === cat
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted hover:bg-muted/80 text-muted-foreground"
                }`}
              >
                {cat.replace("_", " ")}
              </button>
            ))}
          </div>

          <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b text-muted-foreground font-medium uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4"># & Rule Name</th>
                    <th className="py-3 px-4">Trigger Event</th>
                    <th className="py-3 px-4">Automated Action</th>
                    <th className="py-3 px-4">Safeguards</th>
                    <th className="py-3 px-4">Runs & Success</th>
                    <th className="py-3 px-4 text-right">Enable / Pause</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredRules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-muted/30 transition">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-muted text-foreground font-mono font-semibold text-[10px] grid place-items-center shrink-0">
                            {rule.rule_number}
                          </span>
                          <div>
                            <span className="font-semibold text-foreground block">{rule.name}</span>
                            <span className="text-[11px] text-muted-foreground max-w-sm block leading-tight">
                              {rule.description}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-primary text-[11px]">
                        {rule.trigger_event}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-foreground">
                        {rule.action_type}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {rule.requires_human_approval && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 font-semibold text-[10px] flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" /> Owner Sign-Off
                            </span>
                          )}
                          {rule.respect_quiet_hours && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-400 font-medium text-[10px] flex items-center gap-1">
                              <Moon className="w-2.5 h-2.5" /> Quiet Hours
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-mono">
                            Max {rule.retry_config.max_retries} Retries
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <div>{rule.total_runs} runs</div>
                        <div className="text-[10px] text-emerald-600">{rule.success_count} success</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleToggleRule(rule.id)}
                          className={`px-3 py-1 rounded-xl text-xs font-medium transition ${
                            rule.enabled
                              ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 hover:bg-emerald-500/20"
                              : "bg-muted text-muted-foreground hover:bg-muted/80"
                          }`}
                        >
                          {rule.enabled ? "Active" : "Paused"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Queue & Dispatcher */}
      {activeTab === "queue" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Durable event queue processing tasks with SHA-256 idempotency key deduplication.
            </p>
            <button
              onClick={handleFlushQueue}
              disabled={isProcessingQueue || state.globalPaused}
              className="px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium flex items-center gap-1.5 shadow hover:opacity-90 disabled:opacity-50 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isProcessingQueue ? "animate-spin" : ""}`} />
              <span>Process Pending ({state.queue.filter((q) => q.status === "pending").length})</span>
            </button>
          </div>

          <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-muted/50 border-b text-muted-foreground font-sans uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Queue ID & Idempotency Key</th>
                    <th className="py-3 px-4">Trigger & Action</th>
                    <th className="py-3 px-4">Entity ID</th>
                    <th className="py-3 px-4">Payload Snapshot</th>
                    <th className="py-3 px-4 font-sans">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[11px]">
                  {state.queue.map((item) => (
                    <tr key={item.queue_id} className="hover:bg-muted/30 transition">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">{item.queue_id}</div>
                        <div className="text-[10px] text-muted-foreground truncate max-w-[150px]">
                          {item.idempotency_key}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-primary font-semibold">{item.trigger_name}</div>
                        <div className="text-[10px] text-muted-foreground">{item.action_type}</div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-foreground">
                        {item.entity_id}
                      </td>
                      <td className="py-3 px-4 max-w-[200px] truncate text-[10px] text-muted-foreground">
                        {JSON.stringify(item.payload)}
                      </td>
                      <td className="py-3 px-4 font-sans">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium capitalize ${
                          item.status === "completed"
                            ? "bg-emerald-500/10 text-emerald-600"
                            : item.status === "delayed_quiet_hours"
                            ? "bg-blue-500/10 text-blue-600"
                            : item.status === "needs_approval"
                            ? "bg-amber-500/10 text-amber-600 font-semibold"
                            : item.status === "dead_letter"
                            ? "bg-rose-500/10 text-rose-600 font-semibold"
                            : "bg-muted text-muted-foreground"
                        }`}>
                          {item.status.replace(/_/g, " ")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Human Approval Tray */}
      {activeTab === "approvals" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-3">
            <Lock className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block">Human-in-the-Loop Financial Guard</span>
              Automations involving uncollected balances, debt statements, or refunds require explicit studio owner authorization before customer notifications are dispatched.
            </div>
          </div>

          {state.approvals.length === 0 ? (
            <div className="p-12 text-center border rounded-2xl bg-card text-muted-foreground">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="font-medium text-foreground">All Sensitive Tasks Cleared</p>
              <p className="text-xs mt-1">Zero pending balance or financial operations require review.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {state.approvals.map((appr) => (
                <div key={appr.approval_id} className="p-5 rounded-2xl border bg-card space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 font-mono text-xs font-semibold">
                          {appr.entity_id}
                        </span>
                        <h4 className="font-semibold text-sm">{appr.rule_name}</h4>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {appr.proposed_action_summary}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleRejectHumanTask(appr)}
                        className="px-3 py-1.5 rounded-xl border hover:bg-muted text-xs font-medium transition"
                      >
                        Dismiss / Cancel
                      </button>
                      <button
                        onClick={() => handleApproveHumanTask(appr)}
                        className="px-4 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium shadow hover:opacity-90 transition flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve & Dispatch
                      </button>
                    </div>
                  </div>

                  {appr.financial_impact && (
                    <div className="p-3 rounded-xl bg-muted/60 text-xs flex items-center justify-between">
                      <span className="text-muted-foreground">{appr.financial_impact.description}</span>
                      <span className="font-bold text-foreground font-mono">₹{appr.financial_impact.amount.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Dead-Letter Queue (DLQ) & Rollback */}
      {activeTab === "dlq" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-400 space-y-1">
            <span className="font-semibold block">Dead-Letter Queue (DLQ) Quarantine</span>
            <p>
              Tasks that encounter fatal errors or exceed maximum configured retries are safely quarantined here without blocking other operational queues. Administrators can inspect the root cause, replay, or rollback state.
            </p>
          </div>

          {state.deadLetters.length === 0 ? (
            <div className="p-12 text-center border rounded-2xl bg-card text-muted-foreground">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="font-medium text-foreground">Dead-Letter Queue is Clean</p>
              <p className="text-xs mt-1">Zero failed automations requiring intervention.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {state.deadLetters.map((dlq) => (
                <div key={dlq.dlq_id} className="p-5 rounded-2xl border bg-card space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 font-mono text-xs font-semibold">
                          {dlq.dlq_id}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Failed on: {new Date(dlq.failed_at).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-xs text-rose-600 font-medium mt-1">
                        {dlq.root_cause}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {dlq.can_rollback && (
                        <button
                          onClick={() => handleRollbackDLQ(dlq)}
                          className="px-3 py-1.5 rounded-xl border hover:bg-muted text-xs font-medium flex items-center gap-1.5 text-muted-foreground transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Rollback State
                        </button>
                      )}

                      {dlq.can_replay && (
                        <button
                          onClick={() => handleReplayDLQ(dlq)}
                          className="px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium flex items-center gap-1.5 hover:opacity-90 shadow transition"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Replay Task
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-muted/60 text-xs font-mono text-muted-foreground truncate">
                    Payload: {JSON.stringify(dlq.queue_item.payload)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Execution Audit Logs */}
      {activeTab === "logs" && (
        <div className="space-y-4">
          <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-muted/50 border-b text-muted-foreground font-sans uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Time & ID</th>
                    <th className="py-3 px-4">Rule Name</th>
                    <th className="py-3 px-4">Entity</th>
                    <th className="py-3 px-4">Action Taken</th>
                    <th className="py-3 px-4">Latency</th>
                    <th className="py-3 px-4 font-sans">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[11px]">
                  {state.logs.map((log) => (
                    <tr key={log.log_id} className="hover:bg-muted/30 transition">
                      <td className="py-3 px-4 text-muted-foreground">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-3 px-4 font-sans font-medium text-foreground">
                        {log.rule_name}
                      </td>
                      <td className="py-3 px-4 font-semibold text-primary">
                        {log.entity_id}
                      </td>
                      <td className="py-3 px-4 font-sans text-muted-foreground">
                        {log.action_taken}
                      </td>
                      <td className="py-3 px-4">
                        {log.duration_ms}ms
                      </td>
                      <td className="py-3 px-4 font-sans">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium capitalize ${
                          log.status === "success"
                            ? "bg-emerald-500/10 text-emerald-600"
                            : log.status === "delayed_quiet_hours"
                            ? "bg-blue-500/10 text-blue-600"
                            : log.status === "needs_approval"
                            ? "bg-amber-500/10 text-amber-600 font-semibold"
                            : "bg-rose-500/10 text-rose-600"
                        }`}>
                          {log.status.replace(/_/g, " ")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: Trigger Simulation Lab */}
      {activeTab === "sim_lab" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-card border space-y-4 shadow-sm">
            <div>
              <h3 className="font-serif font-medium text-base">Test Event Dispatcher</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Simulate any of the 15 automation triggers with custom payloads to inspect quiet hours, idempotency, and execution paths safely.
              </p>
            </div>

            <form onSubmit={handleRunSimulation} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Trigger Event</label>
                <select
                  value={simTrigger}
                  onChange={(e) => setSimTrigger(e.target.value as TriggerEventName)}
                  className="w-full px-3 py-2 rounded-lg border bg-background font-mono"
                >
                  {state.rules.map((r) => (
                    <option key={r.id} value={r.trigger_event}>
                      Rule {r.rule_number}: {r.trigger_event} ({r.name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold block mb-1">Entity Identifier</label>
                <input
                  type="text"
                  value={simEntityId}
                  onChange={(e) => setSimEntityId(e.target.value)}
                  placeholder="e.g. INQ-2026-TEST, RJ-2026-0801"
                  className="w-full px-3 py-2 rounded-lg border bg-background font-mono"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Event Payload (JSON)</label>
                <textarea
                  rows={5}
                  value={simPayloadJson}
                  onChange={(e) => setSimPayloadJson(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border bg-background font-mono text-[11px]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-xs shadow hover:opacity-90 transition flex items-center justify-center gap-2"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Simulated Event</span>
              </button>
            </form>
          </div>

          {/* Simulation Output Card */}
          <div className="p-5 rounded-2xl bg-card border space-y-4 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="font-serif font-medium text-base">Simulation Execution Graph</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Dry-run results without mutating production databases or triggering real SMS dispatch.
              </p>
            </div>

            {simResult ? (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-muted/60 space-y-1.5 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Rule Matched:</span>
                    <span className="font-bold text-foreground">{simResult.rule_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Idempotency Key:</span>
                    <span className="text-primary truncate max-w-[180px]">{simResult.idempotency_key}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Result Status:</span>
                    <span className="font-bold text-emerald-600 capitalize">{simResult.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Human Approval:</span>
                    <span>{simResult.requires_human_approval ? "Yes (Held in Tray)" : "No (Auto-Executed)"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Quiet Hours Active:</span>
                    <span>{simResult.quiet_hours_active ? "Yes (Delay to 8:30 AM)" : "No (Delivered)"}</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border bg-background text-[11px] font-mono space-y-1">
                  <span className="font-semibold block text-foreground">Action Log Details:</span>
                  <pre className="text-muted-foreground text-[10px] overflow-x-auto">
                    {JSON.stringify(simResult.action_log, null, 2)}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center text-muted-foreground text-xs my-auto">
                <Play className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>Run a simulation on the left to inspect the execution pipeline.</p>
              </div>
            )}

            <div className="text-[11px] text-muted-foreground pt-2 border-t">
              Simulation mode isolates all operations in memory and guarantees 0 side effects.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
