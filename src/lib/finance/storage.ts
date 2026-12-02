import type {
  FinancialCategory,
  LedgerTransaction,
  PaymentMethod,
  TransactionType,
  VerificationStatus,
} from "./types";

const LEDGER_STORAGE_KEY = "rajmoti_financial_ledger_v1";

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined" || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage quota or disabled
  }
}

/**
 * Pre-seeded realistic financial transactions across all Rajmoti studio channels:
 * Sessions, Frames, Acrylics, Albums, Gifts, Vendor POs, Operating Expenses & Adjustments.
 */
export function getSampleLedgerTransactions(): LedgerTransaction[] {
  const day = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const txs: LedgerTransaction[] = [
    // 1. Wedding Package Production (High-ticket)
    {
      id: "tx-wed-01",
      transaction_number: "TX-2026-0801",
      date: day(-15),
      type: "revenue_booked",
      category: "session",
      amount_paise: 4500000, // ₹45,000.00
      verification_status: "verified",
      job_id: "demo-job-9",
      customer_name: "Sanjaybhai Rupapara",
      customer_phone: "9879554433",
      product_name: "Wedding Suite (2 Flush-Mount Albums + Acrylic)",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-15),
    },
    {
      id: "tx-wed-02",
      transaction_number: "TX-2026-0802",
      date: day(-15),
      type: "payment_verified",
      category: "session",
      amount_paise: 2000000, // ₹20,000.00 advance
      payment_method: "bank_transfer",
      bank_reference: "NEFT-SBIN20261115",
      verification_status: "verified",
      job_id: "demo-job-9",
      customer_name: "Sanjaybhai Rupapara",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-15),
    },
    {
      id: "tx-wed-03",
      transaction_number: "TX-2026-0803",
      date: day(-10),
      type: "outsourced_vendor_cost",
      category: "vendor_manufacturing",
      amount_paise: 1600000, // ₹16,000.00 lab fee
      vendor_name: "Ahmedabad Flush-Mount Lab",
      vendor_po_ref: "AMD-WED-4011",
      verification_status: "verified",
      job_id: "demo-job-9",
      product_name: "Wedding Suite Flush Mount Spreads",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-10),
    },

    // 2. Memorial Portrait Frame Order
    {
      id: "tx-mem-01",
      transaction_number: "TX-2026-0804",
      date: day(-3),
      type: "revenue_booked",
      category: "photo_print",
      amount_paise: 280000, // ₹2,800.00
      verification_status: "verified",
      job_id: "demo-job-3",
      customer_name: "Rameshbhai Dave",
      customer_phone: "9426712345",
      product_name: "Memorial Portrait 16×24 Teak Gold Foil",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(-3),
    },
    {
      id: "tx-mem-02",
      transaction_number: "TX-2026-0805",
      date: day(-3),
      type: "payment_verified",
      category: "photo_print",
      amount_paise: 150000, // ₹1,500.00 cash advance
      payment_method: "cash",
      bank_reference: "REGISTER-DRAWER-1",
      verification_status: "verified",
      job_id: "demo-job-3",
      customer_name: "Rameshbhai Dave",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(-3),
    },
    {
      id: "tx-mem-03",
      transaction_number: "TX-2026-0806",
      date: day(-2),
      type: "outsourced_vendor_cost",
      category: "vendor_manufacturing",
      amount_paise: 65000, // ₹650.00
      vendor_name: "Local Teak Workshop",
      vendor_po_ref: "TK-MEM-8841",
      verification_status: "verified",
      job_id: "demo-job-3",
      product_name: "16×24 Handcrafted Teak Moulding with Wire",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Framing & Assembly Bench",
      created_at: day(-2),
    },
    {
      id: "tx-mem-04",
      transaction_number: "TX-2026-0807",
      date: day(-2),
      type: "direct_print_cost",
      category: "photo_print",
      amount_paise: 30000, // ₹300.00 lab paper & chemicals
      verification_status: "verified",
      job_id: "demo-job-3",
      product_name: "16×24 Metallic Gloss Print",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Lab & Printing Operator",
      created_at: day(-2),
    },

    // 3. Baby Photoshoot Session
    {
      id: "tx-baby-01",
      transaction_number: "TX-2026-0808",
      date: day(-4),
      type: "revenue_booked",
      category: "session",
      amount_paise: 350000, // ₹3,500.00
      verification_status: "verified",
      job_id: "demo-job-1",
      customer_name: "Pooja & Jignesh Patel",
      customer_phone: "9825102030",
      product_name: "Baby Milestone Studio Session 12×18",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-4),
    },
    {
      id: "tx-baby-02",
      transaction_number: "TX-2026-0809",
      date: day(-4),
      type: "payment_verified",
      category: "session",
      amount_paise: 150000, // ₹1,500.00 UPI
      payment_method: "upi",
      bank_reference: "UPI/332145678912/Paytm",
      verification_status: "verified",
      job_id: "demo-job-1",
      customer_name: "Pooja & Jignesh Patel",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-4),
    },
    {
      id: "tx-baby-03",
      transaction_number: "TX-2026-0810",
      date: day(-3),
      type: "direct_print_cost",
      category: "photo_print",
      amount_paise: 40000, // ₹400.00 in-house 12x18 print & teak raw
      verification_status: "verified",
      job_id: "demo-job-1",
      product_name: "12×18 Archival Lustre Print & Backer",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Lab Operator",
      created_at: day(-3),
    },

    // 4. Acrylic Wall Art (High margin gift/home decor)
    {
      id: "tx-acr-01",
      transaction_number: "TX-2026-0811",
      date: day(-2),
      type: "revenue_booked",
      category: "gift_store",
      amount_paise: 650000, // ₹6,500.00
      verification_status: "verified",
      job_id: "demo-job-5",
      customer_name: "Anjali & Mehul Vora",
      customer_phone: "9723456789",
      product_name: "Acrylic Wall Art 18×24 Floating Standoff",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-2),
    },
    {
      id: "tx-acr-02",
      transaction_number: "TX-2026-0812",
      date: day(-2),
      type: "payment_verified",
      category: "gift_store",
      amount_paise: 300000, // ₹3,000.00
      payment_method: "upi",
      bank_reference: "UPI/332198765432/GPay",
      verification_status: "verified",
      job_id: "demo-job-5",
      customer_name: "Anjali & Mehul Vora",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-2),
    },
    {
      id: "tx-acr-03",
      transaction_number: "TX-2026-0813",
      date: day(-1),
      type: "outsourced_vendor_cost",
      category: "vendor_manufacturing",
      amount_paise: 220000, // ₹2,200.00
      vendor_name: "Rajkot Acrylic Works",
      vendor_po_ref: "RJ-ACR-9921",
      verification_status: "verified",
      job_id: "demo-job-5",
      product_name: "18×24 5mm HD Cast Acrylic + Polishing",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Lab Operator",
      created_at: day(-1),
    },
    {
      id: "tx-acr-04",
      transaction_number: "TX-2026-0814",
      date: day(-1),
      type: "packaging_delivery_cost",
      category: "logistics",
      amount_paise: 30000, // ₹300.00 foam corner packing & courier
      verification_status: "verified",
      job_id: "demo-job-5",
      product_name: "Reinforced Wooden Crate & Courier to Gondal",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(-1),
    },

    // 5. Personalized Photo Mug (Sublimation gift)
    {
      id: "tx-mug-01",
      transaction_number: "TX-2026-0815",
      date: day(-3),
      type: "revenue_booked",
      category: "gift_store",
      amount_paise: 85000, // ₹850.00
      verification_status: "verified",
      job_id: "demo-job-7",
      customer_name: "Pritesh Gondaliya",
      customer_phone: "9824213579",
      product_name: "Two-Tone Ceramic Mugs (Pair)",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(-3),
    },
    {
      id: "tx-mug-02",
      transaction_number: "TX-2026-0816",
      date: day(-3),
      type: "payment_verified",
      category: "gift_store",
      amount_paise: 85000, // ₹850.00 100% paid
      payment_method: "upi",
      bank_reference: "UPI/332155443322/PhonePe",
      verification_status: "verified",
      job_id: "demo-job-7",
      customer_name: "Pritesh Gondaliya",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(-3),
    },
    {
      id: "tx-mug-03",
      transaction_number: "TX-2026-0817",
      date: day(-2),
      type: "outsourced_vendor_cost",
      category: "vendor_manufacturing",
      amount_paise: 28000, // ₹280.00
      vendor_name: "Gift Sublimation Hub",
      vendor_po_ref: "HUB-MUG-3211",
      verification_status: "verified",
      job_id: "demo-job-7",
      product_name: "Sublimation blanks + print paper",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Lab Operator",
      created_at: day(-2),
    },

    // 6. Vintage Photo Restoration & Rosewood Frame
    {
      id: "tx-rest-01",
      transaction_number: "TX-2026-0818",
      date: day(-2),
      type: "revenue_booked",
      category: "photo_print",
      amount_paise: 140000, // ₹1,400.00
      verification_status: "verified",
      job_id: "demo-job-2",
      customer_name: "Harshadrai Joshi",
      customer_phone: "9898234567",
      product_name: "Restoration & 8×12 Rosewood Frame (2 copies)",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Restoration Specialist",
      created_at: day(-2),
    },
    {
      id: "tx-rest-02",
      transaction_number: "TX-2026-0819",
      date: day(-2),
      type: "payment_verified",
      category: "photo_print",
      amount_paise: 70000, // ₹700.00 advance
      payment_method: "cash",
      bank_reference: "REGISTER-DRAWER-1",
      verification_status: "verified",
      job_id: "demo-job-2",
      customer_name: "Harshadrai Joshi",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(-2),
    },

    // 7. Passport Photos (Walk-in quick turn)
    {
      id: "tx-pass-01",
      transaction_number: "TX-2026-0820",
      date: day(-1),
      type: "revenue_booked",
      category: "photo_print",
      amount_paise: 20000, // ₹200.00
      verification_status: "verified",
      job_id: "demo-job-8",
      customer_name: "Dr. Alok Trivedi",
      customer_phone: "9825633445",
      product_name: "Passport 35×45 mm 8 Copies",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(-1),
    },
    {
      id: "tx-pass-02",
      transaction_number: "TX-2026-0821",
      date: day(-1),
      type: "payment_verified",
      category: "photo_print",
      amount_paise: 20000, // ₹200.00 paid
      payment_method: "cash",
      verification_status: "verified",
      job_id: "demo-job-8",
      customer_name: "Dr. Alok Trivedi",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(-1),
    },

    // 8. Studio Operating Expenses (OPEX)
    {
      id: "tx-opex-01",
      transaction_number: "TX-2026-0822",
      date: day(-10),
      type: "operating_expense",
      category: "operating",
      amount_paise: 1800000, // ₹18,000.00 Studio Monthly Rent Jetpur
      verification_status: "verified",
      product_name: "Jetpur Studio Facility Lease",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-10),
    },
    {
      id: "tx-opex-02",
      transaction_number: "TX-2026-0823",
      date: day(-8),
      type: "operating_expense",
      category: "operating",
      amount_paise: 420000, // ₹4,200.00 Commercial Power (Aircon & Studio Lab)
      verification_status: "verified",
      product_name: "PGVCL Studio Power Bill",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-8),
    },
    {
      id: "tx-opex-03",
      transaction_number: "TX-2026-0824",
      date: day(-5),
      type: "operating_expense",
      category: "operating",
      amount_paise: 150000, // ₹1,500.00 High speed fiber & Cloudflare hosting
      verification_status: "verified",
      product_name: "Fiber Broadband & Cloud Hosting Infrastructure",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-5),
    },

    // 9. Unreconciled / Estimated entry (Demonstrating Data Quality warning)
    {
      id: "tx-unrec-01",
      transaction_number: "TX-2026-0825",
      date: day(0),
      type: "revenue_booked",
      category: "photo_print",
      amount_paise: 450000, // ₹4,500.00
      verification_status: "estimated",
      job_id: "demo-job-4",
      customer_name: "Bhavik Chudasama",
      customer_phone: "9879011223",
      product_name: "Classic Teak Wood 20×30 Frame Centerpiece",
      data_quality: {
        is_estimate: true,
        has_missing_cost: true, // vendor invoice pending
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Desk Staff",
      created_at: day(0),
    },

    // 10. Manual Adjustment & Reversal (Immutable accounting demo)
    {
      id: "tx-adj-01",
      transaction_number: "TX-2026-0826",
      date: day(-1),
      type: "manual_adjustment",
      category: "vendor_manufacturing",
      amount_paise: -20000, // -₹200.00 volume rebate from Teak workshop
      reversal_of_id: "tx-mem-03",
      is_reversal: false,
      reversal_reason: "Vendor credited ₹200 volume discount on teak stock batch",
      verification_status: "verified",
      product_name: "Local Teak Workshop Volume Rebate",
      data_quality: {
        is_estimate: false,
        has_missing_cost: false,
        has_unverified_payment: false,
        has_missing_link: false,
      },
      created_by: "Studio Owner",
      created_at: day(-1),
    },
  ];

  return txs;
}

