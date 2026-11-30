import type { JobStage, JobPriority } from "../studio-jobs";

export type NoteSourceType =
  | "shorthand"
  | "pasted_text"
  | "counter_slip"
  | "ocr_scan"
  | "whatsapp_message";

export type SmartNoteStatus =
  | "draft"
  | "needs_review"
  | "linked"
  | "rejected"
  | "archived";

export type ConfidenceLevel = "high" | "medium" | "low" | "ambiguous";

export type PaymentMethodType =
  | "cash"
  | "upi"
  | "card"
  | "bank_transfer"
  | "unspecified";

export interface ExtractedField<T> {
  value: T;
  raw_text: string;
  confidence: ConfidenceLevel;
  reason?: string;
  alternatives?: T[];
}

export interface MemorialDetails {
  name: string;
  date: string;
  tithi: string;
  details: string;
}

export interface ParsedSmartNote {
  customer_name: ExtractedField<string | null>;
  phone: ExtractedField<string | null>;
  template_type: ExtractedField<string>;
  photo_type: ExtractedField<string>;
  requested_size: ExtractedField<string>;
  quantity: ExtractedField<number>;
  frame_material: ExtractedField<string | null>;
  glass_type: ExtractedField<string | null>;
  paper_finish: ExtractedField<string | null>;
  total_amount: ExtractedField<number | null>;
  amount_received: ExtractedField<number | null>;
  remaining_balance: ExtractedField<number | null>;
  payment_method: ExtractedField<PaymentMethodType>;
  /**
   * CRITICAL INVARIANT:
   * An inferred amount is NEVER a verified payment automatically.
   * Only turns true when the studio owner explicitly checks "Verify payment".
   */
  payment_verified: boolean;
  payment_verification_notes?: string;
  due_on: ExtractedField<string | null>;
  due_time: ExtractedField<string | null>;
  delivery_method: ExtractedField<"studio_pickup" | "home_delivery" | "courier">;
  special_instructions: ExtractedField<string>;
  memorial_details: MemorialDetails | null;
  ambiguities: string[];
  inferences: string[];
  missing_critical_fields: string[];
}

export interface SmartNoteProvenance {
  source_type: NoteSourceType;
  source_device?: string;
  source_reference?: string;
  raw_content: string;
  content_hash: string; // SHA-256 hex string
  created_at: string;
  created_by?: string;
}

export interface CandidateCustomer {
  id: string;
  customer_name: string;
  phone: string | null;
  score: number; // 0 to 1
  match_field: "phone" | "name" | "both";
  previous_jobs_count?: number;
}

export interface CandidateJob {
  id: string;
  job_number: string;
  customer_name: string;
  phone: string;
  photo_type: string;
  template_type: string;
  requested_size: string;
  total_amount: number | null;
  amount_received: number;
  balance: number;
  job_status: JobStage;
  score: number; // 0 to 1
  reason: string;
}

export type LinkageActionProposal =
  | "create_new_job_and_customer"
  | "create_new_job_for_existing_customer"
  | "update_existing_job"
  | "record_payment_only"
  | "manual_link";

export interface EntityMatch {
  matched_customer: CandidateCustomer | null;
  candidate_customers: CandidateCustomer[];
  matched_job: CandidateJob | null;
  candidate_jobs: CandidateJob[];
  linkage_proposal: LinkageActionProposal;
  proposal_explanation: string;
}

export interface SmartNoteAuditEntry {
  timestamp: string;
  action: string;
  actor: string;
  details: string;
}

export interface SmartNoteRecord {
  id: string;
  provenance: SmartNoteProvenance;
  status: SmartNoteStatus;
  parsed_data: ParsedSmartNote;
  entity_match: EntityMatch;
  reviewed_data?: ParsedSmartNote;
  linked_customer_id?: string | null;
  linked_job_id?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_notes?: string;
  audit_trail: SmartNoteAuditEntry[];
  created_at: string;
  updated_at: string;
}
