import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  CloudOff,
  Gift,
  LayoutGrid,
  ListFilter,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Wifi,
  WifiOff,
  Building2,
  Printer,
  CheckSquare,
  Square,
  X,
  Layers,
  ChevronLeft,
} from "lucide-react";
import { toast } from "sonner";
import { StudioJobEditor } from "@/components/admin/studio-job-editor";
import { useAuth } from "@/lib/use-auth";
import { formatPrice, whatsappLink } from "@/lib/site";
import {
  emptyJob,
  fetchStudioJobs,
  isReviewed,
  getNextStage,
  JOB_TEMPLATES,
  mergePending,
  phoneDigits,
  readCache,
  readPendingQueue,
  readConflicts,
  saveCache,
  savePendingQueue,
  saveConflicts,
  STAGES,
  STAGE_LABELS,
  PRIORITIES,
  VENDORS,
  today,
  tomorrow,
  writeJob,
  type StudioJob,
  type JobStage,
  type JobPriority,
  type QueuedJobAction,
  type JobConflict,
} from "@/lib/studio-jobs";
import {
  queueJobSave,
  syncOfflineQueue,
  resolveConflict,
} from "@/lib/studio-jobs-sync";

export const Route = createFileRoute("/admin/workflow")({
  head: () => ({ meta: [{ title: "Studio Production & Workflow | Rajmoti Studio" }] }),
  component: StudioWorkflow,
});

type View = "board" | "all" | "calendar" | "vendors" | "today" | "templates";

const PRIORITY_CLASS: Record<JobPriority, string> = {
  urgent: "bg-[#ffede5] text-[#a53d1d] border-red-200",
  high: "bg-[#fff0de] text-[#a16b21] border-amber-200",
  normal: "bg-[#edf2ea] text-[#516953] border-emerald-200",
  low: "bg-[#f0f0f0] text-[#666] border-zinc-200",
};

