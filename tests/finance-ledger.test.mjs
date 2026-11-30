import test from "node:test";
import assert from "node:assert/strict";

import {
  computeFinancialSummary,
  computeCategoryProfitability,
  computeVendorExpenseTrends,
  computeReceivableAging,
  computeScenarioPlanning,
} from "../src/lib/finance/engine.ts";

test("Finance Ledger — Strict separation of Booked Revenue vs Verified Cash Collected", () => {
  const sampleTransactions = [
    {
      id: "tx-1",
      transaction_number: "TX-2026-0001",
      date: "2026-11-20",
      type: "revenue_booked",
      category: "session",
      amount_paise: 4500000, // ₹45,000.00
      verification_status: "verified",
      order_id: "ord-1",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Studio Owner",
      created_at: "2026-11-20T10:00:00Z",
    },
    {
      id: "tx-2",
      transaction_number: "TX-2026-0002",
      date: "2026-11-20",
      type: "payment_verified",
      category: "session",
      amount_paise: 2000000, // ₹20,000.00 advance
      payment_method: "bank_transfer",
      verification_status: "verified",
      order_id: "ord-1",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Studio Owner",
      created_at: "2026-11-20T10:05:00Z",
    },
  ];

  const summary = computeFinancialSummary(sampleTransactions);

  // Revenue booked is ₹45,000
  assert.equal(summary.revenue_booked_paise, 4500000);
  // Verified cash collected is only the ₹20,000 advance
  assert.equal(summary.cash_collected_paise, 2000000);
  // Outstanding receivables is ₹25,000
  assert.equal(summary.outstanding_receivables_paise, 2500000);
  // Revenue is strictly separated from cash collected!
  assert.notEqual(summary.revenue_booked_paise, summary.cash_collected_paise);
});

test("Finance Ledger — Comprehensive COGS, Gross Contribution & Net Profit calculation", () => {
  const transactions = [
    // 1. Revenue: ₹10,000
    {
      id: "tx-rev",
      transaction_number: "TX-1",
      date: "2026-11-22",
      type: "revenue_booked",
      category: "photo_print",
      amount_paise: 1000000, // ₹10,000
      verification_status: "verified",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Owner",
      created_at: "2026-11-22T10:00:00Z",
    },
    // 2. Direct print paper: ₹800
    {
      id: "tx-direct",
      transaction_number: "TX-2",
      date: "2026-11-22",
      type: "direct_print_cost",
      category: "photo_print",
      amount_paise: 80000, // ₹800
      verification_status: "verified",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Lab",
      created_at: "2026-11-22T11:00:00Z",
    },
    // 3. Outsourced framing: ₹2,000
    {
      id: "tx-vendor",
      transaction_number: "TX-3",
      date: "2026-11-22",
      type: "outsourced_vendor_cost",
      category: "vendor_manufacturing",
      amount_paise: 200000, // ₹2,000
      vendor_name: "Local Teak Workshop",
      verification_status: "verified",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Bench",
      created_at: "2026-11-22T12:00:00Z",
    },
    // 4. Packaging & Courier: ₹200
    {
      id: "tx-pack",
      transaction_number: "TX-4",
      date: "2026-11-22",
      type: "packaging_delivery_cost",
      category: "logistics",
      amount_paise: 20000, // ₹200
      verification_status: "verified",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Desk",
      created_at: "2026-11-22T13:00:00Z",
    },
    // 5. Operating rent & power: ₹2,000
    {
      id: "tx-opex",
      transaction_number: "TX-5",
      date: "2026-11-22",
      type: "operating_expense",
      category: "operating",
      amount_paise: 200000, // ₹2,000
      verification_status: "verified",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Owner",
      created_at: "2026-11-22T14:00:00Z",
    },
  ];

  const summary = computeFinancialSummary(transactions);

  // Total COGS = 800 + 2000 + 200 = ₹3,000 (300,000 paise)
  assert.equal(summary.total_cogs_paise, 300000);

  // Gross Contribution = 10,000 - 3,000 = ₹7,000 (700,000 paise)
  assert.equal(summary.gross_contribution_paise, 700000);
  assert.equal(summary.gross_margin_percent, 70.0);

  // Net Operating Profit = 7,000 - 2,000 = ₹5,000 (500,000 paise)
  assert.equal(summary.net_operating_profit_paise, 500000);
  assert.equal(summary.net_margin_percent, 50.0);
});

