import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  CircleDollarSign,
  TrendingUp,
  Receipt,
  Layers,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Filter,
  ArrowRight,
  ShieldAlert,
  Building2,
  Calendar,
  MessageCircle,
  RotateCcw,
  Scale,
  Sparkles,
} from "lucide-react";
import {
  fetchLedgerTransactions,
  computeFinancialSummary,
  computeCategoryProfitability,
  computeVendorExpenseTrends,
  computeReceivableAging,
  reconcileLedgerTransaction,
  type FinancialCategory,
  type FinancialSummary,
  type LedgerTransaction,
  type PaymentMethod,
} from "@/lib/finance";
import { fetchStudioJobs, type StudioJob } from "@/lib/studio-jobs";
import { ScenarioPlannerCard } from "@/components/admin/finance/scenario-planner-card";
import { TransactionModal } from "@/components/admin/finance/transaction-modal";

export const Route = createFileRoute("/admin/finances")({
  head: () => ({ meta: [{ title: "Finances & Profitability — Rajmoti Studio" }] }),
  component: AdminFinancesPage,
});

function AdminFinancesPage() {
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [jobs, setJobs] = useState<StudioJob[]>([]);
  const [activeTab, setActiveTab] = useState<
    "overview" | "products" | "vendors" | "receivables" | "scenario" | "ledger"
  >("overview");

  // Filter state for Ledger view
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [reversalTarget, setReversalTarget] = useState<LedgerTransaction | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  function loadData() {
    const txs = fetchLedgerTransactions();
    setTransactions(txs);
    fetchStudioJobs()
      .then(setJobs)
      .catch((err) => console.warn("Could not load studio jobs for aging:", err));
  }

  useEffect(() => {
    loadData();
  }, []);

  const summary = useMemo(() => {
    return computeFinancialSummary(transactions);
  }, [transactions]);

  const categoryProfits = useMemo(() => {
    return computeCategoryProfitability(transactions);
  }, [transactions]);

  const vendorTrends = useMemo(() => {
    return computeVendorExpenseTrends(transactions);
  }, [transactions]);

  const receivableAging = useMemo(() => {
    return computeReceivableAging(jobs);
  }, [jobs]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (methodFilter !== "all" && t.payment_method !== methodFilter) return false;
      if (dateFilter && t.date !== dateFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matches =
          t.transaction_number.toLowerCase().includes(q) ||
          (t.customer_name || "").toLowerCase().includes(q) ||
          (t.product_name || "").toLowerCase().includes(q) ||
          (t.vendor_name || "").toLowerCase().includes(q) ||
          (t.bank_reference || "").toLowerCase().includes(q) ||
          (t.notes || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [transactions, search, categoryFilter, methodFilter, dateFilter]);

  function handleReconcile(txId: string) {
    const utr = prompt("Enter Bank Statement UTR / Receipt Voucher reference:");
    if (!utr) return;
    try {
      reconcileLedgerTransaction(txId, utr, "Studio Owner");
      loadData();
      setActionNotice(`Transaction ${txId} successfully verified & reconciled against bank UTR.`);
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Reconciliation failed.");
    }
  }

  return (
    <div className="space-y-6">
      <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        {import.meta.env.DEV
          ? "Development-only local financial sandbox. These entries are not reconciled studio accounts."
          : "Financial ledger integration pending. No production financial transactions are shown or recorded here. The separate receivables panel may show operational job balances, which are not verified accounting entries."}
      </div>
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-onyx/10 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-emerald-100 text-emerald-800 rounded">
              <CircleDollarSign className="size-5" />
            </span>
            <h1 className="font-serif text-2xl font-semibold text-onyx">
              Finances & Profitability
            </h1>
            <span className="text-xs px-2 py-0.5 rounded font-mono font-medium bg-emerald-100 text-emerald-800">
              Local finance prototype
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
            Strict accounting separating Booked Revenue, Verified Cash, Vendor COGS, Operating Overhead and Net Contribution. Revenue is never confused with profit.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!import.meta.env.DEV}
            title={!import.meta.env.DEV ? "Disabled until the secure financial ledger is connected" : "Development sandbox transaction"}
            onClick={() => {
              setReversalTarget(null);
              setShowModal(true);
            }}
            className="text-xs px-3.5 py-2 bg-onyx text-cream hover:bg-gold-dark hover:text-white rounded font-medium flex items-center gap-1.5 transition-colors"
          >
            <Plus className="size-3.5" />
            <span>Record Transaction</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            title="Refresh Ledger"
            className="p-2 border border-stone-200 rounded hover:bg-stone-100 text-stone-700"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-950 rounded text-xs flex items-center gap-2 shadow-sm animate-in fade-in">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* DATA QUALITY INDICATOR BANNER */}
      {(summary.unverified_transactions_count > 0 || summary.missing_cost_count > 0) && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded text-xs text-amber-950 flex items-start justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-900">
                Data Quality Indicators Detected ({summary.unverified_transactions_count + summary.missing_cost_count} items need attention)
              </p>
              <p className="text-amber-800 mt-0.5">
                {summary.missing_cost_count > 0 && (
                  <span>
                    • <strong>{summary.missing_cost_count} orders</strong> have missing vendor/manufacturing costs.{" "}
                  </span>
                )}
                {summary.unverified_transactions_count > 0 && (
                  <span>
                    • <strong>{summary.unverified_transactions_count} payments</strong> are pending bank statement UTR reconciliation.
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("ledger")}
            className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-950 font-medium rounded text-[11px] whitespace-nowrap"
          >
            Open Ledger to Reconcile →
          </button>
        </div>
      )}

      {/* PRIMARY FINANCIAL KPI CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {/* 1. Revenue Booked */}
        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider block mb-1">
            Revenue Booked
          </span>
          <p className="font-serif text-xl font-semibold text-onyx">
            ₹{(summary.revenue_booked_paise / 100).toLocaleString("en-IN")}
          </p>
          <span className="text-[10px] text-muted-foreground mt-0.5 block">
            {summary.total_orders_count} orders (AOV: ₹{(summary.average_order_value_paise / 100).toLocaleString("en-IN")})
          </span>
        </div>

        {/* 2. Cash Collected */}
        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <span className="text-[10px] font-medium text-emerald-800 uppercase tracking-wider block mb-1">
            Cash Collected (Verified)
          </span>
          <p className="font-serif text-xl font-semibold text-emerald-900">
            ₹{(summary.cash_collected_paise / 100).toLocaleString("en-IN")}
          </p>
          <span className="text-[10px] text-emerald-700 mt-0.5 block font-mono">
            {((summary.cash_collected_paise / Math.max(1, summary.revenue_booked_paise)) * 100).toFixed(1)}% collection rate
          </span>
        </div>

        {/* 3. Outstanding Receivables */}
        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <span className="text-[10px] font-medium text-amber-800 uppercase tracking-wider block mb-1">
            Outstanding Receivables
          </span>
          <p className="font-serif text-xl font-semibold text-amber-900">
            ₹{(summary.outstanding_receivables_paise / 100).toLocaleString("en-IN")}
          </p>
          <span className="text-[10px] text-amber-700 mt-0.5 block">
            Unpaid client balances
          </span>
        </div>

        {/* 4. Total COGS */}
        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <span className="text-[10px] font-medium text-stone-600 uppercase tracking-wider block mb-1">
            Total COGS (Direct + Vendor)
          </span>
          <p className="font-serif text-xl font-semibold text-stone-900">
            ₹{(summary.total_cogs_paise / 100).toLocaleString("en-IN")}
          </p>
          <span className="text-[10px] text-stone-500 mt-0.5 block">
            Vendor lab & paper costs
          </span>
        </div>

        {/* 5. Gross Contribution */}
        <div className="bg-white border border-onyx/10 p-3.5 shadow-sm">
          <span className="text-[10px] font-medium text-blue-800 uppercase tracking-wider block mb-1">
            Gross Contribution
          </span>
          <p className="font-serif text-xl font-semibold text-blue-950">
            ₹{(summary.gross_contribution_paise / 100).toLocaleString("en-IN")}
          </p>
          <span className="text-[10px] text-blue-700 font-mono font-medium block">
            {summary.gross_margin_percent}% Gross Margin
          </span>
        </div>

        {/* 6. Net Operating Profit */}
        <div className="bg-emerald-50 border border-emerald-300 p-3.5 shadow-sm">
          <span className="text-[10px] font-bold text-emerald-900 uppercase tracking-wider block mb-1">
            Net Operating Profit
          </span>
          <p className="font-serif text-xl font-bold text-emerald-950">
            ₹{(summary.net_operating_profit_paise / 100).toLocaleString("en-IN")}
          </p>
          <span className="text-[10px] text-emerald-800 font-mono font-bold block">
            {summary.net_margin_percent}% Net Margin
          </span>
        </div>
      </div>

      {/* DASHBOARD NAVIGATION TABS */}
      <div className="border-b border-stone-200">
        <nav className="flex space-x-6 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`py-3 border-b-2 font-serif transition-colors flex items-center gap-1.5 ${
              activeTab === "overview"
                ? "border-onyx text-onyx font-semibold"
                : "border-transparent text-muted-foreground hover:text-onyx"
            }`}
          >
            <Layers className="size-3.5" />
            Executive Summary & Cash Flow
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("products")}
            className={`py-3 border-b-2 font-serif transition-colors flex items-center gap-1.5 ${
              activeTab === "products"
                ? "border-onyx text-onyx font-semibold"
                : "border-transparent text-muted-foreground hover:text-onyx"
            }`}
          >
            <Receipt className="size-3.5" />
            Product & Service Profitability
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("vendors")}
            className={`py-3 border-b-2 font-serif transition-colors flex items-center gap-1.5 ${
              activeTab === "vendors"
                ? "border-onyx text-onyx font-semibold"
                : "border-transparent text-muted-foreground hover:text-onyx"
            }`}
          >
            <Building2 className="size-3.5" />
            Vendor POs & Outsourcing Trends
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("receivables")}
            className={`py-3 border-b-2 font-serif transition-colors flex items-center gap-1.5 ${
              activeTab === "receivables"
                ? "border-onyx text-onyx font-semibold"
                : "border-transparent text-muted-foreground hover:text-onyx"
            }`}
          >
            <Clock className="size-3.5" />
            Receivables & Aging Ledger
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("scenario")}
            className={`py-3 border-b-2 font-serif transition-colors flex items-center gap-1.5 ${
              activeTab === "scenario"
                ? "border-onyx text-onyx font-semibold"
                : "border-transparent text-muted-foreground hover:text-onyx"
            }`}
          >
            <TrendingUp className="size-3.5" />
            2× & 3× Growth Scenario Planner
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ledger")}
            className={`py-3 border-b-2 font-serif transition-colors flex items-center gap-1.5 ${
              activeTab === "ledger"
                ? "border-onyx text-onyx font-semibold"
                : "border-transparent text-muted-foreground hover:text-onyx"
            }`}
          >
            <RotateCcw className="size-3.5" />
            Transaction Ledger & Adjustments ({transactions.length})
          </button>
        </nav>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: EXECUTIVE P&L & CASH FLOW                         */}
      {/* ========================================================= */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* P&L Breakdown Card */}
            <div className="bg-white border border-onyx/10 shadow-sm p-5 space-y-3">
              <span className="text-xs font-bold text-onyx uppercase tracking-wider block">
                Profit & Loss Statement (P&L Breakdown)
              </span>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-stone-100">
                  <span className="text-stone-700 font-medium">Revenue Booked (Invoiced)</span>
                  <span className="font-mono font-semibold text-onyx">
                    ₹{(summary.revenue_booked_paise / 100).toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="pl-3 space-y-1 text-stone-600 text-[11px]">
                  <div className="flex justify-between">
                    <span>Direct Print & Paper Consumables</span>
                    <span className="font-mono">-₹{(summary.direct_print_costs_paise / 100).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Outsourced Vendor Lab Costs</span>
                    <span className="font-mono">-₹{(summary.outsourced_vendor_costs_paise / 100).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Payment Processing Fees</span>
                    <span className="font-mono">-₹{(summary.payment_fees_paise / 100).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Packaging & Courier Logistics</span>
                    <span className="font-mono">-₹{(summary.packaging_delivery_costs_paise / 100).toLocaleString("en-IN")}</span>
                  </div>
                </div>

                <div className="flex justify-between py-2 border-t border-b border-stone-200 font-semibold bg-stone-50 px-2 rounded">
                  <span className="text-stone-900">Gross Contribution (Margin: {summary.gross_margin_percent}%)</span>
                  <span className="font-mono text-blue-900">
                    ₹{(summary.gross_contribution_paise / 100).toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-stone-100 text-stone-600">
                  <span>Operating Overhead (Studio Rent, Power, Fiber)</span>
                  <span className="font-mono">-₹{(summary.operating_expenses_paise / 100).toLocaleString("en-IN")}</span>
                </div>

                <div className="flex justify-between py-2.5 font-bold text-sm bg-emerald-50 px-3 rounded text-emerald-950 border border-emerald-200">
                  <span>Net Operating Profit ({summary.net_margin_percent}%)</span>
                  <span className="font-mono">
                    ₹{(summary.net_operating_profit_paise / 100).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>

            {/* Cash Flow vs Accrual Card */}
            <div className="bg-white border border-onyx/10 shadow-sm p-5 space-y-3">
              <span className="text-xs font-bold text-onyx uppercase tracking-wider block">
                Cash Flow vs Accrual Position
              </span>
              <p className="text-xs text-muted-foreground">
                Revenue booked represents promises to pay; Cash collected reflects verified bank and register money.
              </p>

              <div className="space-y-3 pt-2 text-xs">
                <div className="p-3 bg-stone-50 border border-stone-200 rounded">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-stone-600">Verified Cash In Bank & Register</span>
                    <span className="font-mono font-bold text-emerald-800">
                      ₹{(summary.cash_collected_paise / 100).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="w-full bg-stone-200 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-600 h-full rounded-full"
                      style={{
                        width: `${Math.min(100, (summary.cash_collected_paise / Math.max(1, summary.revenue_booked_paise)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="p-3 bg-amber-50/50 border border-amber-200 rounded">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-amber-900 font-medium">Uncollected Customer Receivables</span>
                    <span className="font-mono font-bold text-amber-900">
                      ₹{(summary.outstanding_receivables_paise / 100).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-800">
                    Requires front-desk collection upon finished product handover.
                  </p>
                </div>

                <div className="p-3 bg-stone-50 border border-stone-200 rounded flex items-center justify-between">
                  <span className="text-stone-700">Average Order Value (AOV)</span>
                  <span className="font-mono font-semibold text-onyx">
                    ₹{(summary.average_order_value_paise / 100).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: PRODUCT & SERVICE PROFITABILITY                   */}
      {/* ========================================================= */}
      {activeTab === "products" && (
        <div className="bg-white border border-onyx/10 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-stone-200 bg-stone-50/50 flex items-center justify-between">
            <div>
              <h3 className="font-serif text-sm font-semibold text-onyx">
                Product & Service Margin Ranking
              </h3>
              <p className="text-xs text-muted-foreground">
                Ranked by net gross contribution in Rupees.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-stone-100/70 border-b border-stone-200 text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-4">Product / Service</th>
                  <th className="py-2.5 px-4">Order Volume</th>
                  <th className="py-2.5 px-4">AOV</th>
                  <th className="py-2.5 px-4">Revenue Booked</th>
                  <th className="py-2.5 px-4">Direct COGS</th>
                  <th className="py-2.5 px-4">Gross Contribution</th>
                  <th className="py-2.5 px-4 text-right">Gross Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {categoryProfits.map((item, idx) => (
                  <tr key={idx} className="hover:bg-gold/5 transition-colors">
                    <td className="py-3 px-4 font-medium text-stone-900">
                      {item.display_name}
                    </td>
                    <td className="py-3 px-4 text-stone-600 font-mono">
                      {item.orders_count} orders
                    </td>
                    <td className="py-3 px-4 font-mono">
                      ₹{(item.average_order_value_paise / 100).toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-stone-900">
                      ₹{(item.revenue_paise / 100).toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4 font-mono text-stone-600">
                      ₹{(item.cogs_paise / 100).toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-emerald-800">
                      ₹{(item.contribution_paise / 100).toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold">
                      <span className={`px-2 py-0.5 rounded ${
                        item.margin_percent >= 60
                          ? "bg-emerald-100 text-emerald-800"
                          : item.margin_percent >= 40
                            ? "bg-blue-100 text-blue-800"
                            : "bg-amber-100 text-amber-800"
                      }`}>
                        {item.margin_percent}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: VENDOR EXPENSE TRENDS                             */}
      {/* ========================================================= */}
      {activeTab === "vendors" && (
        <div className="bg-white border border-onyx/10 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-stone-200 bg-stone-50/50">
            <h3 className="font-serif text-sm font-semibold text-onyx">
              Outsourced Manufacturing & Vendor PO Ledger
            </h3>
            <p className="text-xs text-muted-foreground">
              Tracks purchase orders and payment settlements across framing, acrylic, album labs and sublimation hubs.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-stone-100/70 border-b border-stone-200 text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-4">Vendor Partner</th>
                  <th className="py-2.5 px-4">Purchase Orders</th>
                  <th className="py-2.5 px-4">Total Production Cost</th>
                  <th className="py-2.5 px-4">Settled & Verified</th>
                  <th className="py-2.5 px-4 text-right">Outstanding Vendor Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {vendorTrends.map((v, idx) => (
                  <tr key={idx} className="hover:bg-gold/5 transition-colors">
                    <td className="py-3 px-4 font-medium text-stone-900 flex items-center gap-2">
                      <Building2 className="size-3.5 text-stone-500" />
                      {v.vendor_name}
                    </td>
                    <td className="py-3 px-4 font-mono text-stone-600">
                      {v.po_count} POs
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-stone-900">
                      ₹{(v.total_spend_paise / 100).toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4 font-mono text-emerald-800">
                      ₹{(v.settled_paise / 100).toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-amber-900">
                      ₹{(v.outstanding_vendor_payable_paise / 100).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: RECEIVABLES & AGING LEDGER                        */}
      {/* ========================================================= */}
      {activeTab === "receivables" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {receivableAging.map((bucket, idx) => (
              <div key={idx} className="bg-white border border-stone-200 p-4 shadow-sm rounded">
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${
                    idx === 0 ? "text-emerald-800" : idx === 1 ? "text-amber-800" : "text-red-700"
                  }`}>
                    Overdue: {bucket.bucket}
                  </span>
                  <span className="text-xs px-2 py-0.5 bg-stone-100 rounded font-mono">
                    {bucket.count} orders
                  </span>
                </div>
                <p className="font-serif text-2xl font-bold text-onyx">
                  ₹{(bucket.amount_paise / 100).toLocaleString("en-IN")}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Customer balances pending collection
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-onyx/10 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-stone-200 bg-stone-50/50">
              <h3 className="font-serif text-sm font-semibold text-onyx">
                Outstanding Customer Balances
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-stone-100/70 border-b border-stone-200 text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-4">Job Reference</th>
                    <th className="py-2.5 px-4">Customer & Phone</th>
                    <th className="py-2.5 px-4">Due Date</th>
                    <th className="py-2.5 px-4">Overdue Days</th>
                    <th className="py-2.5 px-4">Unpaid Balance</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {receivableAging.flatMap((b) => b.orders).map((o) => (
                    <tr key={o.job_id} className="hover:bg-gold/5 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-stone-900">
                        {o.job_number}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-stone-900">{o.customer_name}</p>
                        <p className="text-[11px] text-stone-500 font-mono">{o.phone}</p>
                      </td>
                      <td className="py-3 px-4 text-stone-700">{o.due_date}</td>
                      <td className="py-3 px-4 font-mono font-medium text-amber-900">
                        {o.days_overdue} days
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-red-700">
                        ₹{(o.balance_paise / 100).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {o.phone && (
                          <a
                            href={`https://wa.me/91${o.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                              `Namaste ${o.customer_name}, your order ${o.job_number} at Rajmoti Studio is ready for pickup. Remaining balance is ₹${(o.balance_paise / 100).toFixed(2)}. Looking forward to welcoming you!`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-medium"
                          >
                            <MessageCircle className="size-3" />
                            WhatsApp
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 5: 2x & 3x GROWTH SCENARIO PLANNING                  */}
      {/* ========================================================= */}
      {activeTab === "scenario" && (
        <ScenarioPlannerCard summary={summary} />
      )}

      {/* ========================================================= */}
      {/* TAB 6: FULL TRANSACTION LEDGER & ADJUSTMENTS            */}
      {/* ========================================================= */}
      {activeTab === "ledger" && (
        <div className="bg-white border border-onyx/10 shadow-sm overflow-hidden space-y-0">
          {/* Filters Bar */}
          <div className="p-4 border-b border-stone-200 bg-stone-50/50 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="size-4 text-muted-foreground absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search transactions by TX number, customer, vendor, bank UTR..."
                className="w-full text-xs pl-9 pr-4 py-2 border border-stone-200 rounded focus:border-gold outline-none bg-white"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 border border-stone-200 rounded bg-white outline-none"
              >
                <option value="all">All Categories</option>
                <option value="session">Photoshoot Sessions</option>
                <option value="photo_print">Photo & Frame Prints</option>
                <option value="gift_store">Personalized Gifts</option>
                <option value="vendor_manufacturing">Vendor Production</option>
                <option value="operating">Operating Expenses</option>
              </select>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 border border-stone-200 rounded bg-white outline-none"
              >
                <option value="all">All Payment Methods</option>
                <option value="cash">Cash (Counter)</option>
                <option value="upi">UPI / Online</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>

              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="text-xs px-2 py-1 border border-stone-200 rounded bg-white"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter("")}
                  className="text-[10px] text-muted-foreground"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-stone-100/70 border-b border-stone-200 text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-2.5 px-4">TX Number & Date</th>
                  <th className="py-2.5 px-4">Type & Category</th>
                  <th className="py-2.5 px-4">Customer / Vendor / Details</th>
                  <th className="py-2.5 px-4">Amount</th>
                  <th className="py-2.5 px-4">Verification & Method</th>
                  <th className="py-2.5 px-4 text-right">Adjustment / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredTransactions.map((t) => {
                  const isNegative = t.amount_paise < 0 || t.type === "refund_issued";
                  return (
                    <tr key={t.id} className="hover:bg-gold/5 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-medium text-stone-900">{t.transaction_number}</p>
                        <p className="text-[10px] text-stone-500 font-mono">{t.date}</p>
                        {t.reversal_of_id && (
                          <span className="inline-block text-[9px] px-1 py-0.2 bg-amber-100 text-amber-900 rounded font-medium">
                            Offset Reversal
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          t.type === "revenue_booked"
                            ? "bg-blue-100 text-blue-900"
                            : t.type === "payment_verified"
                              ? "bg-emerald-100 text-emerald-900"
                              : t.type === "operating_expense"
                                ? "bg-stone-100 text-stone-800"
                                : t.type === "manual_adjustment"
                                  ? "bg-purple-100 text-purple-900"
                                  : "bg-amber-100 text-amber-900"
                        }`}>
                          {t.type.replace("_", " ")}
                        </span>
                        <span className="block text-[11px] text-stone-500 mt-0.5 capitalize">
                          {t.category.replace("_", " ")}
                        </span>
                      </td>

                      <td className="py-3 px-4 max-w-xs">
                        <p className="font-medium text-stone-900">
                          {t.customer_name || t.vendor_name || t.product_name || "General studio entry"}
                        </p>
                        <p className="text-[11px] text-stone-500 line-clamp-1">
                          {t.product_name && t.customer_name ? `${t.product_name} · ` : ""}
                          {t.reversal_reason || t.notes || (t.job_id ? `Job: ${t.job_id}` : "")}
                        </p>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap font-mono font-semibold">
                        <span className={isNegative ? "text-red-700" : t.type === "payment_verified" ? "text-emerald-700" : "text-stone-900"}>
                          {isNegative ? "-" : ""}₹{(Math.abs(t.amount_paise) / 100).toLocaleString("en-IN")}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${
                          t.verification_status === "verified"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-amber-50 text-amber-900 border border-amber-200"
                        }`}>
                          {t.verification_status === "verified" ? (
                            <CheckCircle2 className="size-3" />
                          ) : (
                            <AlertTriangle className="size-3" />
                          )}
                          {t.verification_status}
                        </span>
                        {t.bank_reference && (
                          <span className="block text-[10px] font-mono text-stone-500 mt-0.5">
                            Ref: {t.bank_reference}
                          </span>
                        )}
                        {t.payment_method && (
                          <span className="block text-[10px] text-stone-600 capitalize">
                            {t.payment_method}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {t.verification_status !== "verified" && (
                          <button
                            type="button"
                            onClick={() => handleReconcile(t.id)}
                            className="px-2 py-1 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 rounded text-[10px] font-medium"
                          >
                            Reconcile
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setReversalTarget(t);
                            setShowModal(true);
                          }}
                          className="px-2 py-1 bg-stone-100 text-stone-700 hover:bg-stone-200 rounded text-[10px] font-medium inline-flex items-center gap-1"
                        >
                          <RotateCcw className="size-2.5" />
                          Reversal / Adjustment
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reversal / New Transaction Modal */}
      {showModal && (
        <TransactionModal
          reversalTarget={reversalTarget}
          onClose={() => {
            setShowModal(false);
            setReversalTarget(null);
          }}
          onSuccess={() => {
            loadData();
            setActionNotice(
              reversalTarget
                ? `Reversal/Adjustment recorded successfully against ${reversalTarget.transaction_number}.`
                : "New transaction committed to ledger."
            );
            setTimeout(() => setActionNotice(null), 5000);
          }}
        />
      )}
    </div>
  );
}
