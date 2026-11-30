import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Sparkles,
  ClipboardList,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Plus,
  Layers,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { NoteIntakeCard } from "@/components/admin/smart-notes/note-intake-card";
import { NotesListView } from "@/components/admin/smart-notes/notes-list-view";
import { NoteReviewModal } from "@/components/admin/smart-notes/note-review-modal";
import {
  fetchSmartNotes,
  type SmartNoteRecord,
} from "@/lib/smart-notes";

export const Route = createFileRoute("/admin/smart-notes")({
  head: () => ({ meta: [{ title: "Smart Notes — Rajmoti Studio" }] }),
  component: AdminSmartNotesPage,
});

function AdminSmartNotesPage() {
  const [notes, setNotes] = useState<SmartNoteRecord[]>([]);
  const [selectedNote, setSelectedNote] = useState<SmartNoteRecord | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [lastActionMessage, setLastActionMessage] = useState<string | null>(null);

  function loadNotes() {
    const list = fetchSmartNotes();
    setNotes(list);
  }

  useEffect(() => {
    loadNotes();
  }, []);

  function handleNoteCreated(record: SmartNoteRecord) {
    loadNotes();
    setSelectedNote(record);
    setShowReviewModal(true);
  }

  function handleOpenReview(record: SmartNoteRecord) {
    setSelectedNote(record);
    setShowReviewModal(true);
  }

  function handleReviewSuccess(result: { customerId?: string; jobId?: string }) {
    loadNotes();
    setLastActionMessage(
      `Successfully linked records! Created/Updated Job: ${result.jobId || "Active Job"} & Customer: ${result.customerId || "Linked Profile"}.`
    );
    setTimeout(() => setLastActionMessage(null), 8000);
  }

  // Summary Metrics
  const totalCount = notes.length;
  const needsReviewCount = notes.filter((n) => n.status === "needs_review").length;
  const linkedCount = notes.filter((n) => n.status === "linked").length;
  const ambiguousCount = notes.filter(
    (n) => n.parsed_data.ambiguities.length > 0 || n.parsed_data.missing_critical_fields.length > 0
  ).length;

  return (
    <div className="space-y-6">
      <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        Smart Notes are currently stored only on this browser. Other devices cannot see these drafts;
        do not use this screen as your sole record of customer instructions or payments.
        Job approvals write to the studio database, but cross-record transactions and durable
        note storage still need verified backend support.
      </div>
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-onyx/10 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-gold/15 text-gold-dark rounded">
              <Sparkles className="size-5" />
            </span>
            <h1 className="font-serif text-2xl font-semibold text-onyx">
              Rajmoti Smart Notes
            </h1>
            <span className="text-xs px-2 py-0.5 rounded font-mono font-medium bg-emerald-100 text-emerald-800">
              Multilingual AI-Assisted Intake
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
            Convert shorthand handwritten slips, WhatsApp text and OCR scans into structured studio jobs without false facts or unverified payments. Supports Gujarati (ગુજરાતી), Hindi & English.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/admin/workflow"
            className="text-xs px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded font-medium flex items-center gap-1.5 transition-colors"
          >
            <ClipboardList className="size-3.5" />
            <span>Studio Workflow</span>
            <ArrowRight className="size-3" />
          </Link>
          <button
            type="button"
            onClick={loadNotes}
            className="p-2 border border-stone-200 rounded hover:bg-stone-100 text-stone-700"
            title="Refresh"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      {/* Action Notification Alert */}
      {lastActionMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-950 rounded text-xs flex items-center gap-2 shadow-sm animate-in fade-in">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
          <span className="font-medium">{lastActionMessage}</span>
          <Link
            to="/admin/workflow"
            className="underline text-emerald-800 font-semibold ml-auto hover:text-emerald-950"
          >
            View in Studio Workflow →
          </Link>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider">Total Notes</span>
            <FileText className="size-3.5 text-stone-500" />
          </div>
          <p className="font-serif text-xl font-semibold text-onyx">{totalCount}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Imported source slips & chats</p>
        </div>

        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-amber-800">Needs Review</span>
            <Clock className="size-3.5 text-amber-600" />
          </div>
          <p className="font-serif text-xl font-semibold text-amber-900">{needsReviewCount}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Awaiting human approval</p>
        </div>

        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-800">Linked Records</span>
            <CheckCircle2 className="size-3.5 text-emerald-600" />
          </div>
          <p className="font-serif text-xl font-semibold text-emerald-900">{linkedCount}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Jobs & customers created</p>
        </div>

        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-stone-700">Flagged & Ambiguous</span>
            <AlertTriangle className="size-3.5 text-amber-600" />
          </div>
          <p className="font-serif text-xl font-semibold text-stone-900">{ambiguousCount}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Missing phone or unclear specs</p>
        </div>
      </div>

      {/* Smart Note Intake Section */}
      <NoteIntakeCard
        onNoteCreated={handleNoteCreated}
        onOpenReview={handleOpenReview}
      />

      {/* Smart Notes List & Search */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-gold-dark" />
            <h2 className="font-serif text-base font-semibold text-onyx">
              Processed Notes Archive & Review Queue
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            Searchable by phone, customer, job, source note text and dates
          </span>
        </div>

        <NotesListView
          notes={notes}
          onSelectNote={handleOpenReview}
          onRefresh={loadNotes}
        />
      </div>

      {/* Human Review Modal */}
      {showReviewModal && (
        <NoteReviewModal
          note={selectedNote}
          onClose={() => {
            setShowReviewModal(false);
            setSelectedNote(null);
          }}
          onSuccess={handleReviewSuccess}
        />
      )}
    </div>
  );
}
