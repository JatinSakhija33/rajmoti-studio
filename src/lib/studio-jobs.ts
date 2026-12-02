import { supabase } from "@/integrations/supabase/client";

export const PRINT_SIZES = [
  "4×6",
  "5×7",
  "6×8",
  "8×10",
  "8×12",
  "10×14",
  "12×18",
  "14×20",
  "16×24",
  "18×24",
  "20×30",
  "Passport 35×45 mm",
  "Stamp Size 25×35 mm",
  "Square 8×8",
  "Square 12×12",
  "Custom",
  "Not confirmed",
] as const;

export const STAGES = [
  "received",
  "selection",
  "editing",
  "design",
  "printing",
  "framing_vendor",
  "quality_check",
  "ready",
  "delivered",
] as const;

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export const PAYMENT_STATES = ["unpaid", "advance", "paid"] as const;
export const DELIVERY_STATES = ["not_ready", "ready", "collected", "sent"] as const;
export const PROOF_STATES = ["not_sent", "sent", "approved", "changes_requested"] as const;
export const DELIVERY_METHODS = ["studio_pickup", "home_delivery", "courier"] as const;
export const SOURCE_CHANNELS = ["walk_in", "whatsapp", "online_store", "phone", "booking"] as const;

export const VENDORS = [
  "In-House Studio",
  "Local Teak Workshop",
  "Rajkot Acrylic Works",
  "Ahmedabad Flush-Mount Lab",
  "Canvas & Metal Framing Co.",
  "Gift Sublimation Hub",
] as const;

export const ASSIGNEES = [
  "Studio Owner",
  "Lead Editor",
  "Restoration Specialist",
  "Design & Typography Artist",
  "Lab & Printing Operator",
  "Framing & Assembly Bench",
] as const;

export type JobStage = (typeof STAGES)[number];
export type JobPriority = (typeof PRIORITIES)[number];
export type PaymentStatus = (typeof PAYMENT_STATES)[number];
export type DeliveryStatus = (typeof DELIVERY_STATES)[number];
export type ProofStatus = (typeof PROOF_STATES)[number];
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];
export type SourceChannel = (typeof SOURCE_CHANNELS)[number];

export const STAGE_LABELS: Record<JobStage, string> = {
  received: "Received",
  selection: "Selection",
  editing: "Editing",
  design: "Design",
  printing: "Printing",
  framing_vendor: "Framing / Vendor",
  quality_check: "Quality Check",
  ready: "Ready for Pickup",
  delivered: "Delivered",
};

export const STAGE_DESCRIPTIONS: Record<JobStage, string> = {
  received: "New walk-in or order recorded; assets collected",
  selection: "Customer proof review and shortlist selection",
  editing: "Skin retouching, color grading, scan restoration",
  design: "Layout styling, typography, memorial tithi, album spreads",
  printing: "Lab silver-halide, large-format inkjet, sublimation",
  framing_vendor: "Teak moulding, acrylic mounting, outsourced lab production",
  quality_check: "5-point Rajmoti studio QA inspection checklist",
  ready: "Finished product packaged and waiting at studio bench",
  delivered: "Handed over to customer or courier dispatch verified",
};

export type ReviewKey =
  | "identity_safe"
  | "original_preserved"
  | "instructions_checked"
  | "size_verified"
  | "client_approved"
  | "color_calibrated"
  | "material_flawless";

export const REVIEW_LABELS: Record<ReviewKey, string> = {
  identity_safe: "Faces, expressions, body proportions, clothing and pose unchanged unless requested",
  original_preserved: "Original high-res scan/file kept untouched; edited versions saved separately",
  instructions_checked: "Retouching, background selection and memorial details verified against intake",
  size_verified: "Print size, aspect ratio, crop margins and bleed confirmed",
  client_approved: "Customer inspected proof and approved for final production or delivery",
  color_calibrated: "Color profiles calibrated for lab print gamut and lighting temperature",
  material_flawless: "Physical glass, frame corners, acrylic edges or album binding free of blemishes",
};

