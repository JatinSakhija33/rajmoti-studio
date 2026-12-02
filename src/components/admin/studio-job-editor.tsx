import { liveBackend } from "@/lib/backend-mode";
import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileImage,
  ShieldCheck,
  UploadCloud,
  X,
  MessageCircle,
  Printer,
  ChevronRight,
  Clock,
  DollarSign,
  Truck,
  Building2,
  FileText,
  History,
  Layers,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  duplicateJobs,
  getJobPhotoUrl,
  isReviewed,
  getNextStage,
  getPrevStage,
  NO_IDENTITY_CHANGE,
  PAYMENT_STATES,
  DELIVERY_STATES,
  PROOF_STATES,
  DELIVERY_METHODS,
  SOURCE_CHANNELS,
  VENDORS,
  ASSIGNEES,
  PRINT_SIZES,
  PRIORITIES,
  REVIEW_KEYS,
  REVIEW_LABELS,
  STAGES,
  STAGE_LABELS,
  JOB_TEMPLATES,
  uploadJobPhoto,
  type StudioJob,
  type JobStage,
  type JobPriority,
  type PaymentStatus,
  type DeliveryStatus,
  type DeliveryMethod,
  type ProofStatus,
  type ReviewKey,
} from "@/lib/studio-jobs";
import { formatPrice, whatsappLink } from "@/lib/site";
import { toast } from "sonner";

const FIELD =
  "w-full border border-zinc-200 px-3 py-2 bg-white text-xs rounded focus:outline-none focus:ring-1 focus:ring-[#B38A54] focus:border-[#B38A54]";

function Label({ text, htmlFor, required }: { text: string; htmlFor?: string; required?: boolean }) {
  return (
    <label className="block text-[11px] font-semibold text-zinc-700 mb-1" htmlFor={htmlFor}>
      {text} {required && <span className="text-rose-500">*</span>}
    </label>
  );
}

type KnownCustomer = { id: string; customer_name: string | null; phone: string | null };

