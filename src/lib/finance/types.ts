export type TransactionType =
  | "revenue_booked"
  | "payment_verified"
  | "refund_issued"
  | "direct_print_cost"
  | "outsourced_vendor_cost"
  | "payment_fee"
  | "packaging_delivery_cost"
  | "operating_expense"
  | "manual_adjustment";

export type FinancialCategory =
  | "session"
  | "photo_print"
  | "gift_store"
  | "vendor_manufacturing"
  | "logistics"
  | "operating"
  | "adjustment";

export type PaymentMethod =
  | "cash"
  | "upi"
  | "card"
  | "bank_transfer"
  | "unspecified";

export type VerificationStatus =
  | "verified"
  | "estimated"
  | "pending_reconciliation";

export interface LedgerTransaction {
  id: string;
  transaction_number: string; // e.g. "TX-2026-0101"
  date: string; // YYYY-MM-DD
  type: TransactionType;
  category: FinancialCategory;
  /**
   * Amount in integer paise (₹1.00 = 100 paise) to avoid floating-point math issues.
   */
  amount_paise: number;
  payment_method?: PaymentMethod;
  verification_status: VerificationStatus;
  order_id?: string | null;
  job_id?: string | null;
  customer_id?: string | null;
  customer_name?: string;
  customer_phone?: string;
  product_name?: string;
  vendor_name?: string;
  vendor_po_ref?: string;
  bank_reference?: string; // UTR or receipt number
  notes?: string;
  reversal_of_id?: string | null; // ID of original transaction if this is an adjustment
  is_reversal?: boolean;
  reversal_reason?: string;
  data_quality: {
    is_estimate: boolean;
    has_missing_cost: boolean;
    has_unverified_payment: boolean;
    has_missing_link: boolean;
  };
  created_by: string;
  created_at: string;
  updated_at?: string;
}

export interface FinancialSummary {
  revenue_booked_paise: number;
  cash_collected_paise: number; // verified payments received minus refunds
  outstanding_receivables_paise: number;
  refunds_paise: number;

  // COGS Breakdown
  direct_print_costs_paise: number;
  outsourced_vendor_costs_paise: number;
  payment_fees_paise: number;
  packaging_delivery_costs_paise: number;
  total_cogs_paise: number;

  // Margins
  gross_contribution_paise: number;
  gross_margin_percent: number;

  // Operating Expenses & Net
  operating_expenses_paise: number;
  net_operating_profit_paise: number;
  net_margin_percent: number;

  // Order Counts
  total_orders_count: number;
  average_order_value_paise: number;

  // Data Quality Metrics
  total_transactions_count: number;
  unverified_transactions_count: number;
  missing_cost_count: number;
  unlinked_count: number;
}

export interface CategoryProfitability {
  category: string;
  display_name: string;
  orders_count: number;
  revenue_paise: number;
  cogs_paise: number;
  contribution_paise: number;
  margin_percent: number;
  average_order_value_paise: number;
}

export interface VendorExpenseTrend {
  vendor_name: string;
  po_count: number;
  total_spend_paise: number;
  settled_paise: number;
  outstanding_vendor_payable_paise: number;
}

export interface ReceivableAgingGroup {
  bucket: "0-7 days" | "8-30 days" | "30+ days";
  count: number;
  amount_paise: number;
  orders: Array<{
    job_id: string;
    job_number: string;
    customer_name: string;
    phone: string;
    due_date: string;
    balance_paise: number;
    days_overdue: number;
  }>;
}

export interface ScenarioPlanModel {
  target_multiplier: number; // e.g. 1 (baseline), 2 (2x), 3 (3x)
  projected_revenue_paise: number;
  variable_cogs_paise: number;
  fixed_operating_paise: number;
  projected_gross_contribution_paise: number;
  projected_net_profit_paise: number;
  projected_net_margin_percent: number;
  daily_order_velocity_required: number;
  key_assumptions: string[];
}