export const REVIEW_KEYS = Object.keys(REVIEW_LABELS) as ReviewKey[];
export const NO_IDENTITY_CHANGE =
  "Identity-safe edit: do not change faces, expressions, body proportions, clothing or pose unless explicitly requested. Preserve originals and save edits separately.";

export interface JobAttachment {
  id: string;
  name: string;
  type: "original" | "proof" | "edited" | "print_ready";
  path: string;
  url?: string;
  uploaded_at: string;
}

export interface JobAuditEntry {
  timestamp: string;
  user: string;
  action: string;
  details?: string;
}

export interface StudioJob {
  id: string;
  job_number: string; // e.g. "RJ-2026-0842"
  customer_id: string | null;
  customer_name: string;
  phone: string;
  source_gift_order_id: string | null;
  source_booking_id: string | null;
  source_channel: SourceChannel;
  photo_type: string;
  template_type: string;
  active_stages?: JobStage[];
  requested_size: string;
  quantity: number;
  product_details: {
    material?: string;
    frame_style?: string;
    glass_type?: string;
    paper_finish?: string;
    addon?: string;
  };
  restoration_instructions: string;
  background_instructions: string;
  memorial_name: string;
  memorial_date: string;
  memorial_tithi: string;
  memorial_details: string;
  notes: string;
  assumptions: string;
  specs_approved: boolean;
  priority: JobPriority;
  job_status: JobStage;
  assigned_to: string;
  vendor_name: string;
  vendor_order_ref: string;
  vendor_sent_date: string | null;
  vendor_expected_date: string | null;
  vendor_cost: number | null;
  total_amount: number | null; // selling price
  cost_amount: number | null; // internal production cost
  amount_received: number;
  payment_status: PaymentStatus;
  proof_status: ProofStatus;
  proof_approved_at: string | null;
  proof_notes: string;
  delivery_status: DeliveryStatus;
  delivery_method: DeliveryMethod;
  pickup_person_name: string;
  delivered_at: string | null;
  received_on: string;
  due_on: string | null;
  due_time: string | null;
  original_path: string | null;
  edited_path: string | null;
  proof_path: string | null;
  attachments: JobAttachment[];
  review: Record<ReviewKey, boolean>;
  audit_history: JobAuditEntry[];
  version: number;
  created_at?: string;
  updated_at?: string;
}

export interface JobTemplate {
  id: string;
  name: string;
  photoType: string;
  defaultSize: string;
  defaultQuantity: number;
  activeStages: JobStage[];
  restoration: string;
  background: string;
  notes: string;
  defaultVendor: string;
  estimatedDays: number;
  suggestedSellingPrice?: number;
  suggestedCost?: number;
}

