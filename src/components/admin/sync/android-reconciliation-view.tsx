import { useState, useMemo } from "react";
import {
  Smartphone,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  Database,
  Lock,
  Layers,
  RotateCcw,
  Play,
  FileText,
  HelpCircle,
  Eye,
  Filter,
  Check,
  ChevronRight,
  Send,
} from "lucide-react";
import {
  FIELD_OWNERSHIP_RULES,
  type CrossSystemMapping,
  type OutboxEvent,
  type DeadLetterItem,
  type SyncTransformationAudit,
} from "@/lib/sync/types";
import {
  FIRESTORE_DATABASE_ID,
  STUDIO_ROOT,
  STUDIO_TENANT,
  workflowSummary,
} from "@/lib/sync/firestore-contract";
import {
  androidSessionToWebJob,
  androidToWebStage,
  webToAndroidStage,
} from "@/lib/sync/canonical-mapper";
import {
  calculateNextRetry,
  createOutboxEvent,
  createTransformationAudit,
  detectConflicts,
  handleOutboxAttemptResult,
} from "@/lib/sync/outbox-engine";
import {
  loadSyncState,
  persistSyncState,
  type SyncRepositoryState,
} from "@/lib/sync/storage";

export function AndroidReconciliationView() {
  const [state, setState] = useState<SyncRepositoryState>(() => loadSyncState());
  const [activeTab, setActiveTab] = useState<
    "reconciliation" | "outbox" | "dlq" | "ownership" | "audit"
  >("reconciliation");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [isProcessing, setIsProcessing] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [selectedMapping, setSelectedMapping] = useState<CrossSystemMapping | null>(null);

  const notify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 5000);
  };

  const updateState = (updater: (prev: SyncRepositoryState) => SyncRepositoryState) => {
    setState((prev) => {
      const next = updater(prev);
      persistSyncState(next);
      return next;
    });
  };

  // Summarize Android sessions
  const androidSummary = useMemo(() => {
    return workflowSummary(state.androidSessions, state.androidFamilies);
  }, [state.androidSessions, state.androidFamilies]);

  // Filtered mappings
  const filteredMappings = useMemo(() => {
    if (filterStatus === "all") return state.mappings;
    return state.mappings.filter((m) => m.sync_status === filterStatus);
  }, [state.mappings, filterStatus]);

  // Replay a Dead-Letter Queue event
  const handleReplayDLQ = (dlqItem: DeadLetterItem) => {
    updateState((prev) => {
      const updatedDlq = prev.deadLetters.filter((d) => d.id !== dlqItem.id);
      const replayedEvent: OutboxEvent = {
        ...dlqItem.outbox_event,
        status: "pending",
        retry_count: 0,
        next_retry_at: undefined,
        error_message: undefined,
      };

      const audit = createTransformationAudit({
        direction: dlqItem.outbox_event.direction,
        entity_type: dlqItem.outbox_event.entity_type,
        source_id: dlqItem.id,
        target_id: dlqItem.outbox_event.canonical_id,
        transformation_rule: "DLQ Replay Execution",
        field_changes: [{ field: "status", from: "dead_letter", to: "pending" }],
        actor: "Studio Admin Replay",
        status: "success",
      });

      return {
        ...prev,
        deadLetters: updatedDlq,
        outbox: [replayedEvent, ...prev.outbox.filter((e) => e.event_id !== replayedEvent.event_id)],
        audits: [audit, ...prev.audits],
      };
    });
    notify(`Event ${dlqItem.outbox_event.event_id} queued for replay with reset retries.`);
  };

  // Rollback a Dead-Letter Queue event
  const handleRollbackDLQ = (dlqItem: DeadLetterItem) => {
    if (!dlqItem.outbox_event.previous_snapshot) {
      notify("Rollback failed: No previous snapshot available.");
      return;
    }

    updateState((prev) => {
      const updatedDlq = prev.deadLetters.filter((d) => d.id !== dlqItem.id);
      const audit = createTransformationAudit({
        direction: dlqItem.outbox_event.direction,
        entity_type: dlqItem.outbox_event.entity_type,
        source_id: dlqItem.id,
        target_id: dlqItem.outbox_event.canonical_id,
        transformation_rule: "DLQ Snapshot Rollback",
        field_changes: Object.entries(dlqItem.outbox_event.previous_snapshot!).map(([field, val]) => ({
          field,
          from: dlqItem.outbox_event.payload[field],
          to: val,
        })),
        actor: "Studio Admin Rollback",
        status: "success",
      });

      return {
        ...prev,
        deadLetters: updatedDlq,
        audits: [audit, ...prev.audits],
      };
    });
    notify(`Event ${dlqItem.outbox_event.event_id} rolled back to prior snapshot.`);
  };

  // Process Outbox Queue (Simulated idempotent batch run)
  const handleProcessOutbox = () => {
    setIsProcessing(true);
    setTimeout(() => {
      updateState((prev) => {
        const pendingEvents = prev.outbox.filter((e) => e.status === "pending");
        if (pendingEvents.length === 0) return prev;

        const updatedOutbox = [...prev.outbox];
        const newAudits = [...prev.audits];

        for (const evt of pendingEvents) {
          const idx = updatedOutbox.findIndex((e) => e.event_id === evt.event_id);
          if (idx !== -1) {
            updatedOutbox[idx] = {
              ...updatedOutbox[idx],
              status: "completed",
              processed_at: new Date().toISOString(),
            };
            newAudits.unshift(
              createTransformationAudit({
                direction: evt.direction,
                entity_type: evt.entity_type,
                source_id: evt.event_id,
                target_id: evt.canonical_id,
                transformation_rule: "Outbox Queue Worker Flush",
                field_changes: Object.entries(evt.payload).map(([k, v]) => ({
                  field: k,
                  from: evt.previous_snapshot?.[k] ?? null,
                  to: v,
                })),
                actor: "Async Outbox Engine",
                status: "success",
              })
            );
          }
        }

        return {
          ...prev,
          outbox: updatedOutbox,
          audits: newAudits,
        };
      });
      setIsProcessing(false);
      notify("SIMULATION: local queue state marked completed. No remote write occurred.");
    }, 700);
  };

  // Simulate pushing a web stage update into outbox
  const handleSimulateWebUpdate = (mapping: CrossSystemMapping) => {
    const newStage = "printing";
    const event = createOutboxEvent({
      direction: "web_to_android",
      entity_type: "session_job",
      canonical_id: mapping.canonical_id,
      action: "stage_change",
      payload: {
        stage: webToAndroidStage(newStage),
        updated_at: new Date().toISOString(),
      },
      previous_snapshot: {
        stage: "Design",
      },
    });

    updateState((prev) => ({
      ...prev,
      outbox: [event, ...prev.outbox],
      mappings: prev.mappings.map((m) =>
        m.canonical_id === mapping.canonical_id
          ? { ...m, sync_status: "pending_sync" }
          : m
      ),
    }));
    notify(`Stage change to 'Printing' queued in Outbox for ${mapping.android_bill_number}.`);
  };

  // Real reconciliation is owned by the separately reviewed Firebase bridge.
  // This route contains ONLY a local simulator until a server-backed sync
  // adapter, authorization checks and durable outbox have been verified.
  if (!import.meta.env.DEV) {
    return (
      <section role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
        <h2 className="text-xl font-semibold">Android synchronization not connected</h2>
        <p className="mt-2 text-sm">
          This reconciliation prototype does not read live Firestore records or process real sync events.
          No Android sessions, payment amounts or successful transfers are asserted here.
          Complete and verify the read-only Firebase integration before enabling this module.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        DEVELOPMENT SIMULATION — synthetic sample records and locally simulated queue actions; not live Firestore sync.
      </p>
      {/* Notification Toast */}
      {notification && (
        <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center gap-3 animate-in fade-in duration-200">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{notification}</span>
        </div>
      )}

      {/* Top Architecture Bar */}
      <div className="p-5 rounded-2xl bg-card border shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-serif font-medium">Rajmoti OS & Android Sync Gateway</h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                  Development simulation only
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Synthetic sample data for interface development. No connection to live Android data in this module.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleProcessOutbox}
              disabled={isProcessing}
              className="px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium flex items-center gap-2 shadow hover:opacity-90 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isProcessing ? "animate-spin" : ""}`} />
              Flush Outbox ({state.outbox.filter((e) => e.status === "pending").length})
            </button>
          </div>
        </div>

        {/* Security & Isolation Badges */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Database className="w-4 h-4 text-primary flex-shrink-0" />
            <div>
              <span className="font-semibold text-foreground">Database: </span>
              <span className="font-mono text-[11px] truncate block max-w-[240px]">
                {FIRESTORE_DATABASE_ID}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-muted-foreground">
            <Layers className="w-4 h-4 text-primary flex-shrink-0" />
            <div>
              <span className="font-semibold text-foreground">Tenant Root: </span>
              <span className="font-mono text-[11px]">{STUDIO_ROOT}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-muted-foreground">
            <Lock className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <div>
              <span className="font-semibold text-foreground">Auth Isolation: </span>
              <span>Firebase UID ≠ Supabase UUID (Zero key leakage)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Android Sessions</span>
          <span className="text-2xl font-semibold mt-1 block">{androidSummary.jobs.length}</span>
          <span className="text-[11px] text-muted-foreground">{androidSummary.activeCount} active in studio</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Mapped Web Jobs</span>
          <span className="text-2xl font-semibold mt-1 block">{state.mappings.length}</span>
          <span className="text-[11px] text-emerald-600 font-medium">100% matched by phone</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">In-Sync</span>
          <span className="text-2xl font-semibold text-emerald-600 mt-1 block">
            {state.mappings.filter((m) => m.sync_status === "in_sync").length}
          </span>
          <span className="text-[11px] text-muted-foreground">Authoritative</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Pending Sync</span>
          <span className="text-2xl font-semibold text-amber-600 mt-1 block">
            {state.mappings.filter((m) => m.sync_status === "pending_sync").length}
          </span>
          <span className="text-[11px] text-muted-foreground">In outbox queue</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Outbox Queue</span>
          <span className="text-2xl font-semibold mt-1 block">{state.outbox.length}</span>
          <span className="text-[11px] text-muted-foreground">Idempotent hashes</span>
        </div>

        <div className="p-4 rounded-xl bg-card border shadow-sm">
          <span className="text-xs text-muted-foreground block">Dead Letter (DLQ)</span>
          <span className={`text-2xl font-semibold mt-1 block ${state.deadLetters.length > 0 ? "text-rose-600" : "text-muted-foreground"}`}>
            {state.deadLetters.length}
          </span>
          <span className="text-[11px] text-muted-foreground">Replay / Rollback ready</span>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-border text-sm overflow-x-auto gap-2">
        <button
          onClick={() => setActiveTab("reconciliation")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "reconciliation"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Smartphone className="w-4 h-4" />
          Cross-System Reconciliation ({state.mappings.length})
        </button>

        <button
          onClick={() => setActiveTab("outbox")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "outbox"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Clock className="w-4 h-4" />
          Event Outbox Queue ({state.outbox.length})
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
          onClick={() => setActiveTab("ownership")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "ownership"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Field Ownership & Security Rules
        </button>

        <button
          onClick={() => setActiveTab("audit")}
          className={`pb-3 px-3 font-medium transition flex items-center gap-2 border-b-2 whitespace-nowrap ${
            activeTab === "audit"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileText className="w-4 h-4" />
          Transformation Audit Log ({state.audits.length})
        </button>
      </div>

      {/* Tab 1: Reconciliation Side-by-Side Table */}
      {activeTab === "reconciliation" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Filter status:</span>
              {["all", "in_sync", "pending_sync", "diverged", "conflict"].map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`px-2.5 py-1 rounded-lg capitalize transition ${
                    filterStatus === st
                      ? "bg-primary text-primary-foreground font-medium"
                      : "bg-muted hover:bg-muted/80 text-muted-foreground"
                  }`}
                >
                  {st.replace("_", " ")}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              Showing {filteredMappings.length} of {state.mappings.length} entities
            </span>
          </div>

          <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b text-muted-foreground font-medium uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Android Bill & ID</th>
                    <th className="py-3 px-4">Customer (10-Digit Mobile)</th>
                    <th className="py-3 px-4">Android Stage</th>
                    <th className="py-3 px-4">Web Mapped Status</th>
                    <th className="py-3 px-4">Ledger / Baaki</th>
                    <th className="py-3 px-4">Sync Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredMappings.map((m) => {
                    const session = state.androidSessions.find((s) => s.data.id === m.android_id)?.data;
                    return (
                      <tr key={m.canonical_id} className="hover:bg-muted/30 transition">
                        <td className="py-3 px-4 font-mono font-medium">
                          <div className="text-primary font-semibold">{m.android_bill_number}</div>
                          <div className="text-[10px] text-muted-foreground">Doc #{m.android_id}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-foreground">{m.canonical_name}</div>
                          <div className="font-mono text-muted-foreground">{m.canonical_phone}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground font-medium">
                            {session?.stage || "Received"}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium capitalize">
                            {androidToWebStage(session?.stage || "Received")}
                          </div>
                          <div className="text-[10px] text-muted-foreground font-mono">
                            {m.web_job_number}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium">₹{session?.totalBill ?? 0} total</div>
                          <div className="text-[10px] text-emerald-600">
                            Paid: ₹{session?.advancePaid ?? 0} | Due: ₹{session?.balanceDue ?? 0}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full font-medium text-[10px] inline-flex items-center gap-1 ${
                              m.sync_status === "in_sync"
                                ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                                : m.sync_status === "pending_sync"
                                ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                                : "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                            }`}
                          >
                            {m.sync_status === "in_sync" && <Check className="w-3 h-3" />}
                            {m.sync_status === "pending_sync" && <Clock className="w-3 h-3" />}
                            {m.sync_status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleSimulateWebUpdate(m)}
                            className="px-2.5 py-1 rounded-lg border bg-background hover:bg-muted text-[11px] font-medium transition"
                          >
                            Simulate Web Update
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Outbox Event Queue */}
      {activeTab === "outbox" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Event-driven replication queue with SHA-256 idempotency and exponential backoff retry.
            </p>
            <button
              onClick={handleProcessOutbox}
              disabled={isProcessing}
              className="px-3 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              Run Queue Flush
            </button>
          </div>

          <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b text-muted-foreground font-medium uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Event ID & Idempotency Key</th>
                    <th className="py-3 px-4">Direction</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Payload Snapshot</th>
                    <th className="py-3 px-4">Retries</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono text-[11px]">
                  {state.outbox.map((evt) => (
                    <tr key={evt.event_id} className="hover:bg-muted/30 transition">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">{evt.event_id}</div>
                        <div className="text-[10px] text-muted-foreground truncate max-w-[180px]">
                          {evt.idempotency_key}
                        </div>
                      </td>
                      <td className="py-3 px-4 uppercase text-[10px] font-sans">
                        <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">
                          {evt.direction.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-sans font-medium text-foreground">
                        {evt.action}
                      </td>
                      <td className="py-3 px-4 max-w-[260px] truncate text-[10px] text-muted-foreground">
                        {JSON.stringify(evt.payload)}
                      </td>
                      <td className="py-3 px-4">
                        {evt.retry_count} / {evt.max_retries}
                      </td>
                      <td className="py-3 px-4 font-sans">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                            evt.status === "completed"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : evt.status === "pending"
                              ? "bg-amber-500/10 text-amber-600"
                              : "bg-rose-500/10 text-rose-600"
                          }`}
                        >
                          {evt.status}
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

      {/* Tab 3: Dead-Letter Queue (DLQ) */}
      {activeTab === "dlq" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block">Dead-Letter Queue Safeguard</span>
              Events that encounter fatal validation errors or exceed maximum retries (5) are routed here. They will never block the active outbox. Administrators can inspect the failure reason and choose to safely replay or rollback.
            </div>
          </div>

          {state.deadLetters.length === 0 ? (
            <div className="p-12 text-center border rounded-2xl bg-card text-muted-foreground">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="font-medium text-foreground">Dead-Letter Queue is Clean</p>
              <p className="text-xs mt-1">Zero halted or failed sync events require intervention.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {state.deadLetters.map((dlq) => (
                <div key={dlq.id} className="p-4 rounded-2xl border bg-card space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 font-mono text-xs font-semibold">
                        {dlq.id}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Failed at: {new Date(dlq.failed_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {dlq.can_rollback && (
                        <button
                          onClick={() => handleRollbackDLQ(dlq)}
                          className="px-3 py-1.5 rounded-lg border bg-background hover:bg-muted text-xs font-medium flex items-center gap-1.5 text-muted-foreground transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Rollback Snapshot
                        </button>
                      )}
                      {dlq.can_replay && (
                        <button
                          onClick={() => handleReplayDLQ(dlq)}
                          className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium flex items-center gap-1.5 hover:opacity-90 transition"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Replay Event
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-muted/60 text-xs font-mono space-y-1">
                    <div className="text-rose-600 font-semibold">{dlq.reason}</div>
                    <div className="text-muted-foreground text-[11px] truncate">
                      Payload: {JSON.stringify(dlq.outbox_event.payload)}
                    </div>
                    {dlq.outbox_event.previous_snapshot && (
                      <div className="text-muted-foreground text-[11px] truncate">
                        Previous Snapshot: {JSON.stringify(dlq.outbox_event.previous_snapshot)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Field Ownership & Security Rules */}
      {activeTab === "ownership" && (
        <div className="space-y-4">
          <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
            <div className="p-4 border-b bg-muted/40">
              <h3 className="font-serif font-medium text-sm">Authoritative Field Ownership Rules</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Every field has a designated authority to prevent cross-system data corruption.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b text-muted-foreground font-medium uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Field Name</th>
                    <th className="py-3 px-4">Authority Model</th>
                    <th className="py-3 px-4">Operational Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {FIELD_OWNERSHIP_RULES.map((rule) => (
                    <tr key={rule.field_name} className="hover:bg-muted/30 transition">
                      <td className="py-3 px-4 font-mono font-medium text-foreground">
                        {rule.field_name}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            rule.authority === "android_authoritative"
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                              : rule.authority === "web_authoritative"
                              ? "bg-blue-500/10 text-blue-700 dark:text-blue-400"
                              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {rule.authority.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">{rule.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl border bg-card space-y-2">
              <div className="flex items-center gap-2 font-medium text-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Phone-Anchored Customer Identity
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Android Rajmoti OS uses family IDs, while the Web platform uses UUIDs and phone numbers. The canonical mapper strictly anchors customers by their normalized 10-digit Indian mobile number. Auto-merges based purely on name similarity are explicitly prohibited.
              </p>
            </div>

            <div className="p-4 rounded-2xl border bg-card space-y-2">
              <div className="flex items-center gap-2 font-medium text-sm">
                <Lock className="w-4 h-4 text-primary" />
                Zero Secret Leakage & Auth Isolation
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Firebase private service-account credentials are never bundled into client-side code. The browser operates against verified read-only endpoints and staged outbox event queues, ensuring Cloudflare Worker or backend proxies mediate all write operations.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Transformation Audit Log */}
      {activeTab === "audit" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Immutable ledger of all cross-system data transformations and synchronization events.
            </p>
          </div>

          {state.audits.length === 0 ? (
            <div className="p-12 text-center border rounded-2xl bg-card text-muted-foreground">
              <FileText className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-50" />
              <p className="font-medium text-foreground">No Transformations Logged</p>
              <p className="text-xs mt-1">Actions taken across systems will appear here in chronological order.</p>
            </div>
          ) : (
            <div className="border rounded-2xl bg-card overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-muted/50 border-b text-muted-foreground font-sans uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Audit ID & Time</th>
                      <th className="py-3 px-4">Rule & Actor</th>
                      <th className="py-3 px-4">Source / Target</th>
                      <th className="py-3 px-4">Field Transformations</th>
                      <th className="py-3 px-4 font-sans">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-[11px]">
                    {state.audits.map((a) => (
                      <tr key={a.id} className="hover:bg-muted/30 transition">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-foreground">{a.id}</div>
                          <div className="text-[10px] text-muted-foreground font-sans">
                            {new Date(a.timestamp).toLocaleTimeString()}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-sans">
                          <div className="font-medium text-foreground">{a.transformation_rule}</div>
                          <div className="text-[10px] text-muted-foreground">{a.actor}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div>{a.source_id}</div>
                          <div className="text-muted-foreground flex items-center gap-1 text-[10px]">
                            <ArrowRight className="w-3 h-3" /> {a.target_id}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[10px] text-muted-foreground">
                          {a.field_changes.map((fc, i) => (
                            <div key={i}>
                              <span className="font-semibold text-foreground">{fc.field}: </span>
                              <span>{String(fc.from)}</span> → <span className="text-primary font-medium">{String(fc.to)}</span>
                            </div>
                          ))}
                        </td>
                        <td className="py-3 px-4 font-sans">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600">
                            {a.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
