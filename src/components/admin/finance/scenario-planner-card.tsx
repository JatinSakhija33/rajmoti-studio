import { useState } from "react";
import {
  TrendingUp,
  Scale,
  Zap,
  ArrowUpRight,
  ShieldCheck,
  CheckCircle2,
  DollarSign,
  AlertCircle,
  Truck,
  Users,
} from "lucide-react";
import type { FinancialSummary, ScenarioPlanModel } from "@/lib/finance";
import { computeScenarioPlanning } from "@/lib/finance";

interface ScenarioPlannerCardProps {
  summary: FinancialSummary;
}

export function ScenarioPlannerCard({ summary }: ScenarioPlannerCardProps) {
  const scenarios = computeScenarioPlanning(summary);
  const [selectedMultiplier, setSelectedMultiplier] = useState<number>(2);

  const active = scenarios.find((s) => s.target_multiplier === selectedMultiplier) || scenarios[1];
  const baseline = scenarios[0];

  const profitGrowth = active.projected_net_profit_paise / Math.max(1, baseline.projected_net_profit_paise);

  return (
    <div className="bg-white border border-onyx/10 shadow-sm p-5 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-stone-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-emerald-100 text-emerald-800 rounded">
              <TrendingUp className="size-4" />
            </span>
            <h3 className="font-serif text-lg font-semibold text-onyx">
              2× and 3× Revenue Scenario Planning & Capacity Engine
            </h3>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Model how fixed studio overhead absorption and procurement discounts expand net profit exponentially as volume scales.
          </p>
        </div>

        {/* Tab Multiplier Switcher */}
        <div className="flex rounded border border-stone-200 overflow-hidden text-xs bg-stone-50 self-start">
          {scenarios.map((s) => (
            <button
              key={s.target_multiplier}
              type="button"
              onClick={() => setSelectedMultiplier(s.target_multiplier)}
              className={`px-4 py-2 font-medium transition-colors ${
                selectedMultiplier === s.target_multiplier
                  ? "bg-onyx text-cream"
                  : "text-stone-700 hover:bg-stone-200"
              }`}
            >
              {s.target_multiplier === 1 ? "1× Baseline" : `${s.target_multiplier}× Growth`}
            </button>
          ))}
        </div>
      </div>

      <p role="note" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
        Scenario projections only — not verified revenue, vendor costs, or guaranteed profit. When the live finance ledger is unavailable, the model assumes a ₹90,000 monthly revenue baseline with illustrative cost ratios.
      </p>
      {/* Comparison Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Metric 1: Projected Revenue */}
        <div className="p-4 bg-stone-50 border border-stone-200 rounded">
          <span className="text-[11px] font-medium text-stone-500 uppercase tracking-wider block mb-1">
            Projected Monthly Revenue
          </span>
          <p className="font-serif text-2xl font-semibold text-onyx">
            ₹{(active.projected_revenue_paise / 100).toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] text-stone-600 mt-1 flex items-center gap-1 font-mono">
            <ArrowUpRight className="size-3 text-emerald-600" />
            {active.target_multiplier}× scale over baseline
          </p>
        </div>

        {/* Metric 2: Variable COGS */}
        <div className="p-4 bg-stone-50 border border-stone-200 rounded">
          <span className="text-[11px] font-medium text-stone-500 uppercase tracking-wider block mb-1">
            Variable Product & Vendor COGS
          </span>
          <p className="font-serif text-2xl font-semibold text-stone-900">
            ₹{(active.variable_cogs_paise / 100).toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] text-stone-600 mt-1 font-mono">
            {((active.variable_cogs_paise / active.projected_revenue_paise) * 100).toFixed(1)}% of revenue
          </p>
        </div>

        {/* Metric 3: Fixed Overhead */}
        <div className="p-4 bg-stone-50 border border-stone-200 rounded">
          <span className="text-[11px] font-medium text-stone-500 uppercase tracking-wider block mb-1">
            Fixed Studio Overhead (OPEX)
          </span>
          <p className="font-serif text-2xl font-semibold text-stone-900">
            ₹{(active.fixed_operating_paise / 100).toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] text-emerald-700 mt-1 font-mono">
            Fixed cost ratio drops to {((active.fixed_operating_paise / active.projected_revenue_paise) * 100).toFixed(1)}%
          </p>
        </div>

        {/* Metric 4: Projected Net Operating Profit */}
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded">
          <span className="text-[11px] font-medium text-emerald-900 uppercase tracking-wider block mb-1">
            Projected Net Operating Profit
          </span>
          <p className="font-serif text-2xl font-bold text-emerald-950">
            ₹{(active.projected_net_profit_paise / 100).toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] text-emerald-800 mt-1 font-semibold flex items-center gap-1">
            <Zap className="size-3 text-emerald-600" />
            {profitGrowth.toFixed(1)}× Net Profit Expansion! ({active.projected_net_margin_percent}% margin)
          </p>
        </div>
      </div>

      {/* Operational Capacity & Logistics Enablers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        <div className="border border-stone-200 p-4 rounded bg-stone-50/50 space-y-2">
          <span className="text-xs font-semibold text-onyx uppercase tracking-wider flex items-center gap-1.5">
            <Scale className="size-3.5 text-gold-dark" />
            Operating Leverage & Financial Mechanics
          </span>
          <p className="text-xs text-stone-700 leading-relaxed">
            Revenue expands from ₹{(baseline.projected_revenue_paise / 100).toLocaleString("en-IN")} to ₹{(active.projected_revenue_paise / 100).toLocaleString("en-IN")}. Because studio facility rent (Jetpur counter) and core infrastructure are fixed, every additional order drops higher margin directly to the bottom line, expanding net margin from {baseline.projected_net_margin_percent}% to {active.projected_net_margin_percent}%.
          </p>
          <div className="pt-2 border-t border-stone-200 flex items-center justify-between text-xs font-mono">
            <span className="text-muted-foreground">Required Order Velocity:</span>
            <span className="font-semibold text-onyx">{active.daily_order_velocity_required} completed orders / day</span>
          </div>
        </div>

        <div className="border border-stone-200 p-4 rounded bg-stone-50/50 space-y-2">
          <span className="text-xs font-semibold text-onyx uppercase tracking-wider flex items-center gap-1.5">
            <Truck className="size-3.5 text-blue-600" />
            Key Strategic Assumptions & Capacity Upgrades
          </span>
          <ul className="space-y-1.5 text-xs text-stone-700">
            {active.key_assumptions.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