const formatDate = (s?: string | null) =>
  s ? new Date(`${s}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "Unscheduled";

function StudioWorkflow() {
  const { user, isAdmin } = useAuth();
  const userId = user?.id || "demo-admin";

  const [jobs, setJobs] = useState<StudioJob[]>([]);
  const [pending, setPending] = useState<QueuedJobAction[]>([]);
  const [conflicts, setConflicts] = useState<JobConflict[]>([]);
  const [activeConflict, setActiveConflict] = useState<JobConflict | null>(null);

  const syncingRef = useRef(false);
  const [online, setOnline] = useState(true);
  const [backendReady, setBackendReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  const [view, setView] = useState<View>("board");
  const [search, setSearch] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [editor, setEditor] = useState<StudioJob | null>(null);
  const [day, setDay] = useState(today());
  const [priorityFilter, setPriorityFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");

  // Batch Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchStage, setBatchStage] = useState<string>("");
  const [batchVendor, setBatchVendor] = useState<string>("");

  // Print Slips state
  const [printJobs, setPrintJobs] = useState<StudioJob[] | null>(null);

  const load = useCallback(async (id: string) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setBackendReady(false);
      setLoading(false);
      return;
    }
    try {
      const remote = await fetchStudioJobs();
      const queue = readPendingQueue(id);
      const combined = mergePending(remote, queue);
      setJobs(combined);
      saveCache(id, combined);
      setBackendReady(true);
      setError("");
    } catch (e) {
      setBackendReady(false);
      setError(
        e instanceof Error
          ? `Database check: ${e.message}. Using browser-saved offline records.`
          : "Database unavailable. Using browser-saved offline records.",
      );
      setJobs(mergePending(readCache(id), readPendingQueue(id)));
    } finally {
      setLoading(false);
    }
  }, []);

  const triggerSync = useCallback(async (id: string) => {
    if (syncingRef.current || !navigator.onLine) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const res = await syncOfflineQueue(id);
      if (res.error) {
        setError(res.error);
      } else {
        if (res.syncedCount > 0) {
          toast.success(`Synchronized ${res.syncedCount} job update(s)`);
        }
        if (res.conflicts.length > 0) {
          setConflicts(res.conflicts);
          toast.warning(`${res.conflicts.length} edit conflict(s) detected! Review before overwriting.`);
        } else {
          setConflicts([]);
        }
      }
      setPending(readPendingQueue(id));
      await load(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [load]);

  useEffect(() => {
    if (!userId) return;
    const currentQueue = readPendingQueue(userId);
    const storedConflicts = readConflicts(userId);
    setPending(currentQueue);
    setConflicts(storedConflicts);
    setJobs(mergePending(readCache(userId), currentQueue));
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);

    void load(userId).then(() => {
      if (typeof navigator !== "undefined" && navigator.onLine && currentQueue.length) {
        void triggerSync(userId);
      }
    });

    const onOnline = () => {
      setOnline(true);
      void triggerSync(userId);
    };
    const onOffline = () => {
      setOnline(false);
      setBackendReady(false);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [userId, load, triggerSync]);

  const handleSaveJob = async (item: StudioJob) => {
    if (!userId) throw new Error("Sign in first to save jobs.");
    const { jobs: nextJobs, queue: nextQueue } = queueJobSave(userId, item);
    setJobs(nextJobs);
    setPending(nextQueue);
    toast.success(
      navigator.onLine ? "Job saved & syncing..." : "Saved safely to browser (offline)",
    );
    if (navigator.onLine) void triggerSync(userId);
  };

  const advance = (job: StudioJob) => {
    const next = getNextStage(job);
    if (!next || next === "delivered") return setEditor(job);
    void handleSaveJob({
      ...job,
      job_status: next,
      delivery_status: next === "ready" ? "ready" : job.delivery_status,
    });
  };

  // Filtered jobs
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs
      .filter((job) => {
        if (!showDone && job.job_status === "delivered") return false;
        if (priorityFilter && job.priority !== priorityFilter) return false;
        if (vendorFilter && job.vendor_name !== vendorFilter) return false;
        if (!q) return true;
        return [
          job.job_number,
          job.customer_name,
          job.phone,
          job.photo_type,
          job.requested_size,
          job.vendor_name,
          job.vendor_order_ref,
          job.memorial_name,
          job.notes,
          job.background_instructions,
          job.restoration_instructions,
        ].some((v) => (v || "").toLowerCase().includes(q));
      })
      .sort((a, b) => {
        const rank = { urgent: 0, high: 1, normal: 2, low: 3 };
        return rank[a.priority] - rank[b.priority] || (a.due_on || "9999").localeCompare(b.due_on || "9999");
      });
  }, [jobs, showDone, search, priorityFilter, vendorFilter]);

  // Metric counts
  const active = jobs.filter((job) => job.job_status !== "delivered");
  const late = active.filter((job) => job.due_on && job.due_on < today()).length;
  const due = active.filter((job) => job.due_on === today()).length;
  const unpaid = active.filter((job) => job.payment_status !== "paid").length;
  const pickedDay = filtered.filter((job) => job.due_on === day);
  const overdue = filtered.filter((job) => job.due_on && job.due_on < today());

  // Batch actions
  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((j) => j.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelectedIds(next);
  };

  const handleBatchAdvanceStage = async () => {
    if (!batchStage || selectedIds.size === 0) return;
    const stage = batchStage as JobStage;
    for (const id of selectedIds) {
      const job = jobs.find((j) => j.id === id);
      if (job) {
        await handleSaveJob({
          ...job,
          job_status: stage,
          delivery_status: stage === "ready" ? "ready" : job.delivery_status,
        });
      }
    }
    toast.success(`Moved ${selectedIds.size} job(s) to ${STAGE_LABELS[stage]}`);
    setSelectedIds(new Set());
    setBatchStage("");
  };

  const handleBatchAssignVendor = async () => {
    if (!batchVendor || selectedIds.size === 0) return;
    for (const id of selectedIds) {
      const job = jobs.find((j) => j.id === id);
      if (job) {
        await handleSaveJob({
          ...job,
          vendor_name: batchVendor,
          vendor_sent_date: today(),
        });
      }
    }
    toast.success(`Assigned ${selectedIds.size} job(s) to ${batchVendor}`);
    setSelectedIds(new Set());
    setBatchVendor("");
  };

  const handleBatchPrint = () => {
    const toPrint = jobs.filter((j) => selectedIds.has(j.id));
    if (toPrint.length === 0) return;
    setPrintJobs(toPrint);
  };

  const tabs: { id: View; label: string; icon: any }[] = [
    { id: "board", label: "Production Board", icon: LayoutGrid },
    { id: "all", label: `All Jobs (${jobs.length})`, icon: ListFilter },
    { id: "calendar", label: "Due Date Calendar", icon: CalendarDays },
    { id: "vendors", label: "Vendor Queues", icon: Building2 },
    { id: "today", label: "Day Planner", icon: Clock3 },
    { id: "templates", label: "10 Templates", icon: ClipboardList },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-gold mb-1">Rajmoti Studio · Production Command</p>
          <h1 className="font-display text-3xl sm:text-4xl text-zinc-950 font-normal">
            Jobs & Print Production
          </h1>
          <p className="text-xs text-zinc-500 mt-1 max-w-xl">
            Track customer print orders, outsourced framing, acrylic fabrication, and lab albums
            from arrival through delivery without paper notebooks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin/gifts"
            className="border border-zinc-300 hover:border-zinc-400 px-3 py-2 text-xs flex gap-1.5 items-center rounded bg-white text-zinc-700"
          >
            <Gift className="size-4" /> Gift Orders
          </Link>
          <button
            onClick={() => setEditor(emptyJob())}
            className="bg-zinc-950 text-white px-4 py-2 text-xs flex gap-1.5 items-center font-semibold rounded hover:bg-gold hover:text-zinc-950 transition-colors shadow-xs"
          >
            <Plus className="size-4" /> New Production Job
          </button>
        </div>
      </header>

      {/* Sync & Conflict Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white border border-zinc-200 rounded-xl text-xs">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium ${
              online && backendReady
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-amber-50 text-amber-800 border border-amber-200"
            }`}
          >
            {online && backendReady ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
            {online && backendReady
              ? "Authoritative Database Connected"
              : online
                ? "Offline / Local Replay Queue Active"
                : "Offline Mode (Replay-safe local buffer)"}
          </span>

          {pending.length > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200 font-medium inline-flex items-center gap-1">
              <CloudOff className="size-3" /> {pending.length} unsynced edit(s)
            </span>
          )}

          {conflicts.length > 0 && (
            <button
              onClick={() => setActiveConflict(conflicts[0])}
              className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-900 border border-rose-300 font-bold inline-flex items-center gap-1 hover:bg-rose-200 animate-pulse"
            >
              <AlertTriangle className="size-3 text-rose-700" /> {conflicts.length} Conflict(s) Detected! Review
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={!online || syncing}
            onClick={() => void triggerSync(userId)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-zinc-200 rounded hover:bg-zinc-50 disabled:opacity-40 text-zinc-700"
          >
            <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Sync Now"}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-200 text-amber-900 text-xs px-4 py-3 rounded-xl flex gap-2 items-start"
        >
          <AlertTriangle className="size-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Metric Summary Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: "Active Jobs", value: active.length, sub: "in production pipeline", icon: ClipboardList, color: "text-zinc-900" },
          { label: "Due Today", value: due, sub: formatDate(today()), icon: Clock3, color: "text-amber-700" },
          { label: "Overdue", value: late, sub: "requires bench attention", icon: AlertTriangle, color: "text-rose-600" },
          { label: "Unpaid / Balance", value: unpaid, sub: "pending customer payment", icon: CircleDollarSign, color: "text-[#B38A54]" },
        ].map(({ label, value, sub, icon: Icon, color }) => (
          <div key={label} className="border border-zinc-200 bg-white p-4 rounded-xl shadow-xs">
            <div className="flex items-center justify-between text-zinc-500 mb-2">
              <span className="text-xs uppercase font-medium tracking-wider">{label}</span>
              <Icon className="size-4 text-zinc-400" />
            </div>
            <p className={`font-display text-3xl font-semibold ${color}`}>{value}</p>
            <p className="text-[11px] text-zinc-400 mt-1">{sub}</p>
          </div>
        ))}
      </div>

      {/* View Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 overflow-x-auto">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setView(id)}
            className={`px-4 py-3 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap border-b-2 transition-colors ${
              view === id
                ? "border-[#B38A54] text-zinc-950 font-bold"
                : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Filter and Search Bar */}
      {view !== "templates" && (
        <div className="flex flex-wrap items-center gap-3 bg-white p-3 border border-zinc-200 rounded-xl text-xs">
          <div className="flex-1 min-w-[200px] border border-zinc-200 px-3 py-2 rounded flex items-center gap-2 bg-zinc-50">
            <Search className="size-4 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by job #, customer, phone, size, or vendor..."
              className="w-full bg-transparent outline-none text-xs text-zinc-800 placeholder:text-zinc-400"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="border border-zinc-200 bg-zinc-50 px-3 py-2 rounded"
          >
            <option value="">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>

          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="border border-zinc-200 bg-zinc-50 px-3 py-2 rounded"
          >
            <option value="">All Vendors / Workshops</option>
            {VENDORS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-zinc-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showDone}
              onChange={(e) => setShowDone(e.target.checked)}
              className="rounded border-zinc-300 text-gold focus:ring-gold"
            />
            Show Delivered
          </label>

          <button
            onClick={toggleSelectAll}
            className="px-3 py-2 border border-zinc-200 rounded text-zinc-700 hover:bg-zinc-50 inline-flex items-center gap-1.5"
          >
            {selectedIds.size === filtered.length && filtered.length > 0 ? (
              <CheckSquare className="size-3.5 text-gold" />
            ) : (
              <Square className="size-3.5" />
            )}
            Select All ({filtered.length})
          </button>
        </div>
      )}

      {/* Batch Action Toolbar */}
      {selectedIds.size > 0 && (
        <div className="p-3 bg-zinc-900 text-white rounded-xl shadow-lg flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gold px-2 py-0.5 rounded bg-zinc-800">
              {selectedIds.size} Selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Batch Move Stage */}
            <div className="flex items-center gap-1">
              <select
                value={batchStage}
                onChange={(e) => setBatchStage(e.target.value)}
                className="bg-zinc-800 border border-zinc-700 text-white px-2.5 py-1.5 rounded text-xs"
              >
                <option value="">Move Stage...</option>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_LABELS[s]}
                  </option>
                ))}
              </select>
              <button
                onClick={handleBatchAdvanceStage}
                disabled={!batchStage}
                className="px-2.5 py-1.5 bg-zinc-700 hover:bg-zinc-600 rounded text-xs disabled:opacity-40"
              >
                Apply
              </button>
            </div>

            {/* Batch Assign Vendor */}
            <div className="flex items-center gap-1">
              <select
                value={batchVendor}
                onChange={(e) => setBatchVendor(e.target.value)}
                className="bg-zinc-800 border border-zinc-700 text-white px-2.5 py-1.5 rounded text-xs"
              >
                <option value="">Assign Vendor...</option>
                {VENDORS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <button
                onClick={handleBatchAssignVendor}
                disabled={!batchVendor}
                className="px-2.5 py-1.5 bg-zinc-700 hover:bg-zinc-600 rounded text-xs disabled:opacity-40"
              >
                Route
              </button>
            </div>

            <button
              onClick={handleBatchPrint}
              className="px-3 py-1.5 bg-[#B38A54] hover:bg-[#967240] text-white rounded text-xs font-semibold inline-flex items-center gap-1"
            >
              <Printer className="size-3.5" /> Print Job Slips
            </button>

            <button
              onClick={() => setSelectedIds(new Set())}
              className="p-1.5 hover:bg-zinc-800 rounded text-zinc-400"
              title="Clear selection"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* VIEW 1: PRODUCTION KANBAN BOARD */}
      {view === "board" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 overflow-x-auto pb-4">
          {STAGES.map((stage) => {
            const group = filtered.filter((j) => j.job_status === stage);
            return (
              <section
                key={stage}
                className="bg-[#F4F1EA] border border-zinc-200/80 p-3 rounded-xl min-h-[400px] flex flex-col"
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <div>
                    <h3 className="text-xs uppercase tracking-wider font-bold text-zinc-800">
                      {STAGE_LABELS[stage]}
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-zinc-600 bg-white px-2 py-0.5 rounded-full border border-zinc-200">
                    {group.length}
                  </span>
                </div>

                <div className="space-y-3 flex-1 overflow-y-auto">
                  {group.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      selected={selectedIds.has(job.id)}
                      onToggleSelect={() => toggleSelectOne(job.id)}
                      pending={pending.some((p) => p.jobId === job.id)}
                      onEdit={() => setEditor(job)}
                      onAdvance={() => advance(job)}
                    />
                  ))}
                  {group.length === 0 && (
                    <div className="py-12 text-center text-xs text-zinc-400 italic">
                      No jobs in this stage.
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* VIEW 2: ALL JOBS TABLE */}
      {view === "all" && (
        <div className="overflow-x-auto bg-white border border-zinc-200 rounded-xl shadow-xs">
          <table className="min-w-[950px] w-full text-left text-xs">
            <thead className="bg-zinc-100/80 text-zinc-600 uppercase tracking-wider font-semibold border-b border-zinc-200">
              <tr>
                <th className="p-3 w-8">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === filtered.length && filtered.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded border-zinc-300 text-gold focus:ring-gold"
                  />
                </th>
                <th className="p-3">Job Reference</th>
                <th className="p-3">Customer & Phone</th>
                <th className="p-3">Product / Template</th>
                <th className="p-3">Size & Qty</th>
                <th className="p-3">Due Date</th>
                <th className="p-3">Vendor / Workshop</th>
                <th className="p-3">Production Stage</th>
                <th className="p-3">Financials</th>
                <th className="p-3">Delivery</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((job) => {
                const isSelected = selectedIds.has(job.id);
                const isLate = job.due_on && job.due_on < today() && job.job_status !== "delivered";
                const bal = (job.total_amount || 0) - job.amount_received;
                return (
                  <tr
                    key={job.id}
                    className={`hover:bg-zinc-50 transition-colors ${isSelected ? "bg-amber-50/50" : ""}`}
                  >
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(job.id)}
                        className="rounded border-zinc-300 text-gold focus:ring-gold"
                      />
                    </td>
                    <td className="p-3 font-mono font-bold text-zinc-900">
                      {job.job_number}
                      <span className={`block text-[10px] uppercase font-semibold mt-0.5 ${PRIORITY_CLASS[job.priority]}`}>
                        {job.priority}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="font-semibold text-zinc-900 block">{job.customer_name}</span>
                      <span className="text-zinc-500 font-mono text-[11px]">{job.phone || "No phone"}</span>
                    </td>
                    <td className="p-3 text-zinc-800">
                      {job.photo_type}
                      <span className="block text-[10px] text-zinc-400 capitalize">{job.template_type}</span>
                    </td>
                    <td className="p-3 text-zinc-700">
                      {job.requested_size} · <span className="font-semibold">{job.quantity} pcs</span>
                    </td>
                    <td className="p-3">
                      <span className={`font-medium ${isLate ? "text-rose-700 font-bold" : "text-zinc-700"}`}>
                        {formatDate(job.due_on)}
                      </span>
                      {isLate && <span className="block text-[10px] text-rose-600 font-semibold">Late</span>}
                    </td>
                    <td className="p-3 text-zinc-700">
                      <span className="truncate block max-w-32">{job.vendor_name}</span>
                      {job.vendor_order_ref && (
                        <span className="font-mono text-[10px] text-zinc-400">#{job.vendor_order_ref}</span>
                      )}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-800 font-medium">
                        {STAGE_LABELS[job.job_status]}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="font-semibold block">{formatPrice(job.total_amount || 0)}</span>
                      <span className={`text-[10px] ${bal > 0 ? "text-amber-700" : "text-emerald-700"}`}>
                        {bal > 0 ? `Due: ${formatPrice(bal)}` : "Fully Paid"}
                      </span>
                    </td>
                    <td className="p-3 text-zinc-700 capitalize">
                      {job.delivery_status.replace(/_/g, " ")}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => setEditor(job)}
                        className="px-2.5 py-1 border border-zinc-200 rounded hover:bg-zinc-100 text-xs font-medium mr-1.5"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="p-12 text-center text-sm text-zinc-400">No production jobs found.</div>
          )}
        </div>
      )}

      {/* VIEW 3: DUE DATE CALENDAR */}
      {view === "calendar" && (
        <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-zinc-950">
                Workload Calendar & Deadlines
              </h3>
              <p className="text-xs text-zinc-500">
                Shows due dates, daily output quotas, and delivery schedules.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
            {Array.from({ length: 14 }, (_, i) => {
              const d = new Date();
              d.setDate(d.getDate() + (i - 2)); // 2 days past, 12 days future
              const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
              const dayJobs = filtered.filter((j) => j.due_on === iso);
              const isToday = iso === today();
              const isPast = iso < today();

              return (
                <div
                  key={iso}
                  className={`p-3 rounded-xl border flex flex-col justify-between min-h-[160px] ${
                    isToday
                      ? "bg-amber-50/70 border-gold shadow-xs"
                      : isPast
                        ? "bg-zinc-50/80 border-zinc-200"
                        : "bg-white border-zinc-200"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-zinc-100 pb-1.5 mb-2">
                    <span className={`text-xs font-bold ${isToday ? "text-[#B38A54]" : "text-zinc-800"}`}>
                      {d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}
                    </span>
                    {dayJobs.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-zinc-900 text-white text-[10px] font-bold">
                        {dayJobs.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 flex-1 overflow-y-auto">
                    {dayJobs.map((j) => (
                      <button
                        key={j.id}
                        onClick={() => setEditor(j)}
                        className="w-full text-left p-1.5 rounded bg-white border border-zinc-200 hover:border-gold hover:shadow-xs text-[11px] block truncate transition-all"
                      >
                        <span className="font-semibold block truncate text-zinc-900">{j.customer_name}</span>
                        <span className="text-[10px] text-zinc-500 block truncate">
                          {j.photo_type} · {STAGE_LABELS[j.job_status]}
                        </span>
                      </button>
                    ))}
                    {dayJobs.length === 0 && (
                      <span className="text-[10px] text-zinc-400 italic block py-4 text-center">
                        Clear day
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 4: VENDOR-SPECIFIC WORK QUEUES */}
      {view === "vendors" && (
        <div className="space-y-6">
          <div className="p-4 bg-white border border-zinc-200 rounded-xl">
            <h3 className="font-display text-lg font-semibold text-zinc-950">
              Outsourcing & Vendor Work Queues
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Track outsourced flush-mount albums, acrylic mounting, teak wood carving, and sublimation jobs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {VENDORS.map((vendor) => {
              const vendorJobs = filtered.filter((j) => j.vendor_name === vendor);
              const totalCost = vendorJobs.reduce((acc, j) => acc + (j.vendor_cost || 0), 0);

              return (
                <div
                  key={vendor}
                  className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-zinc-100 pb-3 mb-3">
                      <div>
                        <h4 className="font-display text-base font-semibold text-zinc-900">{vendor}</h4>
                        <span className="text-[11px] text-zinc-500">
                          {vendorJobs.length} active job(s) · Est. Cost: {formatPrice(totalCost)}
                        </span>
                      </div>
                      <Building2 className="size-5 text-zinc-400" />
                    </div>

                    <div className="space-y-2.5 max-h-72 overflow-y-auto">
                      {vendorJobs.map((j) => (
                        <div
                          key={j.id}
                          className="p-2.5 bg-zinc-50 rounded-xl border border-zinc-200 flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-semibold text-zinc-900">{j.customer_name}</p>
                            <p className="text-[11px] text-zinc-500">
                              {j.photo_type} ({j.requested_size})
                            </p>
                            {j.vendor_order_ref && (
                              <p className="text-[10px] font-mono text-zinc-400">Ref: #{j.vendor_order_ref}</p>
                            )}
                          </div>
                          <div className="text-right">
                            <span className="px-2 py-0.5 rounded bg-white border border-zinc-200 text-[10px] font-medium block mb-1">
                              {STAGE_LABELS[j.job_status]}
                            </span>
                            <button
                              onClick={() => setEditor(j)}
                              className="text-[11px] underline text-[#B38A54] hover:text-zinc-950"
                            >
                              Details
                            </button>
                          </div>
                        </div>
                      ))}
                      {vendorJobs.length === 0 && (
                        <div className="py-8 text-center text-xs text-zinc-400 italic">
                          No jobs queued with this vendor.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 5: DAY PLANNER */}
      {view === "today" && (
        <div className="grid lg:grid-cols-[1fr_280px] gap-6">
          <div className="space-y-6">
            <div className="bg-white border border-zinc-200 p-5 rounded-2xl flex flex-wrap justify-between gap-3 items-end shadow-xs">
              <div>
                <p className="eyebrow text-gold mb-1">Day Planner & Target Pickups</p>
                <h2 className="font-display text-2xl">Jobs Due on {formatDate(day)}</h2>
              </div>
              <input
                type="date"
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="border border-zinc-200 px-3 py-1.5 text-xs rounded bg-zinc-50"
              />
            </div>

            {pickedDay.length === 0 ? (
              <div className="bg-white border border-zinc-200 p-10 rounded-2xl text-center text-xs text-zinc-400">
                No jobs scheduled for delivery on this date.
              </div>
            ) : (
              <div className="grid gap-3">
                {pickedDay.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    selected={selectedIds.has(job.id)}
                    onToggleSelect={() => toggleSelectOne(job.id)}
                    pending={pending.some((p) => p.jobId === job.id)}
                    onEdit={() => setEditor(job)}
                    onAdvance={() => advance(job)}
                  />
                ))}
              </div>
            )}

            {overdue.length > 0 && (
              <div className="space-y-3 pt-4">
                <h3 className="font-display text-xl text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="size-5" /> Overdue Jobs ({overdue.length})
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {overdue.map((job) => (
                    <JobCard
                      key={job.id}
                      job={job}
                      selected={selectedIds.has(job.id)}
                      onToggleSelect={() => toggleSelectOne(job.id)}
                      pending={pending.some((p) => p.jobId === job.id)}
                      onEdit={() => setEditor(job)}
                      onAdvance={() => advance(job)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Quick Date Sidebar */}
          <aside className="bg-white border border-zinc-200 p-5 rounded-2xl self-start space-y-4 shadow-xs">
            <h3 className="font-display text-lg font-semibold text-zinc-950">Next 7 Days</h3>
            <div className="space-y-1">
              {Array.from({ length: 7 }, (_, i) => {
                const d = new Date();
                d.setDate(d.getDate() + i);
                const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                const count = filtered.filter((j) => j.due_on === iso).length;
                return (
                  <button
                    key={iso}
                    onClick={() => setDay(iso)}
                    className={`w-full py-2.5 px-3 rounded-lg flex items-center justify-between text-xs transition-colors ${
                      day === iso ? "bg-[#B38A54]/15 text-[#B38A54] font-bold" : "hover:bg-zinc-50 text-zinc-700"
                    }`}
                  >
                    <span>{i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatDate(iso)}</span>
                    <span className="font-mono">{count} job(s)</span>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* VIEW 6: 10 JOB TEMPLATES */}
      {view === "templates" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl text-zinc-950">10 Standard Studio Templates</h2>
              <p className="text-xs text-zinc-500 mt-1">
                Quick-start any production order with tailored quality checklists, active stage pipelines, and default vendor routings.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
              <ShieldCheck className="size-4" /> Identity Preservation by default
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {JOB_TEMPLATES.map((tpl) => (
              <button
                type="button"
                key={tpl.id}
                onClick={() => setEditor(emptyJob(tpl))}
                className="bg-white border border-zinc-200 hover:border-gold hover:shadow-md text-left p-5 rounded-2xl transition-all flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#B38A54]">
                      {tpl.photoType} · {tpl.defaultSize}
                    </span>
                    <span className="text-[10px] text-zinc-400">~{tpl.estimatedDays} days turnaround</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-zinc-900 group-hover:text-[#B38A54] transition-colors">
                    {tpl.name}
                  </h3>
                  <p className="text-xs text-zinc-600 mt-2 line-clamp-3 leading-relaxed">
                    {tpl.restoration}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between text-xs">
                  <span className="text-zinc-500 font-medium">Vendor: {tpl.defaultVendor}</span>
                  <span className="font-semibold text-zinc-900 inline-flex items-center gap-1 group-hover:text-gold">
                    Start job <ArrowRight className="size-3.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MODAL 1: Conflict Resolution Dialog */}
      {activeConflict && (
        <ConflictDialog
          conflict={activeConflict}
          onClose={() => setActiveConflict(null)}
          onResolve={async (strategy, merged) => {
            await resolveConflict(userId, activeConflict, strategy, merged);
            setActiveConflict(null);
            setConflicts(readConflicts(userId));
            toast.success("Conflict resolved successfully");
            await load(userId);
          }}
        />
      )}

      {/* MODAL 2: Printable Workshop Slips */}
      {printJobs && (
        <PrintJobSlipsModal jobs={printJobs} onClose={() => setPrintJobs(null)} />
      )}

      {/* MODAL 3: Studio Job Editor */}
      {editor && (
        <StudioJobEditor
          key={editor.id}
          job={editor}
          otherJobs={jobs}
          online={online && backendReady}
          onClose={() => setEditor(null)}
          onSave={handleSaveJob}
        />
      )}
    </div>
  );
}

/* ==========================================================================
   JOB CARD COMPONENT
   ========================================================================== */
function JobCard({
  job,
  selected,
  onToggleSelect,
  pending,
  onEdit,
  onAdvance,
}: {
  job: StudioJob;
  selected: boolean;
  onToggleSelect: () => void;
  pending: boolean;
  onEdit: () => void;
  onAdvance: () => void;
}) {
  const late = job.due_on && job.due_on < today() && job.job_status !== "delivered";
  const bal = (job.total_amount || 0) - job.amount_received;

  return (
    <article
      className={`bg-white border rounded-xl p-3.5 shadow-xs transition-all ${
        selected ? "border-gold ring-2 ring-gold/20" : "border-zinc-200 hover:border-zinc-300"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelect}
            className="rounded border-zinc-300 text-gold focus:ring-gold"
          />
          <span className="font-mono text-[10px] font-bold text-zinc-500">
            {job.job_number}
          </span>
        </div>

        <span className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded font-semibold ${PRIORITY_CLASS[job.priority]}`}>
          {job.priority}
        </span>
      </div>

      <button type="button" className="block text-left w-full" onClick={onEdit}>
        <h4 className="font-display text-base font-semibold text-zinc-950 leading-snug line-clamp-1">
          {job.customer_name}
        </h4>
        <p className="text-xs text-zinc-500 mt-0.5">
          {job.photo_type} · {job.requested_size} ({job.quantity} pcs)
        </p>

        {job.memorial_name && (
          <p className="text-xs text-amber-900 mt-1 font-medium line-clamp-1">
            {job.memorial_name}
          </p>
        )}

        <p className="text-[11px] text-zinc-500 mt-2 line-clamp-2 leading-relaxed">
          {job.restoration_instructions || job.background_instructions || job.notes || "No extra notes."}
        </p>
      </button>

      {/* Badges strip */}
      <div className="flex gap-1.5 flex-wrap text-[10px] my-3">
        <span className="bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded font-medium">
          Vendor: {job.vendor_name}
        </span>
        <span className={`px-2 py-0.5 rounded font-medium ${bal > 0 ? "bg-amber-50 text-amber-900 border border-amber-200" : "bg-emerald-50 text-emerald-800"}`}>
          {bal > 0 ? `Bal: ${formatPrice(bal)}` : "Paid"}
        </span>
        {!isReviewed(job) && (
          <span className="bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded font-medium">
            QA Pending
          </span>
        )}
        {pending && (
          <span className="bg-amber-100 px-1.5 py-0.5 rounded text-amber-900 font-semibold inline-flex items-center gap-1">
            <CloudOff className="size-2.5" /> Unsynced
          </span>
        )}
      </div>

      {/* Card Footer */}
      <div className="border-t border-zinc-100 pt-2.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          {phoneDigits(job.phone).length >= 10 && (
            <a
              title="Message customer on WhatsApp"
              href={whatsappLink(
                `Namaste ${job.customer_name}, this is Rajmoti Studio regarding your ${job.photo_type} order (${job.job_number}).`,
                job.phone,
              )}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-700 hover:text-emerald-800 p-1"
            >
              <MessageCircle className="size-3.5" />
            </a>
          )}
          <span className={`text-[11px] font-medium ${late ? "text-rose-700 font-bold" : "text-zinc-500"}`}>
            <Clock3 className="inline size-3 mr-0.5" />
            {formatDate(job.due_on)}
            {late ? " · Late" : ""}
          </span>
        </div>

        {job.job_status !== "delivered" && getNextStage(job) && (
          <button
            onClick={onAdvance}
            className="text-[11px] font-semibold inline-flex items-center gap-0.5 text-[#B38A54] hover:text-[#967240]"
          >
            Advance <ChevronRight className="size-3" />
          </button>
        )}
        {job.job_status === "delivered" && (
          <span className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
            <CheckCircle2 className="size-3.5" /> Delivered
          </span>
        )}
      </div>
    </article>
  );
}

/* ==========================================================================
   EXPLICIT CONFLICT RESOLUTION MODAL
   ========================================================================== */
function ConflictDialog({
  conflict,
  onClose,
  onResolve,
}: {
  conflict: JobConflict;
  onClose: () => void;
  onResolve: (
    strategy: "keep_local" | "keep_remote" | "merge",
    merged?: Partial<StudioJob>,
  ) => Promise<void>;
}) {
  return (
    <div
      className="fixed inset-0 z-[160] bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white max-w-2xl w-full rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden text-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-rose-900 font-bold text-base">
            <AlertTriangle className="size-5 text-rose-600" />
            Conflict Detected: {conflict.jobNumber} ({conflict.customerName})
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-800">
            <X className="size-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-zinc-600">
            This record was modified on another device (v{conflict.remoteJob.version}) after your device
            queued edits (v{conflict.localJob.version}). Choose how you wish to resolve this conflict:
          </p>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1.5">
              <span className="font-bold text-zinc-900 uppercase text-[10px]">Your Local Device Edits</span>
              <p>Stage: {STAGE_LABELS[conflict.localJob.job_status]}</p>
              <p>Amount: {formatPrice(conflict.localJob.total_amount || 0)}</p>
              <p>Received: {formatPrice(conflict.localJob.amount_received)}</p>
              <p>Vendor: {conflict.localJob.vendor_name}</p>
              <p className="truncate">Notes: {conflict.localJob.notes || "—"}</p>
            </div>

            <div className="p-3 bg-amber-50/50 border border-amber-200 rounded-xl space-y-1.5">
              <span className="font-bold text-amber-950 uppercase text-[10px]">Remote Server Version</span>
              <p>Stage: {STAGE_LABELS[conflict.remoteJob.job_status]}</p>
              <p>Amount: {formatPrice(conflict.remoteJob.total_amount || 0)}</p>
              <p>Received: {formatPrice(conflict.remoteJob.amount_received)}</p>
              <p>Vendor: {conflict.remoteJob.vendor_name}</p>
              <p className="truncate">Notes: {conflict.remoteJob.notes || "—"}</p>
            </div>
          </div>
        </div>

        <div className="p-5 bg-zinc-50 border-t border-zinc-200 flex flex-wrap justify-end gap-2 text-xs">
          <button
            onClick={() => onResolve("keep_remote")}
            className="px-4 py-2 border border-zinc-300 rounded font-medium hover:bg-zinc-100"
          >
            Accept Remote Version
          </button>
          <button
            onClick={() =>
              onResolve("merge", {
                notes: `${conflict.remoteJob.notes}\n[Merged Local]: ${conflict.localJob.notes}`,
                restoration_instructions: conflict.localJob.restoration_instructions,
                background_instructions: conflict.localJob.background_instructions,
              })
            }
            className="px-4 py-2 bg-zinc-800 text-white rounded font-medium hover:bg-zinc-900"
          >
            Merge Instructions & Details
          </button>
          <button
            onClick={() => onResolve("keep_local")}
            className="px-4 py-2 bg-rose-600 text-white rounded font-bold hover:bg-rose-700"
          >
            Overwrite with My Local Edits
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   PRINTABLE WORKSHOP SLIPS MODAL
   ========================================================================== */
function PrintJobSlipsModal({ jobs, onClose }: { jobs: StudioJob[]; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[160] bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white max-w-3xl w-full max-h-[90vh] overflow-y-auto rounded-2xl p-6 text-zinc-900 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-4 print:hidden">
          <h3 className="font-display text-lg font-semibold">
            Print Workshop Job Ticket ({jobs.length} slips)
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              className="px-4 py-1.5 bg-zinc-950 text-white rounded text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="size-4" /> Print Now
            </button>
            <button onClick={onClose} className="p-1.5 text-zinc-500 hover:bg-zinc-100 rounded">
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Printable Slips */}
        <div className="space-y-8">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="border-2 border-black p-5 rounded-lg space-y-3 print:border-black print:page-break-after-always"
            >
              <div className="flex items-center justify-between border-b-2 border-black pb-2">
                <div>
                  <h4 className="font-display text-xl font-bold tracking-tight">
                    RAJMOTI STUDIO · JETPUR
                  </h4>
                  <p className="text-[11px] text-zinc-600">Est. 1982 · Archival Photo Lab & Framing</p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-lg font-bold">{job.job_number}</span>
                  <p className="text-xs uppercase font-semibold">Priority: {job.priority}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-zinc-500 block text-[10px]">Customer:</span>
                  <span className="font-bold text-sm">{job.customer_name}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block text-[10px]">Contact:</span>
                  <span className="font-mono">{job.phone || "No phone"}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block text-[10px]">Due Date:</span>
                  <span className="font-bold">{formatDate(job.due_on)} @ {job.due_time}</span>
                </div>
              </div>

              <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded text-xs">
                <span className="font-bold">Item: </span>
                {job.photo_type} — {job.requested_size} (Quantity: {job.quantity})
                <br />
                <span className="font-bold">Vendor/Workshop: </span>
                {job.vendor_name}
              </div>

              {job.memorial_name && (
                <div className="p-2 border border-black rounded text-xs">
                  <span className="font-bold">Memorial: </span>
                  {job.memorial_name} · {job.memorial_date} · {job.memorial_tithi}
                </div>
              )}

              <div className="text-xs space-y-1">
                <p>
                  <span className="font-bold">Instructions: </span>
                  {job.restoration_instructions || job.background_instructions || job.notes || "Standard print order."}
                </p>
              </div>

              <div className="border-t border-black pt-2 flex items-center justify-between text-xs">
                <div>
                  Total: <span className="font-bold">{formatPrice(job.total_amount || 0)}</span> | Received:{" "}
                  <span className="font-bold">{formatPrice(job.amount_received)}</span> | Balance:{" "}
                  <span className="font-bold text-red-700">
                    {formatPrice((job.total_amount || 0) - job.amount_received)}
                  </span>
                </div>
                <div className="font-mono text-[10px]">Sign: __________________</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