/**
 * Fetch all ledger transactions from local storage with fallback to seeded samples.
 */
export function fetchLedgerTransactions(): LedgerTransaction[] {
  const cached = readStorage<LedgerTransaction[]>(LEDGER_STORAGE_KEY, []);
  // This prototype ledger is browser-local, NOT authoritative financial data.
  // Never show seeded or cached sample transactions on the production site.
  if (!import.meta.env.DEV) return [];
  return cached.filter((tx) => !tx.id.startsWith("demo-") && !tx.job_id?.startsWith("demo-"));
}

/**
 * Saves transactions to local storage.
 */
function assertLocalFinancialDemo(): void {
  if (!import.meta.env.DEV) {
    throw new Error("Financial changes are disabled until the authenticated server-side ledger is connected. Browser storage is not a source of truth.");
  }
}

/** Local test-mode only. Not a financial ledger or confirmed transaction. */
export function saveLedgerTransactions(txs: LedgerTransaction[]): void {
  assertLocalFinancialDemo();
  writeStorage(LEDGER_STORAGE_KEY, txs);
}

/**
 * Adds a new transaction to the immutable ledger.
 */
export function addLedgerTransaction(
  tx: Omit<LedgerTransaction, "id" | "transaction_number" | "created_at">,
): LedgerTransaction {
  const current = fetchLedgerTransactions();
  const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const count = current.length + 1;
  const transaction_number = `TX-2026-${String(count).padStart(4, "0")}`;

  const record: LedgerTransaction = {
    ...tx,
    id,
    transaction_number,
    created_at: new Date().toISOString(),
  };

  const updated = [record, ...current];
  saveLedgerTransactions(updated);
  return record;
}

