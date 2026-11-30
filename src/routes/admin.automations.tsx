import { createFileRoute, Link } from "@tanstack/react-router";
import { AutomationDashboardView } from "@/components/admin/automation/automation-dashboard-view";
import { Zap, ChevronRight, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/automations")({
  head: () => ({ meta: [{ title: "Automations & Workflow Triggers — Rajmoti Studio" }] }),
  component: AdminAutomationsPage,
});

function AdminAutomationsPage() {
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
            <span>Studio Operations</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-foreground font-medium">Automation Engine</span>
          </div>
          <h1 className="text-2xl font-serif font-medium tracking-tight text-foreground flex items-center gap-2">
            <Zap className="w-6 h-6 text-primary" />
            Observable Automation Engine & Event Triggers
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Idempotent • Quiet Hours Guarded
          </span>
        </div>
      </div>

      <AutomationDashboardView />
    </div>
  );
}
