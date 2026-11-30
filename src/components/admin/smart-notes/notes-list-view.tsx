import { useState, useMemo } from "react";
import {
  Search,
  Filter,
  Calendar,
  FileText,
  ClipboardPaste,
  MessageSquare,
  Scan,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  Eye,
  RefreshCw,
  Hash,
} from "lucide-react";
import type { NoteSourceType, SmartNoteRecord, SmartNoteStatus } from "@/lib/smart-notes";

interface NotesListViewProps {
  notes: SmartNoteRecord[];
  onSelectNote: (note: SmartNoteRecord) => void;
  onRefresh: () => void;
}

export function NotesListView({ notes, onSelectNote, onRefresh }: NotesListViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<SmartNoteStatus | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<NoteSourceType | "all">("all");
  const [dateFilter, setDateFilter] = useState("");

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      // Status filter
      if (statusFilter !== "all" && n.status !== statusFilter) return false;

      // Source filter
      if (sourceFilter !== "all" && n.provenance.source_type !== sourceFilter) return false;

      // Date filter (YYYY-MM-DD match against created_at or due_on)
      if (dateFilter) {
        const createdDate = n.created_at.slice(0, 10);
        const dueDate = n.parsed_data.due_on.value;
        if (createdDate !== dateFilter && dueDate !== dateFilter) return false;
      }

      // Search query (phone, customer name, job number, raw text, reference, hash)
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const raw = n.provenance.raw_content.toLowerCase();
        const name = (n.parsed_data.customer_name.value || "").toLowerCase();
        const phone = (n.parsed_data.phone.value || "").toLowerCase();
        const ref = (n.provenance.source_reference || "").toLowerCase();
        const hash = n.provenance.content_hash.toLowerCase();
        const linkedJob = (n.linked_job_id || "").toLowerCase();

        const matches =
          raw.includes(q) ||
          name.includes(q) ||
          phone.includes(q) ||
          ref.includes(q) ||
          hash.includes(q) ||
          linkedJob.includes(q);

        if (!matches) return false;
      }

      return true;
    });
  }, [notes, search, statusFilter, sourceFilter, dateFilter]);

  function getSourceIcon(type: NoteSourceType) {
    switch (type) {
      case "counter_slip":
        return <ClipboardPaste className="size-3.5 text-blue-600" />;
      case "whatsapp_message":
        return <MessageSquare className="size-3.5 text-emerald-600" />;
      case "ocr_scan":
        return <Scan className="size-3.5 text-purple-600" />;
      default:
        return <FileText className="size-3.5 text-stone-600" />;
    }
  }

  function getStatusBadge(status: SmartNoteStatus) {
    switch (status) {
      case "linked":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="size-3" /> Linked & Approved
          </span>
        );
      case "needs_review":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-900">
            <Clock className="size-3" /> Needs Review
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-red-100 text-red-800">
            <AlertCircle className="size-3" /> Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-stone-100 text-stone-700">
            {status}
          </span>
        );
    }
  }

  return (
    <div className="bg-white border border-onyx/10 shadow-sm overflow-hidden">
      {/* Search & Filters Bar */}
      <div className="p-4 border-b border-stone-200 bg-stone-50/50 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="size-4 text-muted-foreground absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by phone, customer, job ID, source note text, or SHA-256 hash..."
            className="w-full text-xs pl-9 pr-4 py-2 border border-stone-200 rounded focus:border-gold outline-none bg-white"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="text-xs px-2.5 py-1.5 border border-stone-200 rounded bg-white outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="needs_review">Needs Review</option>
            <option value="linked">Linked & Approved</option>
            <option value="rejected">Rejected</option>
            <option value="draft">Draft</option>
          </select>

          {/* Source filter */}
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as any)}
            className="text-xs px-2.5 py-1.5 border border-stone-200 rounded bg-white outline-none"
          >
            <option value="all">All Sources</option>
            <option value="counter_slip">Counter Slip</option>
            <option value="shorthand">Shorthand</option>
            <option value="whatsapp_message">WhatsApp</option>
            <option value="ocr_scan">OCR Scan</option>
            <option value="pasted_text">Pasted Text</option>
          </select>

          {/* Date filter */}
          <div className="flex items-center gap-1 border border-stone-200 rounded px-2 py-1 bg-white">
            <Calendar className="size-3.5 text-muted-foreground" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="text-xs outline-none bg-transparent"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                className="text-[10px] text-muted-foreground hover:text-stone-900"
              >
                ✕
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            title="Refresh notes list"
            className="p-2 border border-stone-200 rounded bg-white hover:bg-stone-100 text-stone-700"
          >
            <RefreshCw className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Notes Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-stone-100/70 border-b border-stone-200 text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">
              <th className="py-2.5 px-4">Status & Source</th>
              <th className="py-2.5 px-4">Customer & Phone</th>
              <th className="py-2.5 px-4">Template & Size</th>
              <th className="py-2.5 px-4">Financials</th>
              <th className="py-2.5 px-4">Preserved Note Content</th>
              <th className="py-2.5 px-4">Due Date</th>
              <th className="py-2.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filteredNotes.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-muted-foreground">
                  No smart notes match your search filters.
                </td>
              </tr>
            ) : (
              filteredNotes.map((n) => {
                const parsed = n.parsed_data;
                const cust = parsed.customer_name.value || "Unspecified";
                const ph = parsed.phone.value || "—";
                const total = parsed.total_amount.value;
                const rec = parsed.amount_received.value;
                const bal = parsed.remaining_balance.value;

                return (
                  <tr
                    key={n.id}
                    onClick={() => onSelectNote(n)}
                    className="hover:bg-gold/5 cursor-pointer transition-colors group"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="space-y-1">
                        <div>{getStatusBadge(n.status)}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-stone-600">
                          {getSourceIcon(n.provenance.source_type)}
                          <span className="font-medium capitalize">{n.provenance.source_type.replace("_", " ")}</span>
                        </div>
                        <span className="text-[10px] text-stone-400 font-mono block">
                          {new Date(n.created_at).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <p className="font-medium text-stone-900">{cust}</p>
                      <p className="text-[11px] font-mono text-stone-600">{ph}</p>
                      {n.linked_customer_id && (
                        <span className="inline-block mt-0.5 text-[9px] px-1 py-0.2 bg-stone-100 text-stone-600 rounded">
                          CRM: {n.linked_customer_id}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-medium text-stone-900">{parsed.photo_type.value}</p>
                      <p className="text-[11px] text-stone-600">
                        {parsed.requested_size.value} · {parsed.quantity.value} copy
                      </p>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                      {total !== null ? (
                        <div>
                          <span className="text-stone-900 font-medium">₹{total}</span>
                          {rec !== null && (
                            <span className="text-emerald-700 ml-1.5">
                              (Adv: ₹{rec})
                            </span>
                          )}
                          {bal !== null && bal > 0 && (
                            <span className="text-amber-800 ml-1.5">
                              Bal: ₹{bal}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-stone-400">Unquoted</span>
                      )}
                      <span className="text-[10px] text-stone-500 block capitalize">
                        {parsed.payment_method.value}
                      </span>
                    </td>

                    <td className="py-3 px-4 max-w-xs">
                      <p className="line-clamp-2 text-[11px] text-stone-700 font-sans leading-relaxed">
                        {n.provenance.raw_content}
                      </p>
                      <div className="flex items-center gap-1 mt-1 text-[9px] text-stone-400 font-mono">
                        <Hash className="size-2.5" />
                        <span>{n.provenance.content_hash.slice(0, 10)}...</span>
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap text-[11px]">
                      <span className="text-stone-900 font-medium">
                        {parsed.due_on.value || "Standard"}
                      </span>
                      <span className="text-stone-500 block text-[10px]">
                        {parsed.due_time.value || "18:00"}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectNote(n);
                        }}
                        className="px-2.5 py-1 bg-stone-100 group-hover:bg-onyx group-hover:text-cream text-stone-700 rounded text-[11px] font-medium transition-colors inline-flex items-center gap-1"
                      >
                        <Eye className="size-3" />
                        {n.status === "linked" ? "View Linkage" : "Review & Link"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