/**
 * Executes an explicit reversal or adjustment of an existing transaction.
 * Never mutates original transaction amounts directly!
 */
export function recordLedgerAdjustment(
  originalTxId: string,
  reversalReason: string,
  reversalAmountPaise: number,
  actor = "Studio Owner",
): LedgerTransaction {
  const current = fetchLedgerTransactions();
  const original = current.find((t) => t.id === originalTxId);
  if (!original) {
    throw new Error(`Transaction ${originalTxId} not found in ledger.`);
  }

  const id = `tx-rev-${Date.now()}`;
  const transaction_number = `ADJ-${original.transaction_number}`;

  const reversalTx: LedgerTransaction = {
    id,
    transaction_number,
    date: new Date().toISOString().slice(0, 10),
    type: "manual_adjustment",
    category: original.category,
    amount_paise: -Math.abs(reversalAmountPaise), // counter entry
    verification_status: "verified",
    order_id: original.order_id,
    job_id: original.job_id,
    customer_id: original.customer_id,
    customer_name: original.customer_name,
    product_name: `Adjustment / Reversal of ${original.transaction_number}`,
    reversal_of_id: original.id,
    is_reversal: true,
    reversal_reason: reversalReason,
    data_quality: {
      is_estimate: false,
      has_missing_cost: false,
      has_unverified_payment: false,
      has_missing_link: false,
    },
    created_by: actor,
    created_at: new Date().toISOString(),
  };

  const updated = [reversalTx, ...current];
  saveLedgerTransactions(updated);
  return reversalTx;
}

/**
 * Reconciles a pending payment or cost against bank statement or physical voucher.
 */
export function reconcileLedgerTransaction(
  txId: string,
  bankRef: string,
  actor = "Studio Owner",
): LedgerTransaction {
  const current = fetchLedgerTransactions();
  const index = current.findIndex((t) => t.id === txId);
  if (index === -1) {
    throw new Error(`Transaction ${txId} not found in ledger.`);
  }

  const tx = current[index];
  const updatedTx: LedgerTransaction = {
    ...tx,
    verification_status: "verified",
    bank_reference: bankRef,
    data_quality: {
      ...tx.data_quality,
      is_estimate: false,
      has_unverified_payment: false,
    },
    updated_at: new Date().toISOString(),
  };

  current[index] = updatedTx;
  saveLedgerTransactions(current);
  return updatedTx;
}
