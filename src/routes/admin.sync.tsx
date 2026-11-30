import { createFileRoute, Link } from "@tanstack/react-router";
import { AndroidReconciliationView } from "@/components/admin/sync/android-reconciliation-view";
import { Smartphone, ChevronRight, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/sync")({
  head: () => ({ meta: [{ title: "Android OS Sync & Reconciliation — Rajmoti Studio" }] }),
  component: AdminSyncPage,
});

function AdminSyncPage() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Breadcrumb Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
            <Link to="/admin" className="hover:text-foreground transition">
              Admin
            </Link>
            <ChevronRight className="w-3 h-3" />
            <span>Integrations</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-foreground font-medium">Rajmoti OS & Android Sync</span>
          </div>
          <h1 className="text-2xl font-serif font-medium tracking-tight text-foreground flex items-center gap-2">
            <Smartphone className="w-6 h-6 text-primary" />
            Android Sync & Operational Reconciliation
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Integration awaiting authenticated verification
          </span>
        </div>
      </div>

      {/* Main Reconciliation Component */}
      <AndroidReconciliationView />
    </div>
  );
}
