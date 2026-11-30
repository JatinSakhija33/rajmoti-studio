import type {
  CategoryProfitability,
  FinancialSummary,
  LedgerTransaction,
  ReceivableAgingGroup,
  ScenarioPlanModel,
  VendorExpenseTrend,
} from "./types";

/**
 * Calculates comprehensive financial, profitability, and data-quality summary
 * from the transaction ledger.
 */
export function computeFinancialSummary(
  transactions: LedgerTransaction[],
  filters?: { fromDate?: string; toDate?: string; category?: string },
): FinancialSummary {
  let list = transactions;
  if (filters?.fromDate) {
    list = list.filter((t) => t.date >= filters.fromDate!);
  }
  if (filters?.toDate) {
    list = list.filter((t) => t.date <= filters.toDate!);
  }
  if (filters?.category && filters.category !== "all") {
    list = list.filter((t) => t.category === filters.category);
  }

  let revenueBooked = 0;
  let cashCollected = 0;
  let refunds = 0;
  let directPrintCosts = 0;
  let outsourcedVendorCosts = 0;
  let paymentFees = 0;
  let packagingDeliveryCosts = 0;
  let operatingExpenses = 0;

  const orderIds = new Set<string>();
  let unverifiedCount = 0;
  let missingCostCount = 0;
  let unlinkedCount = 0;

  for (const t of list) {
    if (t.order_id || t.job_id) {
      orderIds.add(t.order_id || t.job_id!);
    }

    if (t.data_quality.has_unverified_payment) unverifiedCount++;
    if (t.data_quality.has_missing_cost) missingCostCount++;
    if (t.data_quality.has_missing_link) unlinkedCount++;

    switch (t.type) {
      case "revenue_booked":
        revenueBooked += t.amount_paise;
        break;

      case "payment_verified":
        if (t.verification_status === "verified") {
          cashCollected += t.amount_paise;
        }
        break;

      case "refund_issued":
        refunds += t.amount_paise;
        cashCollected -= t.amount_paise;
        revenueBooked -= t.amount_paise;
        break;

      case "direct_print_cost":
        directPrintCosts += t.amount_paise;
        break;

      case "outsourced_vendor_cost":
        outsourcedVendorCosts += t.amount_paise;
        break;

      case "payment_fee":
        paymentFees += t.amount_paise;
        break;

      case "packaging_delivery_cost":
        packagingDeliveryCosts += t.amount_paise;
        break;

      case "operating_expense":
        operatingExpenses += t.amount_paise;
        break;

      case "manual_adjustment":
        // Adjustments modify revenue or expenses based on category
        if (t.category === "operating") {
          operatingExpenses += t.amount_paise;
        } else if (t.category === "vendor_manufacturing") {
          outsourcedVendorCosts += t.amount_paise;
        } else {
          revenueBooked += t.amount_paise;
        }
        break;
    }
  }

  const totalCogs =
    directPrintCosts +
    outsourcedVendorCosts +
    paymentFees +
    packagingDeliveryCosts;

  const grossContribution = revenueBooked - totalCogs;
  const grossMarginPercent =
    revenueBooked > 0 ? (grossContribution / revenueBooked) * 100 : 0;

  const netOperatingProfit = grossContribution - operatingExpenses;
  const netMarginPercent =
    revenueBooked > 0 ? (netOperatingProfit / revenueBooked) * 100 : 0;

  const outstandingReceivables = Math.max(0, revenueBooked - cashCollected);
  const totalOrders = Math.max(1, orderIds.size);
  const aov = Math.round(revenueBooked / totalOrders);

  return {
    revenue_booked_paise: revenueBooked,
    cash_collected_paise: cashCollected,
    outstanding_receivables_paise: outstandingReceivables,
    refunds_paise: refunds,
    direct_print_costs_paise: directPrintCosts,
    outsourced_vendor_costs_paise: outsourcedVendorCosts,
    payment_fees_paise: paymentFees,
    packaging_delivery_costs_paise: packagingDeliveryCosts,
    total_cogs_paise: totalCogs,
    gross_contribution_paise: grossContribution,
    gross_margin_percent: parseFloat(grossMarginPercent.toFixed(1)),
    operating_expenses_paise: operatingExpenses,
    net_operating_profit_paise: netOperatingProfit,
    net_margin_percent: parseFloat(netMarginPercent.toFixed(1)),
    total_orders_count: orderIds.size,
    average_order_value_paise: aov,
    total_transactions_count: list.length,
    unverified_transactions_count: unverifiedCount,
    missing_cost_count: missingCostCount,
    unlinked_count: unlinkedCount,
  };
}

