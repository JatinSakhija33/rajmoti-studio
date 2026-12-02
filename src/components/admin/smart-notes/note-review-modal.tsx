import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Hash,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Briefcase,
  HelpCircle,
  X,
  Clock,
  Calendar,
  Layers,
  Banknote,
  Send,
} from "lucide-react";
import {
  JOB_TEMPLATES,
  PRINT_SIZES,
} from "@/lib/studio-jobs";
import type {
  SmartNoteRecord,
  ParsedSmartNote,
  LinkageActionProposal,
  PaymentMethodType,
} from "@/lib/smart-notes";
import { applySmartNoteApproval, setSmartNoteStatus } from "@/lib/smart-notes";

interface NoteReviewModalProps {
  note: SmartNoteRecord | null;
  onClose: () => void;
  onSuccess: (result: { customerId?: string; jobId?: string }) => void;
}

export function NoteReviewModal({ note, onClose, onSuccess }: NoteReviewModalProps) {
  if (!note) return null;

  const initialData = note.reviewed_data || note.parsed_data;

  // Form State
  const [custName, setCustName] = useState(initialData.customer_name.value || "");
  const [phone, setPhone] = useState(initialData.phone.value || "");
  const [templateType, setTemplateType] = useState(initialData.template_type.value || "photo_frame");
  const [photoType, setPhotoType] = useState(initialData.photo_type.value || "Photo Frame");
  const [size, setSize] = useState(initialData.requested_size.value || "12×18");
  const [quantity, setQuantity] = useState(initialData.quantity.value || 1);
  const [frameMaterial, setFrameMaterial] = useState(initialData.frame_material.value || "Handcrafted Teak Frame");
  const [glassType, setGlassType] = useState(initialData.glass_type.value || "Clear Float Glass");
  const [paperFinish, setPaperFinish] = useState(initialData.paper_finish.value || "Silk Velvet Lustre");
  const [totalAmount, setTotalAmount] = useState<string>(
    initialData.total_amount.value !== null ? String(initialData.total_amount.value) : ""
  );
  const [amountReceived, setAmountReceived] = useState<string>(
    initialData.amount_received.value !== null ? String(initialData.amount_received.value) : ""
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>(
    initialData.payment_method.value || "unspecified"
  );
  const [paymentVerified, setPaymentVerified] = useState(initialData.payment_verified || false);
  const [dueDate, setDueDate] = useState(initialData.due_on.value || "");
  const [dueTime, setDueTime] = useState(initialData.due_time.value || "18:00");
  const [deliveryMethod, setDeliveryMethod] = useState(initialData.delivery_method.value || "studio_pickup");
  const [specialInstructions, setSpecialInstructions] = useState(initialData.special_instructions.value || "");
  const [memorialName, setMemorialName] = useState(initialData.memorial_details?.name || "");
  const [memorialTithi, setMemorialTithi] = useState(initialData.memorial_details?.tithi || "");

  // Linkage proposal state
  const [linkageProposal, setLinkageProposal] = useState<LinkageActionProposal>(
    note.entity_match.linkage_proposal
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    note.entity_match.matched_customer?.id || null
  );
  const [selectedJobId, setSelectedJobId] = useState<string | null>(
    note.entity_match.matched_job?.id || null
  );
  const [reviewerName, setReviewerName] = useState("Studio Owner");
  const [reviewNotes, setReviewNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  // Calculate balance live
  const numTotal = parseFloat(totalAmount) || 0;
  const numReceived = parseFloat(amountReceived) || 0;
  const balance = Math.max(0, numTotal - numReceived);

  function copyHash() {
    if (!note) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(note.provenance.content_hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  }

  async function handleApprove() {
    if (!note) return;
    setSubmitting(true);
    try {
      const reviewed: ParsedSmartNote = {
        ...initialData,
        customer_name: { ...initialData.customer_name, value: custName.trim() || null },
        phone: { ...initialData.phone, value: phone.trim() || null },
        template_type: { ...initialData.template_type, value: templateType },
        photo_type: { ...initialData.photo_type, value: photoType },
        requested_size: { ...initialData.requested_size, value: size },
        quantity: { ...initialData.quantity, value: quantity },
        frame_material: { ...initialData.frame_material, value: frameMaterial },
        glass_type: { ...initialData.glass_type, value: glassType },
        paper_finish: { ...initialData.paper_finish, value: paperFinish },
        total_amount: { ...initialData.total_amount, value: numTotal || null },
        amount_received: { ...initialData.amount_received, value: numReceived || null },
        remaining_balance: { ...initialData.remaining_balance, value: balance },
        payment_method: { ...initialData.payment_method, value: paymentMethod },
        payment_verified: paymentVerified,
        due_on: { ...initialData.due_on, value: dueDate || null },
        due_time: { ...initialData.due_time, value: dueTime || null },
        delivery_method: { ...initialData.delivery_method, value: deliveryMethod as any },
        special_instructions: { ...initialData.special_instructions, value: specialInstructions },
        memorial_details:
          templateType === "memorial_portrait"
            ? {
                name: memorialName,
                date: "",
                tithi: memorialTithi,
                details: initialData.memorial_details?.details || "",
              }
            : null,
      };

      const result = await applySmartNoteApproval(
        note.id,
        reviewed,
        linkageProposal,
        selectedCustomerId,
        selectedJobId,
        reviewerName,
        reviewNotes,
      );

      if (result.success) {
        onSuccess(result);
        onClose();
      } else {
        alert(result.error || "Failed to execute linkage");
      }
    } catch (err) {
      console.error("Linkage error:", err);
      alert("An unexpected error occurred during record creation.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleReject() {
    if (!note) return;
    if (confirm("Are you sure you want to reject this smart note? It will be marked as rejected.")) {
      setSmartNoteStatus(note.id, "rejected", reviewerName, reviewNotes || "Rejected during review");
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-onyx/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-cream border border-onyx/20 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col my-auto rounded-none overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-onyx text-cream flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="p-1.5 bg-gold text-onyx rounded">
              <Briefcase className="size-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-serif text-base font-semibold">Human Review & Record Linkage</h3>
                <span className="px-2 py-0.5 text-[10px] uppercase tracking-wider font-semibold bg-white/20 text-cream rounded">
                  {note.provenance.source_type.replace("_", " ")}
                </span>
                <span className={`px-2 py-0.5 text-[10px] uppercase font-semibold rounded ${
                  note.status === "linked" ? "bg-emerald-600 text-white" : "bg-amber-500 text-onyx"
                }`}>
                  {note.status.replace("_", " ")}
                </span>
              </div>
              <p className="text-[11px] text-cream/70 font-mono mt-0.5">
                Ref: {note.provenance.source_reference || note.id} · Created: {new Date(note.created_at).toLocaleString("en-IN")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-cream/70 hover:text-white p-1 hover:bg-white/10 rounded transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Modal Body: 2 Columns */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ========================================================= */}
          {/* LEFT COLUMN: ORIGINAL SOURCE & PROVENANCE INSPECTION (5 cols) */}
          {/* ========================================================= */}
          <div className="lg:col-span-5 space-y-4">
            {/* Preserved Raw Text Box */}
            <div className="bg-white border border-stone-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-stone-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Hash className="size-3.5 text-gold-dark" />
                  Preserved Original Note
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  Exact Raw Fidelity
                </span>
              </div>

              {/* Exact preserved text container */}
              <div className="bg-stone-50 border border-stone-200 p-3.5 rounded text-xs text-stone-900 font-sans whitespace-pre-wrap leading-relaxed select-all">
                {note.provenance.raw_content}
              </div>

              {/* Cryptographic Provenance Hash */}
              <div className="mt-3 pt-3 border-t border-stone-100 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                <div className="flex items-center gap-1 overflow-hidden font-mono truncate">
                  <span className="text-stone-500">SHA-256:</span>
                  <span className="truncate text-stone-700">{note.provenance.content_hash}</span>
                </div>
                <button
                  type="button"
                  onClick={copyHash}
                  className="shrink-0 flex items-center gap-1 px-1.5 py-0.5 border border-stone-200 hover:bg-stone-100 rounded text-stone-700 text-[10px]"
                >
                  <Copy className="size-3" />
                  {copiedHash ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            {/* Inferences and Ambiguities Alert Box */}
            <div className="bg-amber-50/70 border border-amber-200/80 p-4 rounded text-xs space-y-3">
              <div className="flex items-center gap-1.5 text-amber-900 font-semibold">
                <AlertTriangle className="size-4 text-amber-600" />
                <span>AI Inference & Ambiguity Inspector</span>
              </div>

              {note.parsed_data.missing_critical_fields.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-red-700">Missing Critical Data:</span>
                  <ul className="list-disc list-inside mt-0.5 space-y-0.5 text-red-800 text-[11px]">
                    {note.parsed_data.missing_critical_fields.map((m, idx) => (
                      <li key={idx}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {note.parsed_data.ambiguities.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Detected Ambiguities:</span>
                  <ul className="list-disc list-inside mt-0.5 space-y-0.5 text-amber-900 text-[11px]">
                    {note.parsed_data.ambiguities.map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}

              {note.parsed_data.inferences.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-700">Inferred Information:</span>
                  <ul className="list-disc list-inside mt-0.5 space-y-0.5 text-stone-700 text-[11px]">
                    {note.parsed_data.inferences.map((inf, idx) => (
                      <li key={idx}>{inf}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Audit Trail of this Note */}
            <div className="bg-white border border-stone-200 p-4 shadow-sm text-xs">
              <span className="text-[11px] font-semibold text-stone-700 uppercase tracking-wider block mb-2">
                Audit Trail & History
              </span>
              <div className="space-y-2">
                {note.audit_trail.map((entry, idx) => (
                  <div key={idx} className="border-l-2 border-gold pl-2.5 py-0.5 text-[11px]">
                    <div className="flex items-center justify-between text-muted-foreground text-[10px]">
                      <span>{entry.actor} · {entry.action}</span>
                      <span>{new Date(entry.timestamp).toLocaleTimeString("en-IN")}</span>
                    </div>
                    <p className="text-stone-800 mt-0.5">{entry.details}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* RIGHT COLUMN: LINKAGE & STRUCTURED RECORD FORM (7 cols) */}
          {/* ========================================================= */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. Entity Linkage Proposal Card */}
            <div className="bg-white border border-onyx/15 p-4 shadow-sm">
              <span className="text-[11px] font-bold text-onyx uppercase tracking-wider block mb-2">
                Proposed Action & Entity Linkage
              </span>
              <p className="text-xs text-muted-foreground mb-3">
                {note.entity_match.proposal_explanation}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <label className={`p-2.5 border rounded cursor-pointer flex items-start gap-2 ${
                  linkageProposal === "create_new_job_and_customer"
                    ? "border-onyx bg-onyx/5 text-onyx font-medium"
                    : "border-stone-200 hover:bg-stone-50 text-stone-700"
                }`}>
                  <input
                    type="radio"
                    name="proposal"
                    value="create_new_job_and_customer"
                    checked={linkageProposal === "create_new_job_and_customer"}
                    onChange={() => setLinkageProposal("create_new_job_and_customer")}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="flex items-center gap-1 font-semibold">
                      <UserPlus className="size-3.5 text-blue-600" />
                      New Customer & Job
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Creates fresh customer profile and job number</p>
                  </div>
                </label>

                <label className={`p-2.5 border rounded cursor-pointer flex items-start gap-2 ${
                  linkageProposal === "create_new_job_for_existing_customer"
                    ? "border-onyx bg-onyx/5 text-onyx font-medium"
                    : "border-stone-200 hover:bg-stone-50 text-stone-700"
                }`}>
                  <input
                    type="radio"
                    name="proposal"
                    value="create_new_job_for_existing_customer"
                    checked={linkageProposal === "create_new_job_for_existing_customer"}
                    onChange={() => setLinkageProposal("create_new_job_for_existing_customer")}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="flex items-center gap-1 font-semibold">
                      <UserCheck className="size-3.5 text-emerald-600" />
                      Existing Customer
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {note.entity_match.matched_customer
                        ? `Attach to ${note.entity_match.matched_customer.customer_name}`
                        : "Link to matching CRM customer"}
                    </p>
                  </div>
                </label>

                <label className={`p-2.5 border rounded cursor-pointer flex items-start gap-2 ${
                  linkageProposal === "update_existing_job"
                    ? "border-onyx bg-onyx/5 text-onyx font-medium"
                    : "border-stone-200 hover:bg-stone-50 text-stone-700"
                }`}>
                  <input
                    type="radio"
                    name="proposal"
                    value="update_existing_job"
                    checked={linkageProposal === "update_existing_job"}
                    onChange={() => setLinkageProposal("update_existing_job")}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="flex items-center gap-1 font-semibold">
                      <Briefcase className="size-3.5 text-amber-600" />
                      Update Active Job
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {note.entity_match.matched_job
                        ? `Append to ${note.entity_match.matched_job.job_number}`
                        : "Append notes/specs to existing job"}
                    </p>
                  </div>
                </label>

                <label className={`p-2.5 border rounded cursor-pointer flex items-start gap-2 ${
                  linkageProposal === "record_payment_only"
                    ? "border-onyx bg-onyx/5 text-onyx font-medium"
                    : "border-stone-200 hover:bg-stone-50 text-stone-700"
                }`}>
                  <input
                    type="radio"
                    name="proposal"
                    value="record_payment_only"
                    checked={linkageProposal === "record_payment_only"}
                    onChange={() => setLinkageProposal("record_payment_only")}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="flex items-center gap-1 font-semibold">
                      <Banknote className="size-3.5 text-green-700" />
                      Record Payment Only
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">Applies balance payment without new job</p>
                  </div>
                </label>
              </div>
            </div>

            {/* 2. Structured Fields Form */}
            <div className="bg-white border border-stone-200 p-4 shadow-sm space-y-4">
              <span className="text-[11px] font-bold text-stone-700 uppercase tracking-wider block">
                Structured Job & Customer Specifications
              </span>

              {/* Customer Name & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Phone (10 Digits)
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
              </div>

              {/* Template & Size */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Job Template
                  </label>
                  <select
                    value={templateType}
                    onChange={(e) => {
                      const t = JOB_TEMPLATES.find((tpl) => tpl.id === e.target.value);
                      setTemplateType(e.target.value);
                      if (t) setPhotoType(t.photoType);
                    }}
                    className="w-full text-xs px-2.5 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
                  >
                    {JOB_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Print Size
                  </label>
                  <select
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full text-xs px-2.5 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
                  >
                    {PRINT_SIZES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
              </div>

              {/* Material & Finish */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Frame Material / Style
                  </label>
                  <input
                    type="text"
                    value={frameMaterial}
                    onChange={(e) => setFrameMaterial(e.target.value)}
                    placeholder="e.g. Raw Teak Wood"
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Glass / Acrylic
                  </label>
                  <input
                    type="text"
                    value={glassType}
                    onChange={(e) => setGlassType(e.target.value)}
                    placeholder="e.g. Anti-Reflective Matting"
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Delivery Method
                  </label>
                  <select
                    value={deliveryMethod}
                    onChange={(e) => setDeliveryMethod(e.target.value as any)}
                    className="w-full text-xs px-2.5 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
                  >
                    <option value="studio_pickup">Studio Pickup (Jetpur)</option>
                    <option value="home_delivery">Home Delivery</option>
                    <option value="courier">Courier Dispatch</option>
                  </select>
                </div>
              </div>

              {/* Dates & Turnaround */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1 flex items-center gap-1">
                    <Calendar className="size-3 text-gold-dark" /> Target Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1 flex items-center gap-1">
                    <Clock className="size-3 text-gold-dark" /> Due Time
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
              </div>

              {/* Memorial Specific Fields */}
              {templateType === "memorial_portrait" && (
                <div className="p-3 bg-amber-50/60 border border-amber-200 rounded space-y-2">
                  <span className="text-[11px] font-semibold text-amber-900 block">
                    Memorial / Shradhanjali Specifics
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-amber-800 mb-0.5">Memorial Name (સ્વર્ગસ્થ નું નામ)</label>
                      <input
                        type="text"
                        value={memorialName}
                        onChange={(e) => setMemorialName(e.target.value)}
                        placeholder="સ્વ. સાવિત્રીબેન..."
                        className="w-full text-xs px-2 py-1 border border-amber-300 rounded bg-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-amber-800 mb-0.5">Tithi (તિથિ / તારીખ)</label>
                      <input
                        type="text"
                        value={memorialTithi}
                        onChange={(e) => setMemorialTithi(e.target.value)}
                        placeholder="આસો વદ દશમ"
                        className="w-full text-xs px-2 py-1 border border-amber-300 rounded bg-white outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Special Directives */}
              <div>
                <label className="block text-[11px] font-medium text-stone-600 mb-1">
                  Job Instructions & Directives
                </label>
                <textarea
                  rows={2}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  className="w-full text-xs p-2 border border-stone-300 rounded focus:border-gold outline-none"
                />
              </div>

              {/* ========================================================= */}
              {/* FINANCIALS & PAYMENT VERIFICATION SAFEGUARD               */}
              {/* ========================================================= */}
              <div className="pt-3 border-t border-stone-200 space-y-3">
                <span className="text-[11px] font-bold text-stone-800 uppercase tracking-wider block">
                  Financial Intake & Verified Ledger Check
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Total Selling (₹)
                    </label>
                    <input
                      type="number"
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      placeholder="0"
                      className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none font-mono font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Advance / Received (₹)
                    </label>
                    <input
                      type="number"
                      value={amountReceived}
                      onChange={(e) => setAmountReceived(e.target.value)}
                      placeholder="0"
                      className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none font-mono font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Remaining Balance (₹)
                    </label>
                    <div className="w-full text-xs px-3 py-1.5 bg-stone-100 border border-stone-200 rounded font-mono font-semibold text-stone-900">
                      ₹{balance}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Payment Method
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as any)}
                      className="w-full text-xs px-2.5 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
                    >
                      <option value="unspecified">Unspecified</option>
                      <option value="cash">Cash (રોકડા)</option>
                      <option value="upi">UPI / GPay / QR</option>
                      <option value="card">Card / POS</option>
                      <option value="bank_transfer">Bank Transfer / Cheque</option>
                    </select>
                  </div>
                </div>

                {/* MANDATORY PAYMENT VERIFICATION CHECKBOX */}
                <div className={`p-3 border rounded transition-colors ${
                  paymentVerified
                    ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                    : "bg-amber-50/70 border-amber-300 text-amber-950"
                }`}>
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      id="verify_payment_cb"
                      checked={paymentVerified}
                      onChange={(e) => setPaymentVerified(e.target.checked)}
                      className="size-4 mt-0.5 accent-emerald-600 rounded cursor-pointer"
                    />
                    <div className="flex-1 text-xs">
                      <label htmlFor="verify_payment_cb" className="font-semibold cursor-pointer select-none">
                        I confirm that ₹{numReceived || 0} was physically received in Cash or verified in UPI account.
                      </label>
                      <p className="text-[11px] mt-0.5 text-stone-700">
                        <strong>Safety Rule:</strong> Never turn an inferred amount into a verified payment. Leaving this unchecked records the stated figures as an unverified quote without posting verified payment into ledger or marking job paid.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Reviewer Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Reviewer Identity
                  </label>
                  <input
                    type="text"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-stone-600 mb-1">
                    Audit Review Notes
                  </label>
                  <input
                    type="text"
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="e.g. Verified Gujarati spelling with client"
                    className="w-full text-xs px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-stone-100 border-t border-onyx/10 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReject}
              className="text-xs text-destructive hover:underline px-2 py-1 font-medium"
            >
              Reject Note
            </button>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2 border border-stone-300 text-stone-700 text-xs font-medium hover:bg-stone-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleApprove}
              className="flex-1 sm:flex-none px-5 py-2 bg-onyx text-cream text-xs font-medium tracking-wide hover:bg-gold-dark hover:text-white transition-colors flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="size-4" />
              {submitting ? "Writing Records..." : "Approve & Execute Linkage"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