export function StudioJobEditor({
  job,
  otherJobs,
  onClose,
  onSave,
  online,
}: {
  job: StudioJob;
  otherJobs: StudioJob[];
  onClose: () => void;
  onSave: (job: StudioJob) => Promise<void>;
  online: boolean;
}) {
  const [draft, setDraft] = useState<StudioJob>(job);
  const [activeTab, setActiveTab] = useState<
    "overview" | "specs" | "vendor" | "files" | "financials" | "quality" | "history"
  >("overview");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<"original" | "edited" | "proof" | null>(null);
  const [error, setError] = useState("");
  const [previews, setPreviews] = useState<{ original?: string; edited?: string; proof?: string }>({});
  const [matchingContacts, setMatchingContacts] = useState<KnownCustomer[]>([]);

  const matchPhone = draft.phone.replace(/\D/g, "").slice(-10);
  const duplicates = duplicateJobs(otherJobs, draft);
  const balance = (draft.total_amount || 0) - draft.amount_received;

  // Load preview URLs for stored images
  useEffect(() => {
    let active = true;
    const preview = async (stage: "original" | "edited" | "proof", path: string) => {
      try {
        const url = await getJobPhotoUrl(path);
        if (active) setPreviews((p) => ({ ...p, [stage]: url }));
      } catch {
        /* Preview unavailable until online */
      }
    };
    if (draft.original_path && online) void preview("original", draft.original_path);
    if (draft.edited_path && online) void preview("edited", draft.edited_path);
    if (draft.proof_path && online) void preview("proof", draft.proof_path);
    return () => {
      active = false;
    };
  }, [draft.original_path, draft.edited_path, draft.proof_path, online]);

  // Phone lookup for existing customer records
  useEffect(() => {
    let active = true;
    if (!online || matchPhone.length < 10) {
      setMatchingContacts([]);
      return;
    }
    const timeout = window.setTimeout(async () => {
      const { data } = await supabase
        .from("customers")
        .select("id,customer_name,phone")
        .eq("normalized_phone", matchPhone)
        .is("deleted_at", null)
        .limit(6);
      if (active) setMatchingContacts((data || []) as KnownCustomer[]);
    }, 400);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [matchPhone, online]);

  function change<K extends keyof StudioJob>(key: K, value: StudioJob[K]) {
    setDraft((p) => ({ ...p, [key]: value }));
  }

  function handleTemplateChange(templateId: string) {
    const t = JOB_TEMPLATES.find((item) => item.id === templateId);
    if (!t) return;
    setDraft((prev) => ({
      ...prev,
      template_type: t.id,
      photo_type: t.photoType,
      active_stages: t.activeStages,
      requested_size: t.defaultSize,
      quantity: t.defaultQuantity,
      restoration_instructions: t.restoration,
      background_instructions: t.background,
      notes: t.notes,
      vendor_name: t.defaultVendor,
      total_amount: prev.total_amount ?? t.suggestedSellingPrice ?? null,
      cost_amount: prev.cost_amount ?? t.suggestedCost ?? null,
    }));
    toast.info(`Applied template: ${t.name}`);
  }

  async function upload(type: "original" | "edited" | "proof", file?: File) {
    if (!file || uploading) return;
    if (!online) {
      return setError("Photo uploads require internet. Other job details can be saved offline.");
    }
    setUploading(type);
    setError("");
    try {
      const path = await uploadJobPhoto(draft.id, type, file);
      if (type === "original") change("original_path", path);
      if (type === "edited") change("edited_path", path);
      if (type === "proof") change("proof_path", path);

      const localBlob = URL.createObjectURL(file);
      setPreviews((p) => ({ ...p, [type]: localBlob }));

      // Add to attachments array
      const attachment = {
        id: crypto.randomUUID(),
        name: file.name,
        type: type === "original" ? ("original" as const) : type === "edited" ? ("edited" as const) : ("proof" as const),
        path,
        uploaded_at: new Date().toISOString(),
      };
      setDraft((p) => ({
        ...p,
        attachments: [attachment, ...(p.attachments || [])],
      }));

      toast.success(`${type.toUpperCase()} file uploaded successfully`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.customer_name.trim()) {
      setActiveTab("overview");
      setError("Customer name is required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave(draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  function handleAdvanceStage() {
    const next = getNextStage(draft);
    if (next) {
      const isReady = next === "ready";
      setDraft((p) => ({
        ...p,
        job_status: next,
        delivery_status: isReady ? "ready" : p.delivery_status,
      }));
      toast.success(`Advanced to stage: ${STAGE_LABELS[next]}`);
    }
  }

  function handleCheckAllQA() {
    const allChecked = REVIEW_KEYS.reduce(
      (acc, k) => {
        acc[k] = true;
        return acc;
      },
      {} as Record<ReviewKey, boolean>,
    );
    setDraft((p) => ({ ...p, review: allChecked }));
    toast.success("All quality check criteria verified");
  }

  function handlePrintJobSlip() {
    window.print();
  }

  return (
    <div
      className="fixed inset-0 z-[150] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FAF8F5] max-w-4xl w-full max-h-[94vh] flex flex-col rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden text-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-5 py-3.5 bg-white border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold px-2.5 py-1 bg-zinc-900 text-white rounded">
              {draft.job_number}
            </span>
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-950 flex items-center gap-2">
                {draft.customer_name || "New Studio Job"}
                <span className="text-xs font-normal text-zinc-500">
                  ({draft.photo_type} · {draft.requested_size})
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintJobSlip}
              className="p-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded"
              title="Print workshop job ticket"
            >
              <Printer className="size-4" />
            </button>
            {draft.phone && (
              <a
                href={whatsappLink(
                  `Namaste ${draft.customer_name}! Updating you on your Rajmoti Studio order (${draft.job_number} - ${draft.photo_type}). Status: ${STAGE_LABELS[draft.job_status]}.`,
                  draft.phone,
                )}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded"
                title="Message customer on WhatsApp"
              >
                <MessageCircle className="size-4" />
              </a>
            )}
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-zinc-100 rounded text-zinc-500"
              aria-label="Close dialog"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Pipeline Stage Bar */}
        <div className="bg-zinc-100 px-4 py-2 border-b border-zinc-200 flex items-center justify-between text-xs overflow-x-auto gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-zinc-600 text-[11px] uppercase tracking-wider mr-1">
              Stage:
            </span>
            {STAGES.map((s, idx) => {
              const isCurrent = draft.job_status === s;
              const isPast = STAGES.indexOf(draft.job_status) > idx;
              const isConfigured = !draft.active_stages || draft.active_stages.includes(s);

              if (!isConfigured) return null;

              return (
                <button
                  type="button"
                  key={s}
                  onClick={() => change("job_status", s)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all whitespace-nowrap flex items-center gap-1 ${
                    isCurrent
                      ? "bg-zinc-950 text-white font-bold shadow-xs"
                      : isPast
                        ? "bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                        : "bg-white text-zinc-600 border border-zinc-200 hover:border-zinc-300"
                  }`}
                >
                  {isPast && <CheckCircle2 className="size-3 text-emerald-700" />}
                  {STAGE_LABELS[s]}
                </button>
              );
            })}
          </div>

          {getNextStage(draft) && (
            <button
              type="button"
              onClick={handleAdvanceStage}
              className="px-3 py-1 bg-[#B38A54] text-white rounded font-medium text-[11px] hover:bg-[#967240] transition-colors inline-flex items-center gap-1 shrink-0"
            >
              Advance to {STAGE_LABELS[getNextStage(draft)!]} <ChevronRight className="size-3" />
            </button>
          )}
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-zinc-200 bg-white px-5 gap-4 overflow-x-auto text-xs font-semibold">
          {[
            { id: "overview", label: "Overview & Customer" },
            { id: "specs", label: "Product & Specifications" },
            { id: "vendor", label: "Outsourcing & Vendor" },
            { id: "files", label: "Files & Proofing" },
            { id: "financials", label: `Financials (${formatPrice(draft.total_amount || 0)})` },
            { id: "quality", label: `QA Checklist (${isReviewed(draft) ? "Verified" : "Pending"})` },
            { id: "history", label: `Audit & Revisions (v${draft.version})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`py-2.5 border-b-2 transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? "border-[#B38A54] text-[#B38A54] font-bold"
                  : "border-transparent text-zinc-500 hover:text-zinc-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" /> {error}
            </div>
          )}

          {/* TAB 1: OVERVIEW & CUSTOMER */}
          {activeTab === "overview" && (
            <div className="space-y-4">
              {/* Template selector banner */}
              <div className="p-3 bg-white border border-amber-900/10 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#B38A54] font-semibold">
                    Job Template
                  </span>
                  <div className="text-xs text-zinc-600">
                    Pre-fills stage checklist, default dimensions, and vendor routing
                  </div>
                </div>
                <select
                  value={draft.template_type}
                  onChange={(e) => handleTemplateChange(e.target.value)}
                  className="border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold rounded text-zinc-900"
                >
                  {JOB_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Customer info */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label text="Customer Full Name" htmlFor="customer_name" required />
                  <input
                    id="customer_name"
                    type="text"
                    required
                    value={draft.customer_name}
                    onChange={(e) => change("customer_name", e.target.value)}
                    className={FIELD}
                    placeholder="e.g. Ramesh Patel"
                  />
                  {duplicates.length > 0 && (
                    <div className="mt-1 text-[11px] text-amber-700 bg-amber-50 p-1.5 rounded">
                      ⚠️ Existing jobs found with similar contact: {duplicates.map((d) => d.customer_name).join(", ")}
                    </div>
                  )}
                </div>

                <div>
                  <Label text="Customer Phone / WhatsApp" htmlFor="phone" required />
                  <input
                    id="phone"
                    type="tel"
                    required
                    value={draft.phone}
                    onChange={(e) => change("phone", e.target.value)}
                    className={FIELD}
                    placeholder="10-digit mobile number"
                  />
                  {matchingContacts.length > 0 && (
                    <div className="mt-1 flex gap-1 flex-wrap text-[10px]">
                      <span className="text-zinc-500">Link customer:</span>
                      {matchingContacts.map((c) => (
                        <button
                          type="button"
                          key={c.id}
                          onClick={() => {
                            change("customer_id", c.id);
                            if (c.customer_name) change("customer_name", c.customer_name);
                          }}
                          className="underline text-blue-700"
                        >
                          {c.customer_name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <Label text="Job Priority" />
                  <select
                    value={draft.priority}
                    onChange={(e) => change("priority", e.target.value as JobPriority)}
                    className={FIELD}
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label text="Source Channel" />
                  <select
                    value={draft.source_channel}
                    onChange={(e) => change("source_channel", e.target.value as any)}
                    className={FIELD}
                  >
                    {SOURCE_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch.replace(/_/g, " ").toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label text="Task Assignee" />
                  <select
                    value={draft.assigned_to}
                    onChange={(e) => change("assigned_to", e.target.value)}
                    className={FIELD}
                  >
                    {ASSIGNEES.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <Label text="Received On" />
                  <input
                    type="date"
                    value={draft.received_on}
                    onChange={(e) => change("received_on", e.target.value)}
                    className={FIELD}
                  />
                </div>
                <div>
                  <Label text="Due Date" />
                  <input
                    type="date"
                    value={draft.due_on || ""}
                    onChange={(e) => change("due_on", e.target.value || null)}
                    className={FIELD}
                  />
                </div>
                <div>
                  <Label text="Target Time" />
                  <input
                    type="time"
                    value={draft.due_time || "18:00"}
                    onChange={(e) => change("due_time", e.target.value)}
                    className={FIELD}
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRODUCT & SPECIFICATIONS */}
          {activeTab === "specs" && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <Label text="Photo / Job Type" required />
                  <input
                    type="text"
                    value={draft.photo_type}
                    onChange={(e) => change("photo_type", e.target.value)}
                    className={FIELD}
                  />
                </div>
                <div>
                  <Label text="Requested Size" />
                  <select
                    value={draft.requested_size}
                    onChange={(e) => change("requested_size", e.target.value)}
                    className={FIELD}
                  >
                    {PRINT_SIZES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label text="Quantity" />
                  <input
                    type="number"
                    min={1}
                    value={draft.quantity}
                    onChange={(e) => change("quantity", Math.max(1, Number(e.target.value)))}
                    className={FIELD}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label text="Restoration / Retouching Instructions" />
                  <textarea
                    rows={3}
                    value={draft.restoration_instructions}
                    onChange={(e) => change("restoration_instructions", e.target.value)}
                    className={FIELD}
                    placeholder="Facial preservation, scratch removal, blemish softening..."
                  />
                </div>
                <div>
                  <Label text="Background / Theme Instructions" />
                  <textarea
                    rows={3}
                    value={draft.background_instructions}
                    onChange={(e) => change("background_instructions", e.target.value)}
                    className={FIELD}
                    placeholder="Plain white, divine halo, warm Saurashtra interior..."
                  />
                </div>
              </div>

              {/* Memorial Specific Inscriptions */}
              {(draft.template_type === "memorial" || draft.photo_type.toLowerCase().includes("memorial")) && (
                <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
                  <div className="font-semibold text-xs text-amber-950 flex items-center gap-1.5">
                    <Sparkles className="size-3.5 text-amber-700" />
                    Gujarati Memorial (Shradhanjali / Besnu) Specifications
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <Label text="Gujarati Full Name" />
                      <input
                        type="text"
                        value={draft.memorial_name}
                        onChange={(e) => change("memorial_name", e.target.value)}
                        className={FIELD}
                        placeholder="e.g. સ્વ. હસમુખભાઈ મોહનભાઈ પટેલ"
                      />
                    </div>
                    <div>
                      <Label text="Date / Tithi of Passing" />
                      <input
                        type="text"
                        value={draft.memorial_date}
                        onChange={(e) => change("memorial_date", e.target.value)}
                        className={FIELD}
                        placeholder="e.g. તા. ૨૪-૧૧-૨૦૨૬, સોમવાર"
                      />
                    </div>
                    <div>
                      <Label text="Gujarati Tithi" />
                      <input
                        type="text"
                        value={draft.memorial_tithi}
                        onChange={(e) => change("memorial_tithi", e.target.value)}
                        className={FIELD}
                        placeholder="e.g. કારતક વદ પાંચમ"
                      />
                    </div>
                  </div>
                  <div>
                    <Label text="Special Verses / Family Names (લિ. સમસ્ત પટેલ પરિવાર)" />
                    <input
                      type="text"
                      value={draft.memorial_details}
                      onChange={(e) => change("memorial_details", e.target.value)}
                      className={FIELD}
                    />
                  </div>
                </div>
              )}

              <div>
                <Label text="Internal Production Notes" />
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => change("notes", e.target.value)}
                  className={FIELD}
                  placeholder="Paper texture, mounting adhesive, edge finish, customer preferences..."
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="specs_approved"
                  checked={draft.specs_approved}
                  onChange={(e) => change("specs_approved", e.target.checked)}
                  className="rounded border-zinc-300 text-gold focus:ring-gold"
                />
                <label htmlFor="specs_approved" className="text-xs text-zinc-700 font-medium">
                  Specifications confirmed with customer before production bench start
                </label>
              </div>
            </div>
          )}

          {/* TAB 3: OUTSOURCING & VENDOR */}
          {activeTab === "vendor" && (
            <div className="space-y-4">
              <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-600">
                Track outsourced lab printing, teak wood carving, acrylic polishing, and lay-flat album fabrication.
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label text="Assigned Vendor / Workshop" />
                  <select
                    value={draft.vendor_name}
                    onChange={(e) => change("vendor_name", e.target.value)}
                    className={FIELD}
                  >
                    {VENDORS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label text="Vendor Order / Reference #" />
                  <input
                    type="text"
                    value={draft.vendor_order_ref}
                    onChange={(e) => change("vendor_order_ref", e.target.value)}
                    className={FIELD}
                    placeholder="e.g. RAJ-ACR-8841"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <Label text="Dispatched to Vendor Date" />
                  <input
                    type="date"
                    value={draft.vendor_sent_date || ""}
                    onChange={(e) => change("vendor_sent_date", e.target.value || null)}
                    className={FIELD}
                  />
                </div>
                <div>
                  <Label text="Expected Return Date" />
                  <input
                    type="date"
                    value={draft.vendor_expected_date || ""}
                    onChange={(e) => change("vendor_expected_date", e.target.value || null)}
                    className={FIELD}
                  />
                </div>
                <div>
                  <Label text="Vendor Cost (₹)" />
                  <input
                    type="number"
                    min={0}
                    value={draft.vendor_cost || ""}
                    onChange={(e) => change("vendor_cost", e.target.value ? Number(e.target.value) : null)}
                    className={FIELD}
                    placeholder="₹0.00"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: FILES & PROOFING */}
          {activeTab === "files" && (
            <div className="space-y-5">
              <div className="grid sm:grid-cols-3 gap-4">
                {/* Original File */}
                <div className="p-3 bg-white border border-zinc-200 rounded-xl flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold block mb-1">
                      1. Original Scan / Raw File
                    </span>
                    <div className="aspect-[4/3] bg-zinc-50 rounded border border-zinc-100 flex items-center justify-center overflow-hidden mb-2">
                      {previews.original ? (
                        <img src={previews.original} alt="Original" className="w-full h-full object-contain" />
                      ) : (
                        <FileImage className="size-8 text-zinc-300" />
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block">
                      <span className="w-full px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-medium rounded text-center block cursor-pointer transition-colors">
                        {uploading === "original" ? "Uploading..." : "Upload Original"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => upload("original", e.target.files?.[0])}
                        disabled={uploading !== null}
                      />
                    </label>
                  </div>
                </div>

                {/* Edited File */}
                <div className="p-3 bg-white border border-zinc-200 rounded-xl flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold block mb-1">
                      2. Master Edited Version
                    </span>
                    <div className="aspect-[4/3] bg-zinc-50 rounded border border-zinc-100 flex items-center justify-center overflow-hidden mb-2">
                      {previews.edited ? (
                        <img src={previews.edited} alt="Edited" className="w-full h-full object-contain" />
                      ) : (
                        <FileImage className="size-8 text-zinc-300" />
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block">
                      <span className="w-full px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-medium rounded text-center block cursor-pointer transition-colors">
                        {uploading === "edited" ? "Uploading..." : "Upload Edited Copy"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => upload("edited", e.target.files?.[0])}
                        disabled={uploading !== null}
                      />
                    </label>
                  </div>
                </div>

                {/* Proof Version */}
                <div className="p-3 bg-white border border-zinc-200 rounded-xl flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold block mb-1">
                      3. Customer Proof Preview
                    </span>
                    <div className="aspect-[4/3] bg-zinc-50 rounded border border-zinc-100 flex items-center justify-center overflow-hidden mb-2">
                      {previews.proof ? (
                        <img src={previews.proof} alt="Proof" className="w-full h-full object-contain" />
                      ) : (
                        <FileImage className="size-8 text-zinc-300" />
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block">
                      <span className="w-full px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-medium rounded text-center block cursor-pointer transition-colors">
                        {uploading === "proof" ? "Uploading..." : "Upload Proof"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => upload("proof", e.target.files?.[0])}
                        disabled={uploading !== null}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Customer proof state */}
              <div className="p-4 bg-white border border-zinc-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
                    Customer Proof Approval State
                  </h4>
                  {draft.phone && (
                    <a
                      href={whatsappLink(
                        `Namaste ${draft.customer_name}! Your preview proof for order ${draft.job_number} is ready for review. Please inspect details, spelling, and colors before printing.`,
                        draft.phone,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1 bg-emerald-600 text-white rounded text-xs font-medium hover:bg-emerald-700 inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="size-3.5" /> Send Proof on WhatsApp
                    </a>
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <Label text="Proof Status" />
                    <select
                      value={draft.proof_status}
                      onChange={(e) => change("proof_status", e.target.value as ProofStatus)}
                      className={FIELD}
                    >
                      {PROOF_STATES.map((ps) => (
                        <option key={ps} value={ps}>
                          {ps.replace(/_/g, " ").toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label text="Approval Timestamp" />
                    <input
                      type="text"
                      value={draft.proof_approved_at || ""}
                      onChange={(e) => change("proof_approved_at", e.target.value || null)}
                      className={FIELD}
                      placeholder="e.g. 2026-12-01 14:30 WhatsApp release"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: FINANCIALS */}
          {activeTab === "financials" && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <Label text="Selling Price (Total ₹)" required />
                  <input
                    type="number"
                    min={0}
                    value={draft.total_amount ?? ""}
                    onChange={(e) => change("total_amount", e.target.value ? Number(e.target.value) : null)}
                    className={FIELD}
                    placeholder="₹0.00"
                  />
                </div>
                <div>
                  <Label text="Internal Production Cost (₹)" />
                  <input
                    type="number"
                    min={0}
                    value={draft.cost_amount ?? ""}
                    onChange={(e) => change("cost_amount", e.target.value ? Number(e.target.value) : null)}
                    className={FIELD}
                    placeholder="₹0.00"
                  />
                </div>
                <div>
                  <Label text="Amount Received (₹)" />
                  <input
                    type="number"
                    min={0}
                    value={draft.amount_received}
                    onChange={(e) => {
                      const rec = Number(e.target.value);
                      const tot = draft.total_amount || 0;
                      change("amount_received", rec);
                      if (rec >= tot && tot > 0) change("payment_status", "paid");
                      else if (rec > 0) change("payment_status", "advance");
                      else change("payment_status", "unpaid");
                    }}
                    className={FIELD}
                  />
                </div>
              </div>

              {/* Balance Summary Card */}
              <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-zinc-500 block uppercase font-medium">
                    Remaining Customer Balance
                  </span>
                  <span className={`text-xl font-bold font-display ${balance > 0 ? "text-amber-800" : "text-emerald-700"}`}>
                    {formatPrice(Math.max(0, balance))}
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const tot = draft.total_amount || 0;
                      change("amount_received", tot);
                      change("payment_status", "paid");
                    }}
                    className="px-3 py-1.5 bg-emerald-600 text-white rounded text-xs font-medium hover:bg-emerald-700"
                  >
                    Mark Fully Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const half = Math.round((draft.total_amount || 0) / 2);
                      change("amount_received", half);
                      change("payment_status", "advance");
                    }}
                    className="px-3 py-1.5 border border-zinc-300 text-zinc-700 rounded text-xs font-medium hover:bg-zinc-100"
                  >
                    Receive 50% Advance
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label text="Delivery / Dispatch Status" />
                  <select
                    value={draft.delivery_status}
                    onChange={(e) => change("delivery_status", e.target.value as DeliveryStatus)}
                    className={FIELD}
                  >
                    {DELIVERY_STATES.map((ds) => (
                      <option key={ds} value={ds}>
                        {ds.replace(/_/g, " ").toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label text="Delivery Method" />
                  <select
                    value={draft.delivery_method}
                    onChange={(e) => change("delivery_method", e.target.value as DeliveryMethod)}
                    className={FIELD}
                  >
                    {DELIVERY_METHODS.map((dm) => (
                      <option key={dm} value={dm}>
                        {dm.replace(/_/g, " ").toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: QUALITY CHECKLIST */}
          {activeTab === "quality" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-amber-500/10 border border-amber-900/15 rounded-xl">
                <div>
                  <h4 className="font-semibold text-xs text-amber-950 flex items-center gap-1.5">
                    <ShieldCheck className="size-4 text-emerald-600" />
                    Rajmoti 7-Point Quality-Control Checklist
                  </h4>
                  <p className="text-[11px] text-zinc-600 mt-0.5">
                    Every print and edit must satisfy studio standards before release to client.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCheckAllQA}
                  className="px-3 py-1.5 bg-zinc-900 text-white rounded text-xs font-medium hover:bg-gold hover:text-zinc-950 transition-colors"
                >
                  Verify All 7 Points
                </button>
              </div>

              <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl bg-white overflow-hidden">
                {REVIEW_KEYS.map((key) => {
                  const checked = !!draft.review?.[key];
                  return (
                    <label
                      key={key}
                      className="p-3.5 flex items-start gap-3 hover:bg-zinc-50 cursor-pointer transition-colors text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const nextReview = { ...draft.review, [key]: e.target.checked };
                          change("review", nextReview);
                        }}
                        className="mt-0.5 rounded border-zinc-300 text-gold focus:ring-gold"
                      />
                      <div className="flex-1">
                        <span className="font-semibold text-zinc-900 block capitalize">
                          {key.replace(/_/g, " ")}
                        </span>
                        <span className="text-zinc-500 text-[11px] leading-relaxed">
                          {REVIEW_LABELS[key]}
                        </span>
                      </div>
                      {checked && <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 7: AUDIT HISTORY & VERSIONS */}
          {activeTab === "history" && (
            <div className="space-y-4">
              <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700">
                  Current Version: <span className="font-mono font-bold">v{draft.version}</span>
                </span>
                <span className="text-zinc-500">
                  Last Updated: {draft.updated_at ? new Date(draft.updated_at).toLocaleString() : "Just now"}
                </span>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-zinc-700 uppercase tracking-wider">
                  Audit History Log
                </h4>
                <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl bg-white max-h-60 overflow-y-auto">
                  {(draft.audit_history || []).map((entry, idx) => (
                    <div key={idx} className="p-3 text-xs flex items-start justify-between gap-4">
                      <div>
                        <p className="font-medium text-zinc-900">{entry.action}</p>
                        {entry.details && <p className="text-zinc-500 text-[11px] mt-0.5">{entry.details}</p>}
                      </div>
                      <div className="text-right text-[10px] text-zinc-400 shrink-0">
                        <span className="block font-medium text-zinc-600">{entry.user}</span>
                        <span>{new Date(entry.timestamp).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                  {(!draft.audit_history || draft.audit_history.length === 0) && (
                    <div className="p-4 text-center text-xs text-zinc-400">No revisions logged yet.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Action Footer */}
          <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-zinc-500">
              {online ? (
                <span className="text-emerald-700 font-medium">● Connected to Studio Database</span>
              ) : (
                <span className="text-amber-700 font-medium">● Offline mode: Queued locally</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-zinc-300 rounded text-xs font-medium hover:bg-zinc-100 text-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 bg-zinc-950 text-white rounded text-xs font-semibold hover:bg-gold hover:text-zinc-950 transition-colors disabled:opacity-50 inline-flex items-center gap-2"
              >
                {busy ? "Saving..." : "Save Production Job"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