export const JOB_TEMPLATES: JobTemplate[] = [
  {
    id: "photoshoot",
    name: "Photoshoot (Studio / Outdoor)",
    photoType: "Photoshoot",
    defaultSize: "12×18",
    defaultQuantity: 1,
    activeStages: ["received", "selection", "editing", "quality_check", "ready", "delivered"],
    restoration: "Master studio lighting correction. Natural skin smoothing preserving skin texture.",
    background: "Selected studio set / outdoor natural lighting.",
    notes: "Review scheduled session date, client outfits, and baby/family break times.",
    defaultVendor: "In-House Studio",
    estimatedDays: 4,
    suggestedSellingPrice: 3500,
    suggestedCost: 800,
  },
  {
    id: "photo_editing",
    name: "Photo Editing & Retouching",
    photoType: "Photo Editing",
    defaultSize: "8×12",
    defaultQuantity: 1,
    activeStages: ["received", "editing", "quality_check", "ready", "delivered"],
    restoration: "Identity-safe retouching: do not change faces, expressions, body proportions, clothing or pose unless requested.",
    background: "Retain original background unless specified.",
    notes: "Confirm retouching intensity and color palette preference with customer.",
    defaultVendor: "In-House Studio",
    estimatedDays: 2,
    suggestedSellingPrice: 500,
    suggestedCost: 100,
  },
  {
    id: "restoration",
    name: "Photo Restoration (Vintage / Damaged)",
    photoType: "Restoration",
    defaultSize: "8×12",
    defaultQuantity: 1,
    activeStages: ["received", "editing", "quality_check", "ready", "delivered"],
    restoration: "Carefully repair cracks, water damage, tears, and silver oxidation. Retain original ancestral face geometry.",
    background: "Faithfully clean or reconstruct authentic period background.",
    notes: "Always scan original at 600+ DPI. Keep original print safely in sleeve; return unglued to customer.",
    defaultVendor: "In-House Studio",
    estimatedDays: 4,
    suggestedSellingPrice: 1200,
    suggestedCost: 250,
  },
  {
    id: "memorial",
    name: "Memorial Portrait (Shradhanjali / Besnu)",
    photoType: "Memorial",
    defaultSize: "12×18",
    defaultQuantity: 1,
    activeStages: ["received", "editing", "design", "printing", "framing_vendor", "quality_check", "ready", "delivered"],
    restoration: "Faithfully restore portrait. Balance skin tones naturally with solemn reverence.",
    background: "Sacred Gujarati background (subtle blue, divine aura, or cloud gradient) with floral garland border.",
    notes: "CRITICAL: Double-check Gujarati name spelling, date, weekday, and Gujarati tithi against customer slip before printing.",
    defaultVendor: "Local Teak Workshop",
    estimatedDays: 2,
    suggestedSellingPrice: 1600,
    suggestedCost: 650,
  },
  {
    id: "passport",
    name: "Passport & ID Photographs",
    photoType: "Passport",
    defaultSize: "Passport 35×45 mm",
    defaultQuantity: 16,
    activeStages: ["received", "editing", "printing", "quality_check", "ready", "delivered"],
    restoration: "Standard official passport crop (70-80% face coverage). Clean background without modifying facial identity.",
    background: "Plain white or light off-white (confirm visa / passport country guidelines).",
    notes: "Confirm visa specifications (Indian passport, Schengen, US 2×2 inch, or driving license).",
    defaultVendor: "In-House Studio",
    estimatedDays: 0,
    suggestedSellingPrice: 150,
    suggestedCost: 30,
  },
  {
    id: "photo_frame",
    name: "Photo Frame (Teak / Gold / Acrylic Mount)",
    photoType: "Photo Frame",
    defaultSize: "16×24",
    defaultQuantity: 1,
    activeStages: ["received", "selection", "design", "printing", "framing_vendor", "quality_check", "ready", "delivered"],
    restoration: "Calibrate high-resolution image for large-format silver-halide or archival matte print.",
    background: "Original high-res image.",
    notes: "Confirm frame moulding (teak wood, gold leaf, minimal black), glass type (anti-reflective / standard), and wall hanger bracket.",
    defaultVendor: "Local Teak Workshop",
    estimatedDays: 3,
    suggestedSellingPrice: 2200,
    suggestedCost: 950,
  },
  {
    id: "acrylic_canvas_led",
    name: "Acrylic / Canvas / LED Translight",
    photoType: "Acrylic / Canvas / LED",
    defaultSize: "18×24",
    defaultQuantity: 1,
    activeStages: ["received", "design", "printing", "framing_vendor", "quality_check", "ready", "delivered"],
    restoration: "High-contrast calibration tailored for backlit translight or direct-to-acrylic UV printing.",
    background: "Clean edges for 1-inch gallery canvas wrap or diamond-polished acrylic edge.",
    notes: "Confirm power adapter (12V for LED), standoffs/mounting studs, and test lighting before dispatch.",
    defaultVendor: "Rajkot Acrylic Works",
    estimatedDays: 5,
    suggestedSellingPrice: 3200,
    suggestedCost: 1400,
  },
  {
    id: "album",
    name: "Photobook & Wedding Album",
    photoType: "Album",
    defaultSize: "12×18",
    defaultQuantity: 1,
    activeStages: ["received", "selection", "design", "printing", "framing_vendor", "quality_check", "ready", "delivered"],
    restoration: "Full color consistency across panoramic spreads; sharpen for metallic or velvet photographic paper.",
    background: "Storybook lay-flat design layout with chronological ceremony chapters.",
    notes: "Confirm page count (default 30 spreads / 60 pages), padded leatherette/acrylic cover embossing, and presentation briefcase.",
    defaultVendor: "Ahmedabad Flush-Mount Lab",
    estimatedDays: 10,
    suggestedSellingPrice: 15000,
    suggestedCost: 6500,
  },
  {
    id: "gift",
    name: "Personalized Photo Gift (Mug, Cushion, Slate)",
    photoType: "Photo Gift",
    defaultSize: "Custom",
    defaultQuantity: 1,
    activeStages: ["received", "design", "printing", "quality_check", "ready", "delivered"],
    restoration: "Crop to 360 wrap template (mugs: 200×90 mm) or square cushion dimensions.",
    background: "Wrap template background with optional greeting or anniversary date.",
    notes: "Heat-press sublimation: inspect for ink banding and ghosting. Package in protective studio gift box.",
    defaultVendor: "Gift Sublimation Hub",
    estimatedDays: 1,
    suggestedSellingPrice: 450,
    suggestedCost: 180,
  },
  {
    id: "event_production",
    name: "Wedding & Event Production",
    photoType: "Wedding Event",
    defaultSize: "Full Package",
    defaultQuantity: 1,
    activeStages: ["received", "selection", "editing", "design", "printing", "framing_vendor", "quality_check", "ready", "delivered"],
    restoration: "Full senior multi-camera footage ingest, color grade, cinematic reel cut, and master album.",
    background: "Lagan mandap, pithi, sangeet, reception coverage.",
    notes: "Track deliverable checklist: 4K master video drive, teaser reel for Instagram, master album, and 2 mini parent albums.",
    defaultVendor: "Ahmedabad Flush-Mount Lab",
    estimatedDays: 21,
    suggestedSellingPrice: 45000,
    suggestedCost: 18000,
  },
];

function localDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const today = () => localDay();
export const tomorrow = () => localDay(1);

export function generateJobNumber(): string {
  const year = new Date().getFullYear();
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `RJ-${year}-${randomNum}`;
}

export function emptyJob(template?: JobTemplate): StudioJob {
  const chosenTemplate = template || JOB_TEMPLATES[0];
  const jobNumber = generateJobNumber();
  const defaultDue = localDay(chosenTemplate.estimatedDays || 1);

  return {
    id: crypto.randomUUID(),
    job_number: jobNumber,
    customer_id: null,
    source_gift_order_id: null,
    source_booking_id: null,
    source_channel: "walk_in",
    customer_name: "",
    phone: "",
    photo_type: chosenTemplate.photoType,
    template_type: chosenTemplate.id,
    active_stages: chosenTemplate.activeStages,
    requested_size: chosenTemplate.defaultSize,
    quantity: chosenTemplate.defaultQuantity,
    product_details: {},
    restoration_instructions: chosenTemplate.restoration,
    background_instructions: chosenTemplate.background,
    memorial_name: "",
    memorial_date: "",
    memorial_tithi: "",
    memorial_details: "",
    notes: chosenTemplate.notes,
    assumptions: "Verify size, quantity, finish, and pricing before moving to production.",
    specs_approved: false,
    priority: "normal",
    job_status: "received",
    assigned_to: "Studio Owner",
    vendor_name: "", // Require an actual assigned vendor, never a sample supplier.
    vendor_order_ref: "",
    vendor_sent_date: null,
    vendor_expected_date: null,
    vendor_cost: null, // No template-based cost booked as fact.
    total_amount: null, // Customer-approved quote required.
    cost_amount: null, // Real vendor/print cost required.
    amount_received: 0,
    payment_status: "unpaid",
    proof_status: "not_sent",
    proof_approved_at: null,
    proof_notes: "",
    delivery_status: "not_ready",
    delivery_method: "studio_pickup",
    pickup_person_name: "",
    delivered_at: null,
    received_on: today(),
    due_on: defaultDue,
    due_time: "18:00",
    original_path: null,
    edited_path: null,
    proof_path: null,
    attachments: [],
    review: {
      identity_safe: false,
      original_preserved: false,
      instructions_checked: false,
      size_verified: false,
      client_approved: false,
      color_calibrated: false,
      material_flawless: false,
    },
    audit_history: [
      {
        timestamp: new Date().toISOString(),
        user: "Studio Intake",
        action: `Created job ${jobNumber} from template: ${chosenTemplate.name}`,
      },
    ],
    version: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export function isReviewed(job: StudioJob): boolean {
  return REVIEW_KEYS.every((key) => !!job.review?.[key]);
}

export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

export function duplicateJobs(jobs: StudioJob[], candidate: StudioJob): StudioJob[] {
  const phone = phoneDigits(candidate.phone);
  const name = candidate.customer_name.trim().toLowerCase();
  if (!phone && !name) return [];
  return jobs
    .filter(
      (job) =>
        job.id !== candidate.id &&
        ((phone.length >= 10 && phoneDigits(job.phone) === phone) ||
          (name.length > 2 && job.customer_name.trim().toLowerCase() === name)),
    )
    .slice(0, 5);
}

/**
 * Calculates next stage respecting the job's active stages configuration.
 */
export function getNextStage(job: StudioJob): JobStage | null {
  const activeStages = job.active_stages && job.active_stages.length > 0 ? job.active_stages : STAGES;
  const currentIndex = activeStages.indexOf(job.job_status);
  if (currentIndex === -1 || currentIndex >= activeStages.length - 1) {
    return null;
  }
  return activeStages[currentIndex + 1];
}

/**
 * Calculates previous stage respecting the job's active stages configuration.
 */
export function getPrevStage(job: StudioJob): JobStage | null {
  const activeStages = job.active_stages && job.active_stages.length > 0 ? job.active_stages : STAGES;
  const currentIndex = activeStages.indexOf(job.job_status);
  if (currentIndex <= 0) {
    return null;
  }
  return activeStages[currentIndex - 1];
}

/* ==========================================================================
   OFFLINE SYNCHRONIZATION, CONFLICT DETECTION & REPLAY-SAFE QUEUE
   ========================================================================== */

export interface QueuedJobAction {
  actionId: string;
  jobId: string;
  baseVersion: number;
  queuedAt: string;
  job: StudioJob;
}

export interface JobConflict {
  jobId: string;
  jobNumber: string;
  customerName: string;
  localJob: StudioJob;
  remoteJob: StudioJob;
  detectedAt: string;
}

export function cacheKey(userId: string) {
  return `rajmoti:studio-jobs:cache:v2:${userId}`;
}
export function queueKey(userId: string) {
  return `rajmoti:studio-jobs:pending:v2:${userId}`;
}
export function conflictsKey(userId: string) {
  return `rajmoti:studio-jobs:conflicts:v2:${userId}`;
}

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Storage write failed for ${key}:`, err);
  }
}

export function readCache(userId: string): StudioJob[] {
  return readStorage<StudioJob[]>(cacheKey(userId), []);
}
export function saveCache(userId: string, jobs: StudioJob[]): void {
  writeStorage(cacheKey(userId), jobs);
}

export function readPendingQueue(userId: string): QueuedJobAction[] {
  return readStorage<QueuedJobAction[]>(queueKey(userId), []);
}
export function savePendingQueue(userId: string, queue: QueuedJobAction[]): void {
  writeStorage(queueKey(userId), queue);
}

export function readConflicts(userId: string): JobConflict[] {
  return readStorage<JobConflict[]>(conflictsKey(userId), []);
}
export function saveConflicts(userId: string, conflicts: JobConflict[]): void {
  writeStorage(conflictsKey(userId), conflicts);
}

/**
 * Merge local cached jobs with any pending offline queue items.
 */
export function mergePending(remote: StudioJob[], pending: QueuedJobAction[]): StudioJob[] {
  const byId = new Map(remote.map((row) => [row.id, row]));
  pending.forEach((item) => byId.set(item.job.id, item.job));
  return Array.from(byId.values()).sort(
    (a, b) =>
      (a.due_on || "9999").localeCompare(b.due_on || "9999") ||
      (a.created_at || "").localeCompare(b.created_at || ""),
  );
}

function toWritable(job: StudioJob) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { created_at, updated_at, ...record } = job;
  return record;
}

export async function fetchStudioJobs(): Promise<StudioJob[]> {
  const { data, error } = await supabase
    .from("studio_jobs" as any)
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return ((data ?? []) as unknown as StudioJob[]).map(normalizeJob);
}

/**
 * Normalizes a job loaded from database or older cache into current schema.
 */
export function normalizeJob(raw: any): StudioJob {
  const template = JOB_TEMPLATES.find((t) => t.id === raw.template_type) || JOB_TEMPLATES[0];
  return {
    ...raw,
    job_number: raw.job_number || `RJ-${new Date().getFullYear()}-${raw.id.slice(0, 4).toUpperCase()}`,
    source_channel: raw.source_channel || (raw.source_gift_order_id ? "online_store" : "walk_in"),
    quantity: typeof raw.quantity === "number" && raw.quantity > 0 ? raw.quantity : 1,
    product_details: raw.product_details || {},
    specs_approved: !!raw.specs_approved,
    active_stages: raw.active_stages || template.activeStages || STAGES,
    assigned_to: raw.assigned_to || "Studio Owner",
    vendor_name: raw.vendor_name || template.defaultVendor || "In-House Studio",
    vendor_order_ref: raw.vendor_order_ref || "",
    vendor_sent_date: raw.vendor_sent_date || null,
    vendor_expected_date: raw.vendor_expected_date || null,
    vendor_cost: typeof raw.vendor_cost === "number" ? raw.vendor_cost : null,
    cost_amount: typeof raw.cost_amount === "number" ? raw.cost_amount : null,
    proof_status: raw.proof_status || "not_sent",
    proof_approved_at: raw.proof_approved_at || null,
    proof_notes: raw.proof_notes || "",
    delivery_method: raw.delivery_method || "studio_pickup",
    pickup_person_name: raw.pickup_person_name || "",
    delivered_at: raw.delivered_at || null,
    due_time: raw.due_time || "18:00",
    attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
    audit_history: Array.isArray(raw.audit_history) ? raw.audit_history : [],
    version: typeof raw.version === "number" ? raw.version : 1,
    review: {
      identity_safe: !!raw.review?.identity_safe,
      original_preserved: !!raw.review?.original_preserved,
      instructions_checked: !!raw.review?.instructions_checked,
      size_verified: !!raw.review?.size_verified,
      client_approved: !!raw.review?.client_approved,
      color_calibrated: !!raw.review?.color_calibrated,
      material_flawless: !!raw.review?.material_flawless,
    },
  };
}

export async function writeJob(job: StudioJob): Promise<void> {
  const writable = toWritable(job);
  const { error } = await supabase
    .from("studio_jobs" as any)
    .upsert(writable as any, { onConflict: "id" });
  if (error) throw error;
}

export async function uploadJobPhoto(
  jobId: string,
  type: "original" | "edited" | "proof",
  file: File,
): Promise<string> {
  if (
    file.size > 25 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp", "image/tiff"].includes(file.type)
  ) {
    throw new Error("Choose an original JPG, PNG, WebP or TIFF photo under 25 MB.");
  }
  const ext =
    file.type === "image/jpeg"
      ? "jpg"
      : file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
          ? "webp"
          : "tiff";
  const path = `${jobId}/${type}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("studio-job-files")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}

export async function getJobPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("studio-job-files")
    .createSignedUrl(path, 600);
  if (error || !data) throw error ?? new Error("Could not open preview");
  return data.signedUrl;
}
