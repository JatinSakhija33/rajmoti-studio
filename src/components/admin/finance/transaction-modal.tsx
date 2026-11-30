import { useState } from "react";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Plus,
  DollarSign,
  ShieldAlert,
} from "lucide-react";
import type {
  FinancialCategory,
  LedgerTransaction,
  PaymentMethod,
  TransactionType,
  VerificationStatus,
} from "@/lib/finance";
import {
  addLedgerTransaction,
  recordLedgerAdjustment,
  reconcileLedgerTransaction,
} from "@/lib/finance";

interface TransactionModalProps {
  onClose: () => void;
  onSuccess: () => void;
  reversalTarget?: LedgerTransaction | null;
}

export function TransactionModal({
  onClose,
  onSuccess,
  reversalTarget,
}: TransactionModalProps) {
  const isReversalMode = !!reversalTarget;

  // Form State
  const [type, setType] = useState<TransactionType>(
    reversalTarget ? "manual_adjustment" : "revenue_booked"
  );
  const [category, setCategory] = useState<FinancialCategory>(
    reversalTarget?.category || "photo_print"
  );
  const [amountRupees, setAmountRupees] = useState<string>(
    reversalTarget ? String(Math.abs(reversalTarget.amount_paise) / 100) : ""
  );
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>("verified");
  const [customerName, setCustomerName] = useState(reversalTarget?.customer_name || "");
  const [productName, setProductName] = useState(reversalTarget?.product_name || "");
  const [vendorName, setVendorName] = useState(reversalTarget?.vendor_name || "");
  const [bankReference, setBankReference] = useState(reversalTarget?.bank_reference || "");
  const [reversalReason, setReversalReason] = useState("");
  const [actorName, setActorName] = useState("Studio Owner");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rupees = parseFloat(amountRupees);
    if (isNaN(rupees) || rupees <= 0) {
      alert("Please enter a positive numeric amount in Rupees.");
      return;
    }

    const amountPaise = Math.round(rupees * 100);

    setSubmitting(true);
    try {
      if (isReversalMode && reversalTarget) {
        if (!reversalReason.trim()) {
          alert("Audit rule: You must specify an explicit reason for this adjustment/reversal.");
          setSubmitting(false);
          return;
        }

        recordLedgerAdjustment(
          reversalTarget.id,
          reversalReason.trim(),
          amountPaise,
          actorName
        );
      } else {
        addLedgerTransaction({
          date,
          type,
          category,
          amount_paise: amountPaise,
          payment_method: type === "payment_verified" ? paymentMethod : undefined,
          verification_status: verificationStatus,
          customer_name: customerName || undefined,
          product_name: productName || undefined,
          vendor_name: vendorName || undefined,
          bank_reference: bankReference || undefined,
          notes,
          data_quality: {
            is_estimate: verificationStatus === "estimated",
            has_missing_cost: false,
            has_unverified_payment: verificationStatus !== "verified" && type === "payment_verified",
            has_missing_link: !customerName && !vendorName,
          },
          created_by: actorName,
        });
      }

      onSuccess();
      onClose();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to record transaction.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-onyx/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-cream border border-onyx/20 shadow-2xl w-full max-w-lg my-auto rounded-none overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-onyx text-cream flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 bg-gold text-onyx rounded">
              {isReversalMode ? <RotateCcw className="size-4" /> : <Plus className="size-4" />}
            </span>
            <div>
              <h3 className="font-serif text-base font-semibold">
                {isReversalMode
                  ? `Manual Reversal & Adjustment: ${reversalTarget.transaction_number}`
                  : "Record Ledger Transaction"}
              </h3>
              <p className="text-[11px] text-cream/70 mt-0.5">
                {isReversalMode
                  ? "Audit rule: Historical ledger entries are never mutated. This writes an offsetting counter-entry."
                  : "All studio revenue, payments, costs & expenses must pass through the ledger."}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-cream/70 hover:text-white p-1 hover:bg-white/10 rounded transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {isReversalMode && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded text-amber-950 space-y-1">
              <span className="font-semibold block flex items-center gap-1.5 text-[11px]">
                <ShieldAlert className="size-3.5 text-amber-700" />
                Offsetting Transaction Target
              </span>
              <p className="text-[11px]">
                Target: <strong>{reversalTarget.transaction_number}</strong> ({reversalTarget.type}) · Current Amount: ₹{(Math.abs(reversalTarget.amount_paise) / 100).toLocaleString("en-IN")}
              </p>
            </div>
          )}

          {!isReversalMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-stone-600 mb-1">Transaction Type</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
                >
                  <option value="revenue_booked">Revenue Booked (Invoice/Order)</option>
                  <option value="payment_verified">Payment Received (Cash/UPI)</option>
                  <option value="refund_issued">Refund Issued</option>
                  <option value="direct_print_cost">Direct Print / Paper Cost</option>
                  <option value="outsourced_vendor_cost">Outsourced Manufacturing (Vendor)</option>
                  <option value="payment_fee">Payment Processing Fee</option>
                  <option value="packaging_delivery_cost">Packaging & Delivery</option>
                  <option value="operating_expense">Operating Expense (Rent/Power)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-stone-600 mb-1">Financial Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
                >
                  <option value="session">Studio Photoshoot Session</option>
                  <option value="photo_print">Photo & Frame Orders</option>
                  <option value="gift_store">Personalized Gifts</option>
                  <option value="vendor_manufacturing">Vendor Production</option>
                  <option value="logistics">Packaging & Courier</option>
                  <option value="operating">Operating Overhead</option>
                </select>
              </div>
            </div>
          )}

          {/* Amount & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Amount (₹ INR)
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="e.g. 1500"
                className="w-full px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">Date</label>
              <input
                required
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
              />
            </div>
          </div>

          {/* Verification Status & Payment Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
              >
                <option value="cash">Cash (Studio Counter Drawer)</option>
                <option value="upi">Direct UPI (Bank Verified)</option>
                <option value="card">Card / POS</option>
                <option value="bank_transfer">Bank Transfer / NEFT</option>
                <option value="unspecified">Unspecified / Credit</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">Verification Status</label>
              <select
                value={verificationStatus}
                onChange={(e) => setVerificationStatus(e.target.value as any)}
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded focus:border-gold outline-none bg-white"
              >
                <option value="verified">Verified (Bank Statement / Cash Counted)</option>
                <option value="pending_reconciliation">Pending Reconciliation</option>
                <option value="estimated">Estimated Quote</option>
              </select>
            </div>
          </div>

          {/* Customer / Product / Vendor Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Customer Name (Optional)
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Rameshbhai Dave"
                className="w-full px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Product or Service
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. 16×24 Teak Frame"
                className="w-full px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
              />
            </div>
          </div>

          {/* Vendor Name & UTR */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Vendor / Workshop Name
              </label>
              <input
                type="text"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="e.g. Local Teak Workshop"
                className="w-full px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Bank UTR / Cash Voucher Ref
              </label>
              <input
                type="text"
                value={bankReference}
                onChange={(e) => setBankReference(e.target.value)}
                placeholder="e.g. UTR / Receipt Ref"
                className="w-full px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none font-mono"
              />
            </div>
          </div>

          {/* Audit Reversal Reason (Mandatory if reversal) */}
          {isReversalMode && (
            <div>
              <label className="block text-[11px] font-bold text-amber-900 mb-1">
                Audit Reason for Reversal / Adjustment *
              </label>
              <textarea
                required
                rows={2}
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                placeholder="e.g. Vendor volume discount rebate, customer returned damaged glass, billing reclassification..."
                className="w-full p-2 border border-amber-300 rounded focus:border-gold outline-none bg-amber-50/50"
              />
            </div>
          )}

          {/* Author Name */}
          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">
              Author / Recording Admin
            </label>
            <input
              required
              type="text"
              value={actorName}
              onChange={(e) => setActorName(e.target.value)}
              className="w-full px-3 py-1.5 border border-stone-300 rounded focus:border-gold outline-none"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-stone-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-stone-300 text-stone-700 text-xs font-medium hover:bg-stone-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-onyx text-cream text-xs font-medium tracking-wide hover:bg-gold-dark hover:text-white transition-colors flex items-center gap-1.5"
            >
              <CheckCircle2 className="size-4" />
              {submitting ? "Writing to Ledger..." : isReversalMode ? "Commit Offset Adjustment" : "Record in Ledger"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
