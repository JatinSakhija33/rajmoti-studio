import { useState } from "react";
import {
  Sparkles,
  FileText,
  Scan,
  MessageSquare,
  ClipboardPaste,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import type { NoteSourceType, SmartNoteRecord } from "@/lib/smart-notes";
import { createSmartNote } from "@/lib/smart-notes";

interface NoteIntakeCardProps {
  onNoteCreated: (record: SmartNoteRecord) => void;
  onOpenReview: (record: SmartNoteRecord) => void;
}

const PRESET_SAMPLES = [
  {
    label: "Gujarati Memorial Slip",
    sourceType: "counter_slip" as NoteSourceType,
    ref: "Counter Slip #104",
    text: `સ્વ. મણીલાલ પ્રેમજીભાઈ સોલંકી
મો: 98251 22334
૧૬x૨૪ સાગ ફ્રેમ - ગોલ્ડ બોર્ડર
તિથિ: કાર્તિક સુદ અગિયારસ
કુલ રકમ: 2400, એડવાન્સ: 1000 રોકડા (બાકી 1400)
કાલે સાંજે ૬ વાગ્યે ડિલિવરી (દુકાને થી લેશે)
ઓમ શાંતિ: ચેહરો નેચરલ રાખવો, સફેદ ખમીસ પહેરાવવું`,
  },
  {
    label: "Restoration & Teak Frame",
    sourceType: "shorthand" as NoteSourceType,
    ref: "Workshop Desk Note",
    text: `જૂનો ફોટો રીપેર + કલરિંગ
ગ્રાહક: વિજયભાઈ રૂપારેલ
ફોન: 98790 44556
સાઇઝ: ૧૨x૧૮ સાગ ફ્રેમ (૧ નંગ)
એડવાન્સ ૫૦૦ આપ્યા રોકડા, કુલ ૧૫૦૦ (બાકી ૧૦૦૦)
પરમદિવસે સાંજે ૫ વાગ્યે
ઓરીજનલ પ્રિન્ટ સાચવવી, આંખ પાસે નો ડાઘ કાઢવો`,
  },
  {
    label: "Urgent Passport Walk-In",
    sourceType: "counter_slip" as NoteSourceType,
    ref: "Walk-in Slip #88",
    text: `Urgent Canada visa passport photos
Customer: Bhavna Ben Parmar
Mo: 97234 88990
8 copies 35x45 mm passport size
Total 200 UPI paid GPay
Need in 30 minutes today`,
  },
  {
    label: "Balance Payment Update",
    sourceType: "whatsapp_message" as NoteSourceType,
    ref: "WhatsApp +919426712345",
    text: `Rameshbhai Dave 9426712345
Paid remaining balance 1300 cash for memorial frame (RJ-2026-0103)
Picking up today evening from studio`,
  },
  {
    label: "WhatsApp Acrylic Wall Art",
    sourceType: "whatsapp_message" as NoteSourceType,
    ref: "WhatsApp Enquiry",
    text: `Mehul Vora (Rajkot)
Phone 9723456789
Need 18x24 acrylic floating print with metal standoffs
Total 6500, advance paid 3000 UPI
Deliver via courier to Gondal address`,
  },
];

export function NoteIntakeCard({ onNoteCreated, onOpenReview }: NoteIntakeCardProps) {
  const [content, setContent] = useState("");
  const [sourceType, setSourceType] = useState<NoteSourceType>("shorthand");
  const [sourceRef, setSourceRef] = useState("");
  const [processing, setProcessing] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<{
    record: SmartNoteRecord;
    hash: string;
  } | null>(null);

  async function handleParse() {
    if (!content.trim()) return;
    setProcessing(true);
    setDuplicateWarning(null);

    try {
      const { record, isDuplicate } = await createSmartNote(
        content,
        sourceType,
        sourceRef || `${sourceType.replace("_", " ")} intake`,
      );

      if (isDuplicate) {
        setDuplicateWarning({ record, hash: record.provenance.content_hash });
      } else {
        onNoteCreated(record);
        onOpenReview(record);
        setContent("");
        setSourceRef("");
      }
    } catch (err) {
      console.error("Failed to parse note:", err);
    } finally {
      setProcessing(false);
    }
  }

  function handleSelectPreset(preset: (typeof PRESET_SAMPLES)[0]) {
    setContent(preset.text);
    setSourceType(preset.sourceType);
    setSourceRef(preset.ref);
    setDuplicateWarning(null);
  }

  return (
    <div className="bg-white border border-onyx/10 shadow-sm p-5 md:p-6 mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-gold/15 text-gold-dark rounded">
              <Sparkles className="size-4" />
            </span>
            <h2 className="font-serif text-lg font-medium text-onyx">
              Rajmoti Smart Notes Intake
            </h2>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Convert handwritten slips, WhatsApp chats & shorthand in Gujarati, Hindi & English into structured studio records.
          </p>
        </div>

        {/* Quick sample buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">Samples:</span>
          {PRESET_SAMPLES.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectPreset(p)}
              className="text-[11px] px-2 py-1 bg-stone-100 hover:bg-gold/15 text-stone-700 hover:text-stone-900 border border-stone-200 transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {duplicateWarning && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Duplicate Note Detected (Idempotency Active)</p>
            <p className="text-amber-800 mt-0.5">
              An identical note with SHA-256 hash{" "}
              <code className="bg-amber-100/70 px-1 py-0.5 rounded font-mono text-[10px]">
                {duplicateWarning.hash.slice(0, 16)}...
              </code>{" "}
              was already imported on{" "}
              {new Date(duplicateWarning.record.created_at).toLocaleString("en-IN")}.
              {duplicateWarning.record.linked_job_id && (
                <span> Linked to Job: <strong>{duplicateWarning.record.linked_job_id}</strong>.</span>
              )}
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onOpenReview(duplicateWarning.record);
                  setDuplicateWarning(null);
                }}
                className="px-2.5 py-1 bg-amber-700 text-white font-medium hover:bg-amber-800 rounded text-[11px]"
              >
                Open Existing Record
              </button>
              <button
                type="button"
                onClick={() => setDuplicateWarning(null)}
                className="px-2.5 py-1 bg-amber-100 text-amber-800 hover:bg-amber-200 rounded text-[11px]"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Input controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
        <div>
          <label className="block text-[11px] font-medium text-stone-600 mb-1">Source Format</label>
          <div className="flex rounded border border-stone-200 overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setSourceType("shorthand")}
              className={`flex-1 py-1.5 px-2 flex items-center justify-center gap-1.5 ${
                sourceType === "shorthand" ? "bg-onyx text-cream font-medium" : "bg-white text-stone-600 hover:bg-stone-50"
              }`}
            >
              <FileText className="size-3.5" /> Shorthand
            </button>
            <button
              type="button"
              onClick={() => setSourceType("counter_slip")}
              className={`flex-1 py-1.5 px-2 flex items-center justify-center gap-1.5 ${
                sourceType === "counter_slip" ? "bg-onyx text-cream font-medium" : "bg-white text-stone-600 hover:bg-stone-50"
              }`}
            >
              <ClipboardPaste className="size-3.5" /> Counter Slip
            </button>
            <button
              type="button"
              onClick={() => setSourceType("whatsapp_message")}
              className={`flex-1 py-1.5 px-2 flex items-center justify-center gap-1.5 ${
                sourceType === "whatsapp_message" ? "bg-onyx text-cream font-medium" : "bg-white text-stone-600 hover:bg-stone-50"
              }`}
            >
              <MessageSquare className="size-3.5" /> WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setSourceType("ocr_scan")}
              className={`flex-1 py-1.5 px-2 flex items-center justify-center gap-1.5 ${
                sourceType === "ocr_scan" ? "bg-onyx text-cream font-medium" : "bg-white text-stone-600 hover:bg-stone-50"
              }`}
            >
              <Scan className="size-3.5" /> OCR
            </button>
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-stone-600 mb-1">
            Source Reference / Slip ID / Sender (Optional)
          </label>
          <input
            type="text"
            value={sourceRef}
            onChange={(e) => setSourceRef(e.target.value)}
            placeholder="e.g. Counter Slip #204, WhatsApp from 9825102030, Front Register"
            className="w-full text-xs px-3 py-1.5 border border-stone-200 rounded focus:border-gold outline-none"
          />
        </div>
      </div>

      {/* Raw Note Textarea */}
      <div className="relative">
        <textarea
          rows={5}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Paste or type studio note here... (Supports Gujarati ગુજરાતી, Hindi, English, and shorthand numerals ૦-૯)"
          className="w-full font-sans text-xs p-3 border border-stone-300 focus:border-gold outline-none resize-y leading-relaxed text-stone-900 bg-stone-50/50"
        />
        <div className="absolute right-3 bottom-3 text-[10px] text-muted-foreground bg-white/90 px-1.5 py-0.5 rounded border border-stone-200">
          Original text & formatting preserved exactly
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-3 pt-3 border-t border-stone-100">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <CheckCircle2 className="size-3.5 text-emerald-600" />
          <span>Never auto-creates unverified payments. Human approval required before saving.</span>
        </div>

        <button
          type="button"
          disabled={!content.trim() || processing}
          onClick={handleParse}
          className="w-full sm:w-auto px-5 py-2 bg-onyx text-cream text-xs font-medium tracking-wide flex items-center justify-center gap-2 hover:bg-gold-dark hover:text-white transition-colors disabled:opacity-50"
        >
          <Sparkles className="size-3.5" />
          {processing ? "Analyzing & Hashing..." : "Analyze & Open Human Review"}
        </button>
      </div>
    </div>
  );
}