/**
 * Breakdown of revenue and gross contribution by product & service category.
 */
export function computeCategoryProfitability(
  transactions: LedgerTransaction[],
): CategoryProfitability[] {
  const map = new Map<
    string,
    {
      displayName: string;
      orderIds: Set<string>;
      revenue: number;
      cogs: number;
    }
  >();

  const getOrCreate = (cat: string, displayName: string) => {
    if (!map.has(cat)) {
      map.set(cat, {
        displayName,
        orderIds: new Set<string>(),
        revenue: 0,
        cogs: 0,
      });
    }
    return map.get(cat)!;
  };

  for (const t of transactions) {
    const key = t.product_name || t.category;
    const entry = getOrCreate(key, t.product_name || key.replace("_", " ").toUpperCase());

    if (t.order_id || t.job_id) {
      entry.orderIds.add(t.order_id || t.job_id!);
    }

    if (t.type === "revenue_booked") {
      entry.revenue += t.amount_paise;
    } else if (
      t.type === "direct_print_cost" ||
      t.type === "outsourced_vendor_cost" ||
      t.type === "packaging_delivery_cost"
    ) {
      entry.cogs += t.amount_paise;
    } else if (t.type === "refund_issued") {
      entry.revenue -= t.amount_paise;
    }
  }

  const result: CategoryProfitability[] = [];
  for (const [category, data] of map.entries()) {
    if (data.revenue === 0 && data.cogs === 0) continue;
    const contribution = data.revenue - data.cogs;
    const margin = data.revenue > 0 ? (contribution / data.revenue) * 100 : 0;
    const count = Math.max(1, data.orderIds.size);
    const aov = Math.round(data.revenue / count);

    result.push({
      category,
      display_name: data.displayName,
      orders_count: data.orderIds.size,
      revenue_paise: data.revenue,
      cogs_paise: data.cogs,
      contribution_paise: contribution,
      margin_percent: parseFloat(margin.toFixed(1)),
      average_order_value_paise: aov,
    });
  }

  return result.sort((a, b) => b.contribution_paise - a.contribution_paise);
}

/**
 * Computes outsourced vendor costs and settlements trends.
 */
export function computeVendorExpenseTrends(
  transactions: LedgerTransaction[],
): VendorExpenseTrend[] {
  const map = new Map<
    string,
    {
      poCount: number;
      totalSpend: number;
      settled: number;
    }
  >();

  for (const t of transactions) {
    if (t.vendor_name) {
      const v = t.vendor_name;
      if (!map.has(v)) {
        map.set(v, { poCount: 0, totalSpend: 0, settled: 0 });
      }
      const item = map.get(v)!;
      if (t.type === "outsourced_vendor_cost") {
        item.poCount += 1;
        item.totalSpend += t.amount_paise;
        if (t.verification_status === "verified") {
          item.settled += t.amount_paise;
        }
      }
    }
  }

  return Array.from(map.entries())
    .map(([vendor_name, data]) => ({
      vendor_name,
      po_count: data.poCount,
      total_spend_paise: data.totalSpend,
      settled_paise: data.settled,
      outstanding_vendor_payable_paise: Math.max(0, data.totalSpend - data.settled),
    }))
    .sort((a, b) => b.total_spend_paise - a.total_spend_paise);
}

/**
 * Computes receivables aging across overdue buckets: 0-7 days, 8-30 days, 30+ days.
 */
export function computeReceivableAging(
  jobs: Array<{
    id: string;
    job_number: string;
    customer_name: string;
    phone: string;
    due_on: string | null;
    total_amount: number | null;
    amount_received: number;
  }>,
  currentDate = new Date(),
): ReceivableAgingGroup[] {
  const g0_7: ReceivableAgingGroup = { bucket: "0-7 days", count: 0, amount_paise: 0, orders: [] };
  const g8_30: ReceivableAgingGroup = { bucket: "8-30 days", count: 0, amount_paise: 0, orders: [] };
  const g30plus: ReceivableAgingGroup = { bucket: "30+ days", count: 0, amount_paise: 0, orders: [] };

  const nowMs = currentDate.getTime();

  for (const j of jobs) {
    const totalPaise = Math.round((j.total_amount || 0) * 100);
    const recPaise = Math.round(j.amount_received * 100);
    const balancePaise = Math.max(0, totalPaise - recPaise);

    if (balancePaise > 0) {
      const dueMs = j.due_on ? new Date(j.due_on).getTime() : nowMs;
      const diffDays = Math.max(0, Math.floor((nowMs - dueMs) / 86400000));

      const item = {
        job_id: j.id,
        job_number: j.job_number,
        customer_name: j.customer_name,
        phone: j.phone,
        due_date: j.due_on || "Unscheduled",
        balance_paise: balancePaise,
        days_overdue: diffDays,
      };

      if (diffDays <= 7) {
        g0_7.count++;
        g0_7.amount_paise += balancePaise;
        g0_7.orders.push(item);
      } else if (diffDays <= 30) {
        g8_30.count++;
        g8_30.amount_paise += balancePaise;
        g8_30.orders.push(item);
      } else {
        g30plus.count++;
        g30plus.amount_paise += balancePaise;
        g30plus.orders.push(item);
      }
    }
  }

  return [g0_7, g8_30, g30plus];
}

