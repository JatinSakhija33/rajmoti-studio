import { supabase } from "@/integrations/supabase/client";
import {
  writeJob,
  fetchStudioJobs,
  emptyJob,
  JOB_TEMPLATES,
  type StudioJob,
} from "../studio-jobs";
import type {
  EntityMatch,
  ParsedSmartNote,
  SmartNoteProvenance,
  SmartNoteRecord,
  SmartNoteStatus,
} from "./types";
import { computeSha256 } from "./normalizer";
import { parseSmartNote } from "./parser";
import { matchSmartNoteEntities } from "./matcher";

const SMART_NOTES_STORAGE_KEY = "rajmoti_smart_notes_v1";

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
    // quota exceeded or disabled
  }
}

/**
 * Default sample smart notes demonstrating multilingual, shorthand, and OCR processing.
 */
export function getSampleSmartNotes(): SmartNoteRecord[] {
  const day = (offset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const sample1Text = `સ્વ. સાવિત્રીબેન રમેશભાઈ દવે
મો: 94267 12345
તિથિ: આસો વદ દશમ
૧૬x૨૪ સાગ ફ્રેમ - ગોલ્ડ બોર્ડર
કુલ રકમ: 2800, જમા: 1500 રોકડા
કાલે સાંજે ૫ વાગ્યે તૈયાર રાખવી (દુકાને થી લેશે)
ચેહરો નેચરલ રાખવો, સફેદ સાડી માં ફોટો એડિટ કરવો`;

  const sample2Text = `Ramesh Patel 9825102030
Paid remaining balance 1000 cash for 16x24 teak frame (RJ-2026-0103)
Delivery collected at studio bench`;

  const sample3Text = `Urgent Schengen visa passport photos
Name: Dr. Alok Trivedi
Phone: 9825633445
Passport size 35x45 mm, 8 copies
Total 200 UPI paid
Need in 1 hour today`;

  const sample4Text = `જૂનો ફોટો રીપેર + કલર કરવો
ગ્રાહક: હર્ષદરાય જોશી
ફોન: 9898234567
સાઇઝ: ૮x૧૨ રોઝવુડ ફ્રેમ (૨ નંગ)
એડવાન્સ આપ્યા: ૭૦૦ રોકડા, કુલ ૧૪૦૦
ઓરીજનલ સાચવવું, કાન પાસે નો ડાઘ કાઢવો`;

  const notes: SmartNoteRecord[] = [
    {
      id: "sn-demo-001",
      provenance: {
        source_type: "counter_slip",
        source_reference: "Intake Slip #408",
        source_device: "Studio Front Counter Tablet",
        raw_content: sample1Text,
        content_hash: "a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0",
        created_at: day(-1),
        created_by: "Studio Desk Staff",
      },
      status: "linked",
      parsed_data: parseSmartNote(sample1Text),
      entity_match: {
        matched_customer: {
          id: "demo-cust-dave",
          customer_name: "Rameshbhai Dave",
          phone: "9426712345",
          score: 0.98,
          match_field: "both",
        },
        candidate_customers: [],
        matched_job: null,
        candidate_jobs: [],
        linkage_proposal: "create_new_job_for_existing_customer",
        proposal_explanation: "Linked to existing customer Rameshbhai Dave",
      },
      linked_customer_id: "demo-cust-dave",
      linked_job_id: "demo-job-3",
      reviewed_by: "Studio Owner",
      reviewed_at: day(-1),
      review_notes: "Approved memorial layout and verified advance ₹1,500 cash in desk register.",
      audit_trail: [
        {
          timestamp: new Date(Date.now() - 86400000).toISOString(),
          action: "Imported & Parsed",
          actor: "Studio Desk Staff",
          details: "Source slip parsed with SHA-256 integrity hash",
        },
        {
          timestamp: new Date(Date.now() - 80000000).toISOString(),
          action: "Approved & Linked",
          actor: "Studio Owner",
          details: "Created job RJ-2026-0103. Cash payment verified.",
        },
      ],
      created_at: day(-1),
      updated_at: day(-1),
    },
    {
      id: "sn-demo-002",
      provenance: {
        source_type: "whatsapp_message",
        source_reference: "WhatsApp Chat +919825102030",
        source_device: "Owner Mobile",
        raw_content: sample2Text,
        content_hash: "b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef01",
        created_at: day(0),
        created_by: "Studio Owner",
      },
      status: "needs_review",
      parsed_data: parseSmartNote(sample2Text),
      entity_match: {
        matched_customer: {
          id: "demo-cust-patel",
          customer_name: "Pooja & Jignesh Patel",
          phone: "9825102030",
          score: 0.95,
          match_field: "phone",
        },
        candidate_customers: [],
        matched_job: {
          id: "demo-job-3",
          job_number: "RJ-2026-0103",
          customer_name: "Rameshbhai Dave",
          phone: "9426712345",
          photo_type: "Memorial Portrait",
          template_type: "memorial_portrait",
          requested_size: "16×24",
          total_amount: 2800,
          amount_received: 1500,
          balance: 1300,
          job_status: "design",
          score: 0.88,
          reason: "Mentioned job RJ-2026-0103 in text",
        },
        candidate_jobs: [],
        linkage_proposal: "record_payment_only",
        proposal_explanation: "Customer paying remaining balance. Update existing job RJ-2026-0103.",
      },
      audit_trail: [
        {
          timestamp: new Date().toISOString(),
          action: "Pasted Note Parsed",
          actor: "Studio Owner",
          details: "Imported WhatsApp text shorthand",
        },
      ],
      created_at: day(0),
      updated_at: day(0),
    },
    {
      id: "sn-demo-003",
      provenance: {
        source_type: "shorthand",
        source_reference: "Counter Pad #12",
        source_device: "Studio Terminal",
        raw_content: sample3Text,
        content_hash: "c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef012",
        created_at: day(0),
        created_by: "Studio Operator",
      },
      status: "needs_review",
      parsed_data: parseSmartNote(sample3Text),
      entity_match: {
        matched_customer: null,
        candidate_customers: [],
        matched_job: null,
        candidate_jobs: [],
        linkage_proposal: "create_new_job_and_customer",
        proposal_explanation: "New customer walk-in. Create customer and passport job.",
      },
      audit_trail: [
        {
          timestamp: new Date().toISOString(),
          action: "Shorthand Note Saved",
          actor: "Studio Operator",
          details: "Quick passport order intake recorded",
        },
      ],
      created_at: day(0),
      updated_at: day(0),
    },
    {
      id: "sn-demo-004",
      provenance: {
        source_type: "ocr_scan",
        source_reference: "Scanned Slip #892",
        source_device: "Epson V600 Scanner OCR",
        raw_content: sample4Text,
        content_hash: "d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0123",
        created_at: day(-2),
        created_by: "Archival Assistant",
      },
      status: "linked",
      parsed_data: parseSmartNote(sample4Text),
      entity_match: {
        matched_customer: null,
        candidate_customers: [],
        matched_job: null,
        candidate_jobs: [],
        linkage_proposal: "create_new_job_and_customer",
        proposal_explanation: "Restoration customer recorded with original scan",
      },
      linked_customer_id: "demo-cust-joshi",
      linked_job_id: "demo-job-2",
      reviewed_by: "Studio Owner",
      reviewed_at: day(-2),
      review_notes: "Identity safe checklist confirmed. 1200 DPI scan verified.",
      audit_trail: [
        {
          timestamp: new Date(Date.now() - 2 * 86400000).toISOString(),
          action: "OCR Transcript Stored",
          actor: "Archival Assistant",
          details: "Preserved OCR text and metadata hash",
        },
      ],
      created_at: day(-2),
      updated_at: day(-2),
    },
  ];

  return notes;
}

/**
 * Fetch all smart notes from local storage with fallback to built-in seed samples.
 */
export function fetchSmartNotes(): SmartNoteRecord[] {
  const cached = readStorage<SmartNoteRecord[]>(SMART_NOTES_STORAGE_KEY, []);
  // Never silently populate a production workspace with fictional customers.
  // Keep user-created browser drafts until a durable Smart Notes table is deployed.
  return cached.filter((note) => !note.id.startsWith("sn-demo-"));
}

/**
 * Save smart notes array back to local cache.
 */
export function saveSmartNotes(notes: SmartNoteRecord[]): void {
  writeStorage(SMART_NOTES_STORAGE_KEY, notes);
}

/**
 * Check if a note with identical content hash already exists.
 * Guarantees idempotent import.
 */
export function findSmartNoteByHash(contentHash: string): SmartNoteRecord | null {
  const notes = fetchSmartNotes();
  return notes.find((n) => n.provenance.content_hash === contentHash) || null;
}

/**
 * Create and register a new smart note from raw input.
 * Performs SHA-256 hashing, parsing, entity matching, and saves to storage.
 */
export async function createSmartNote(
  rawContent: string,
  sourceType: SmartNoteProvenance["source_type"],
  sourceReference?: string,
  creator = "Studio Owner",
): Promise<{ record: SmartNoteRecord; isDuplicate: boolean }> {
  const hash = await computeSha256(rawContent);
  const existing = findSmartNoteByHash(hash);

  if (existing) {
    return { record: existing, isDuplicate: true };
  }

  const parsed = parseSmartNote(rawContent);
  const match = await matchSmartNoteEntities(parsed);

  const newRecord: SmartNoteRecord = {
    id: `sn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    provenance: {
      source_type: sourceType,
      source_reference: sourceReference || "Manual intake",
      source_device: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 40) : "Studio Device",
      raw_content: rawContent,
      content_hash: hash,
      created_at: new Date().toISOString(),
      created_by: creator,
    },
    status: parsed.missing_critical_fields.length > 0 ? "needs_review" : "needs_review",
    parsed_data: parsed,
    entity_match: match,
    audit_trail: [
      {
        timestamp: new Date().toISOString(),
        action: "Created & Parsed",
        actor: creator,
        details: `Imported via ${sourceType}. Content hash: ${hash.slice(0, 16)}...`,
      },
    ],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const currentNotes = fetchSmartNotes();
  const updatedNotes = [newRecord, ...currentNotes];
  saveSmartNotes(updatedNotes);

  return { record: newRecord, isDuplicate: false };
}

/**
 * Executes human approval of a Smart Note:
 * 1. Creates/Updates Customer record in CRM
 * 2. Creates/Updates Job record in Studio Workflow
 * 3. Enforces that inferred payments NEVER become verified payments without explicit checkbox
 * 4. Appends audit history linking job back to smart note hash
 * 5. Updates Smart Note status to "linked"
 */
export async function applySmartNoteApproval(
  noteId: string,
  reviewedData: ParsedSmartNote,
  proposal: EntityMatch["linkage_proposal"],
  selectedCustomerId?: string | null,
  selectedJobId?: string | null,
  reviewerName = "Studio Owner",
  reviewNotes = "",
): Promise<{ success: boolean; customerId?: string; jobId?: string; error?: string }> {
  const allNotes = fetchSmartNotes();
  const noteIndex = allNotes.findIndex((n) => n.id === noteId);
  if (noteIndex === -1) {
    return { success: false, error: "Smart note not found." };
  }

  const note = allNotes[noteIndex];
  if (note.status === "linked") {
    return { success: false, error: "This note was already linked; refresh the review before making another change." };
  }
  const now = new Date().toISOString();

  // Names are not identifiers. Only auto-link when the proposed match was
  // anchored to a verified normalized phone, or the reviewer explicitly chose an ID.
  const phoneAnchoredMatch = note.entity_match.matched_customer;
  let finalCustomerId = selectedCustomerId ||
    (phoneAnchoredMatch && ["phone", "both"].includes(phoneAnchoredMatch.match_field)
      && reviewedData.phone.value?.replace(/\D/g, "").slice(-10) === phoneAnchoredMatch.phone?.replace(/\D/g, "").slice(-10)
      ? phoneAnchoredMatch.id : null);
  let finalJobId = selectedJobId || note.entity_match.matched_job?.id || null;

  try {
    // Until a verified append-only server ledger is connected, a checkbox
    // cannot certify funds or write a balance on the production site.
    if (!import.meta.env.DEV && reviewedData.payment_verified) {
      throw new Error("Payment posting is disabled: verify and record the receipt through the authoritative payments workflow first. Uncheck payment verification to save the non-financial note.");
    }
    // -----------------------------------------------------------------
    // 1. CUSTOMER LINKAGE / CREATION
    // -----------------------------------------------------------------
    const custName = reviewedData.customer_name.value || "Walk-In Customer";
    const custPhone = reviewedData.phone.value || "";

    if (!finalCustomerId && (custName || custPhone)) {
      // Use the DB-generated UUID. A failed insert must stop job linkage.
      const { data: newCustomer, error: customerError } = await supabase
        .from("customers")
        .insert({
          customer_name: custName,
          phone: custPhone,
          service_slug: reviewedData.template_type.value || "photo_frame",
        } as any)
        .select("id")
        .single();
      if (customerError || !newCustomer?.id) {
        throw customerError ?? new Error("Customer creation failed; no job was linked.");
      }
      finalCustomerId = newCustomer.id;
    }

    // -----------------------------------------------------------------
    // 2. STUDIO JOB LINKAGE / CREATION
    // -----------------------------------------------------------------
    const template =
      JOB_TEMPLATES.find((t) => t.id === reviewedData.template_type.value) ||
      JOB_TEMPLATES[0];

    // INVARIANT CHECK: Only mark payment verified if human explicitly verified it!
    const isPaymentExplicitlyVerified = reviewedData.payment_verified === true;
    const finalAmountReceived = isPaymentExplicitlyVerified
      ? (reviewedData.amount_received.value || 0)
      : 0;

    const totalAmt = reviewedData.total_amount.value ?? 0; // Never turn example template pricing into a customer invoice.
    const paymentStatus =
      finalAmountReceived >= totalAmt && totalAmt > 0
        ? "paid"
        : finalAmountReceived > 0
          ? "advance"
          : "unpaid";

    const unverifiedNote = !isPaymentExplicitlyVerified && reviewedData.amount_received.value
      ? ` [Note: Customer stated ₹${reviewedData.amount_received.value} ${reviewedData.payment_method.value}, unverified at intake]`
      : "";

    const auditEntry = {
      timestamp: now,
      user: reviewerName,
      action: "Created from Smart Note",
      details: `Linked to Smart Note ${note.id} (Source: ${note.provenance.source_type}, Hash: ${note.provenance.content_hash.slice(0, 10)}...)${reviewNotes ? ` - ${reviewNotes}` : ""}`,
    };

    if (proposal === "update_existing_job" && finalJobId) {
      // Update existing job
      const existingJobs = await fetchStudioJobs();
      const existing = existingJobs.find((j) => j.id === finalJobId);
      if (existing) {
        const nextReceived = isPaymentExplicitlyVerified
          ? existing.amount_received + (reviewedData.amount_received.value || 0)
          : existing.amount_received;

        const updatedJob: StudioJob = {
          ...existing,
          amount_received: nextReceived,
          payment_status: nextReceived >= (existing.total_amount || 0) ? "paid" : nextReceived > 0 ? "advance" : existing.payment_status,
          notes: `${existing.notes || ""}${unverifiedNote}\nSmart Note ${note.id}: ${reviewedData.special_instructions.value || ""}`.trim(),
          updated_at: now,
          version: (existing.version || 1) + 1,
          audit_history: [
            {
              timestamp: now,
              user: reviewerName,
              action: "Updated from Smart Note",
              details: `Appended details from Smart Note ${note.id}. Payment verified: ${isPaymentExplicitlyVerified}`,
            },
            ...(existing.audit_history || []),
          ],
        };
        await writeJob(updatedJob);
      }
    } else if (proposal === "record_payment_only" && finalJobId) {
      // Balance payment applied to existing job
      const existingJobs = await fetchStudioJobs();
      const existing = existingJobs.find((j) => j.id === finalJobId);
      if (existing) {
        const paymentAmount = isPaymentExplicitlyVerified ? (reviewedData.amount_received.value || 0) : 0;
        const nextReceived = existing.amount_received + paymentAmount;
        const updatedJob: StudioJob = {
          ...existing,
          amount_received: nextReceived,
          payment_status: paymentAmount === 0
            ? existing.payment_status
            : existing.total_amount && nextReceived >= existing.total_amount ? "paid" : "advance",
          delivery_status: existing.delivery_status, // Payment alone does not indicate production readiness.
          updated_at: now,
          version: (existing.version || 1) + 1,
          audit_history: [
            {
              timestamp: now,
              user: reviewerName,
              action: "Payment Recorded from Smart Note",
              details: `Received ₹${paymentAmount} (${reviewedData.payment_method.value}). Verified: ${isPaymentExplicitlyVerified}. Ref: ${note.id}`,
            },
            ...(existing.audit_history || []),
          ],
        };
        await writeJob(updatedJob);
      }
    } else {
      // Create new studio job
      finalJobId = crypto.randomUUID();
      const newJob: StudioJob = {
        ...emptyJob(template),
        id: finalJobId,
        customer_id: finalCustomerId,
        customer_name: custName,
        phone: custPhone,
        template_type: reviewedData.template_type.value,
        photo_type: reviewedData.photo_type.value,
        requested_size: reviewedData.requested_size.value,
        quantity: reviewedData.quantity.value || 1,
        product_details: {
          frame_style: reviewedData.frame_material.value || undefined,
          glass_type: reviewedData.glass_type.value || undefined,
          paper_finish: reviewedData.paper_finish.value || undefined,
        },
        total_amount: totalAmt,
        amount_received: finalAmountReceived,
        payment_status: paymentStatus,
        due_on: reviewedData.due_on.value || null,
        due_time: reviewedData.due_time.value || "18:00",
        delivery_method: reviewedData.delivery_method.value,
        notes: `${reviewedData.special_instructions.value || ""}${unverifiedNote}`.trim(),
        memorial_name: reviewedData.memorial_details?.name || "",
        memorial_tithi: reviewedData.memorial_details?.tithi || "",
        memorial_details: reviewedData.memorial_details?.details || "",
        audit_history: [auditEntry],
        version: 1,
        created_at: now,
        updated_at: now,
      };
      await writeJob(newJob);
    }

    // -----------------------------------------------------------------
    // 3. MARK SMART NOTE AS LINKED
    // -----------------------------------------------------------------
    const updatedNote: SmartNoteRecord = {
      ...note,
      status: "linked",
      reviewed_data: reviewedData,
      linked_customer_id: finalCustomerId,
      linked_job_id: finalJobId,
      reviewed_by: reviewerName,
      reviewed_at: now,
      review_notes: reviewNotes || `Approved via ${proposal}`,
      audit_trail: [
        {
          timestamp: now,
          action: "Approved & Linked",
          actor: reviewerName,
          details: `Linked to Customer ${finalCustomerId} and Job ${finalJobId}. Proposal: ${proposal}`,
        },
        ...(note.audit_trail || []),
      ],
      updated_at: now,
    };

    allNotes[noteIndex] = updatedNote;
    saveSmartNotes(allNotes);

    return {
      success: true,
      customerId: finalCustomerId || undefined,
      jobId: finalJobId || undefined,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to apply smart note linkage",
    };
  }
}

/**
 * Rejects or archives a Smart Note.
 */
export function setSmartNoteStatus(
  noteId: string,
  status: SmartNoteStatus,
  actor = "Studio Owner",
  reason = "",
): void {
  const allNotes = fetchSmartNotes();
  const noteIndex = allNotes.findIndex((n) => n.id === noteId);
  if (noteIndex === -1) return;

  const note = allNotes[noteIndex];
  const now = new Date().toISOString();

  allNotes[noteIndex] = {
    ...note,
    status,
    audit_trail: [
      {
        timestamp: now,
        action: `Status changed to ${status}`,
        actor,
        details: reason || "User action",
      },
      ...(note.audit_trail || []),
    ],
    updated_at: now,
  };

  saveSmartNotes(allNotes);
}
