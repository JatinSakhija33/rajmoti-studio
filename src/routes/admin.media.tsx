import { createFileRoute, Link } from "@tanstack/react-router";
import { MediaOrganizerView } from "@/components/admin/media-ai/media-organizer-view";
import { Sparkles, ChevronRight, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/media")({
  head: () => ({ meta: [{ title: "AI Media Curator & Organizer — Rajmoti Studio" }] }),
  component: AdminMediaPage,
});

function AdminMediaPage() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Header Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link to="/admin" className="hover:text-foreground transition">
              Admin
            </Link>
            <ChevronRight className="w-3 h-3" />
            <span>Digital Assets</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-foreground font-medium">AI Media Curator</span>
          </div>
          <h1 className="text-2xl font-serif font-medium tracking-tight text-foreground flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-primary" />
            AI Media Organization & Studio Curation
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Human-in-the-Loop Editorial Approval
          </span>
        </div>
      </div>

      <MediaOrganizerView />
    </div>
  );
}