test("Finance Ledger — Immutable adjustments and reversals without historical tampering", () => {
  const transactions = [
    {
      id: "tx-original-po",
      transaction_number: "TX-2026-0033",
      date: "2026-11-18",
      type: "outsourced_vendor_cost",
      category: "vendor_manufacturing",
      amount_paise: 65000, // ₹650.00
      vendor_name: "Local Teak Workshop",
      verification_status: "verified",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Bench",
      created_at: "2026-11-18T10:00:00Z",
    },
    // Audit Reversal / Adjustment: -₹200 volume rebate
    {
      id: "tx-reversal-adj",
      transaction_number: "ADJ-TX-2026-0033",
      date: "2026-11-19",
      type: "manual_adjustment",
      category: "vendor_manufacturing",
      amount_paise: -20000, // -₹200.00
      reversal_of_id: "tx-original-po",
      is_reversal: false,
      reversal_reason: "Vendor credited ₹200 volume discount",
      verification_status: "verified",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: false, has_missing_link: false },
      created_by: "Studio Owner",
      created_at: "2026-11-19T10:00:00Z",
    },
  ];

  const summary = computeFinancialSummary(transactions);

  // Outsourced costs correctly reflects net after counter-entry: 650 - 200 = ₹450
  assert.equal(summary.outsourced_vendor_costs_paise, 45000);
  // Total transactions logged reflects full immutable audit trail (2 entries)
  assert.equal(summary.total_transactions_count, 2);
});

test("Finance Ledger — Data quality indicators detect missing costs and unverified payments", () => {
  const transactions = [
    {
      id: "tx-flagged-1",
      transaction_number: "TX-FLAG-1",
      date: "2026-11-25",
      type: "revenue_booked",
      category: "photo_print",
      amount_paise: 450000,
      verification_status: "estimated",
      data_quality: { is_estimate: true, has_missing_cost: true, has_unverified_payment: false, has_missing_link: false },
      created_by: "Desk",
      created_at: "2026-11-25T10:00:00Z",
    },
    {
      id: "tx-flagged-2",
      transaction_number: "TX-FLAG-2",
      date: "2026-11-25",
      type: "payment_verified",
      category: "photo_print",
      amount_paise: 200000,
      verification_status: "pending_reconciliation",
      data_quality: { is_estimate: false, has_missing_cost: false, has_unverified_payment: true, has_missing_link: false },
      created_by: "Desk",
      created_at: "2026-11-25T11:00:00Z",
    },
  ];

  const summary = computeFinancialSummary(transactions);

  assert.equal(summary.missing_cost_count, 1);
  assert.equal(summary.unverified_transactions_count, 1);
});

test("Finance Ledger — 2× and 3× growth scenario planning demonstrates operating leverage", () => {
  const baseline = {
    revenue_booked_paise: 10000000, // ₹1,00,000 baseline
    cash_collected_paise: 8000000,
    outstanding_receivables_paise: 2000000,
    refunds_paise: 0,
    direct_print_costs_paise: 1500000,
    outsourced_vendor_costs_paise: 2000000,
    payment_fees_paise: 100000,
    packaging_delivery_costs_paise: 200000,
    total_cogs_paise: 3800000, // 38%
    gross_contribution_paise: 6200000,
    gross_margin_percent: 62.0,
    operating_expenses_paise: 2200000, // 22%
    net_operating_profit_paise: 4000000, // 40% (₹40,000)
    net_margin_percent: 40.0,
    total_orders_count: 20,
    average_order_value_paise: 500000,
    total_transactions_count: 25,
    unverified_transactions_count: 0,
    missing_cost_count: 0,
    unlinked_count: 0,
  };

  const scenarios = computeScenarioPlanning(baseline);

  assert.equal(scenarios.length, 3);
  const [s1, s2, s3] = scenarios;

  // 1x baseline
  assert.equal(s1.projected_revenue_paise, 10000000);
  assert.equal(s1.projected_net_profit_paise, 4000000);

  // 2x growth
  assert.equal(s2.projected_revenue_paise, 20000000);
  // Net profit grows from ₹40,000 to ₹1,00,500 (>2.5x growth!)
  assert.ok(s2.projected_net_profit_paise > 9500000);
  assert.ok(s2.projected_net_margin_percent > s1.projected_net_margin_percent);

  // 3x growth
  assert.equal(s3.projected_revenue_paise, 30000000);
  // Net profit expands >4x
  assert.ok(s3.projected_net_profit_paise > 16000000);
});