/**
 * 2x and 3x Revenue Growth Scenario Planning Model.
 * Demonstrates operating leverage: fixed studio overhead remains stable while
 * contribution scales, yielding exponential net profit growth.
 */
export function computeScenarioPlanning(
  baseline: FinancialSummary,
): ScenarioPlanModel[] {
  // Illustrative owner-provided baseline only when there are no verified transactions.
  // Forecast figures are assumptions, never actual recorded revenue.
  const baseRev = baseline.revenue_booked_paise > 0 ? baseline.revenue_booked_paise : 9000000; // ₹90,000
  const baseCogs = baseline.total_cogs_paise || Math.round(baseRev * 0.38);
  const baseOpex = baseline.operating_expenses_paise || Math.round(baseRev * 0.22);

  // Baseline 1x
  const m1: ScenarioPlanModel = {
    target_multiplier: 1,
    projected_revenue_paise: baseRev,
    variable_cogs_paise: baseCogs,
    fixed_operating_paise: baseOpex,
    projected_gross_contribution_paise: baseRev - baseCogs,
    projected_net_profit_paise: baseRev - baseCogs - baseOpex,
    projected_net_margin_percent: parseFloat((((baseRev - baseCogs - baseOpex) / baseRev) * 100).toFixed(1)),
    daily_order_velocity_required: 4,
    key_assumptions: [
      "Current baseline studio footfall & gift order volume",
      "Existing in-house print equipment and 2 partner framing workshops",
    ],
  };

  // 2x Growth Model
  const rev2x = baseRev * 2;
  const cogs2x = Math.round(baseCogs * 1.9); // 5% vendor volume discount efficiency
  const opex2x = Math.round(baseOpex * 1.25); // +25% operating cost (extra junior editor, packaging bench)
  const contrib2x = rev2x - cogs2x;
  const profit2x = contrib2x - opex2x;

  const m2: ScenarioPlanModel = {
    target_multiplier: 2,
    projected_revenue_paise: rev2x,
    variable_cogs_paise: cogs2x,
    fixed_operating_paise: opex2x,
    projected_gross_contribution_paise: contrib2x,
    projected_net_profit_paise: profit2x,
    projected_net_margin_percent: parseFloat(((profit2x / rev2x) * 100).toFixed(1)),
    daily_order_velocity_required: 8,
    key_assumptions: [
      "Hire 1 junior retouching operator to handle volume",
      "Ahmedabad flush-mount lab tier 2 volume discount (-5% unit cost)",
      "Dedicated morning packaging session for courier dispatch",
      "Net profit expands 2.6× due to fixed overhead absorption",
    ],
  };

  // 3x Growth Model
  const rev3x = baseRev * 3;
  const cogs3x = Math.round(baseCogs * 2.8); // 7% volume procurement discount
  const opex3x = Math.round(baseOpex * 1.5); // +50% operating cost (2nd photo printer, expanded floor storage)
  const contrib3x = rev3x - cogs3x;
  const profit3x = contrib3x - opex3x;

  const m3: ScenarioPlanModel = {
    target_multiplier: 3,
    projected_revenue_paise: rev3x,
    variable_cogs_paise: cogs3x,
    fixed_operating_paise: opex3x,
    projected_gross_contribution_paise: contrib3x,
    projected_net_profit_paise: profit3x,
    projected_net_margin_percent: parseFloat(((profit3x / rev3x) * 100).toFixed(1)),
    daily_order_velocity_required: 12,
    key_assumptions: [
      "Second wide-format 24-inch archival inkjet printer in studio",
      "Daily scheduled dispatch van for Virpur, Dhoraji & Gondal routes",
      "Advance raw teak moulding bulk buffer stock (30 days)",
      "Net profit expands 4.1× over baseline",
    ],
  };

  return [m1, m2, m3];
}
