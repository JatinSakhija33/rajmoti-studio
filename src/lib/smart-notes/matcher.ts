import { supabase } from "@/integrations/supabase/client";
import { fetchStudioJobs, type StudioJob } from "../studio-jobs";
import type {
  CandidateCustomer,
  CandidateJob,
  EntityMatch,
  LinkageActionProposal,
  ParsedSmartNote,
} from "./types";

/**
 * Fuzzy comparison of two strings (Dice coefficient / simple token overlap).
 */
function stringSimilarity(s1: string, s2: string): number {
  const norm1 = s1.toLowerCase().trim();
  const norm2 = s2.toLowerCase().trim();
  if (norm1 === norm2) return 1.0;
  if (!norm1 || !norm2) return 0.0;
  if (norm1.includes(norm2) || norm2.includes(norm1)) return 0.85;

  const words1 = norm1.split(/\s+/);
  const words2 = norm2.split(/\s+/);
  const intersect = words1.filter((w) => words2.includes(w));
  if (intersect.length > 0) {
    return (2.0 * intersect.length) / (words1.length + words2.length);
  }
  return 0.0;
}

export async function matchSmartNoteEntities(
  parsed: ParsedSmartNote,
  existingJobsOverride?: StudioJob[],
): Promise<EntityMatch> {
  const phone = parsed.phone.value;
  const name = parsed.customer_name.value;

  const candidateCustomers: CandidateCustomer[] = [];
  const candidateJobs: CandidateJob[] = [];

  // ==========================================
  // 1. QUERY EXISTING CUSTOMERS
  // ==========================================
  try {
    const { data: dbCustomers } = await supabase
      .from("customers" as any)
      .select("id,customer_name,phone,service_slug")
      .limit(200);

    const customers = (dbCustomers ?? []) as unknown as Array<{
      id: string;
      customer_name: string;
      phone: string | null;
    }>;

    for (const c of customers) {
      let score = 0;
      let matchField: "phone" | "name" | "both" = "name";

      const phoneMatch = phone && c.phone && c.phone.replace(/\D/g, "").includes(phone.slice(-10));
      const nameScore = name ? stringSimilarity(name, c.customer_name || "") : 0;

      if (phoneMatch && nameScore > 0.6) {
        score = 0.98;
        matchField = "both";
      } else if (phoneMatch) {
        score = 0.90;
        matchField = "phone";
      } else if (nameScore > 0.7) {
        score = nameScore;
        matchField = "name";
      }

      if (score >= 0.5) {
        candidateCustomers.push({
          id: c.id,
          customer_name: c.customer_name,
          phone: c.phone,
          score,
          match_field: matchField,
        });
      }
    }
  } catch (err) {
    console.warn("Could not query customers table for smart note matching:", err);
  }

  candidateCustomers.sort((a, b) => b.score - a.score);
  const bestCustomer = candidateCustomers.length > 0 && candidateCustomers[0].score >= 0.7
    ? candidateCustomers[0]
    : null;

  // ==========================================
  // 2. QUERY EXISTING STUDIO JOBS
  // ==========================================
  let jobs: StudioJob[] = [];
  if (existingJobsOverride) {
    jobs = existingJobsOverride;
  } else {
    try {
      jobs = await fetchStudioJobs();
    } catch (err) {
      console.warn("Could not fetch studio jobs for smart note matching:", err);
    }
  }

  for (const j of jobs) {
    let score = 0;
    const reasons: string[] = [];

    const jPhoneDigits = (j.phone || "").replace(/\D/g, "");
    const phoneMatch = phone && jPhoneDigits.includes(phone.slice(-10));
    const nameScore = name ? stringSimilarity(name, j.customer_name || "") : 0;
    const typeMatch = parsed.template_type.value === j.template_type;

    if (phoneMatch) {
      score += 0.55;
      reasons.push("Exact phone match");
    }
    if (nameScore > 0.6) {
      score += 0.35 * nameScore;
      reasons.push("Customer name similarity");
    }
    if (typeMatch) {
      score += 0.15;
      reasons.push("Matching template type");
    }

    // High relevance if job is currently open/unpaid and note mentions balance/payment
    const isOpen = j.job_status !== "delivered";
    if (isOpen && score >= 0.4) {
      score += 0.1;
      reasons.push("Active open job");
    }

    if (score >= 0.5) {
      const balance = Math.max(0, (j.total_amount || 0) - (j.amount_received || 0));
      candidateJobs.push({
        id: j.id,
        job_number: j.job_number,
        customer_name: j.customer_name,
        phone: j.phone,
        photo_type: j.photo_type,
        template_type: j.template_type,
        requested_size: j.requested_size,
        total_amount: j.total_amount,
        amount_received: j.amount_received,
        balance,
        job_status: j.job_status,
        score: Math.min(1.0, score),
        reason: reasons.join(", "),
      });
    }
  }

  candidateJobs.sort((a, b) => b.score - a.score);
  const bestJob = candidateJobs.length > 0 && candidateJobs[0].score >= 0.75
    ? candidateJobs[0]
    : null;

  // ==========================================
  // 3. PROPOSE LOGICAL LINKAGE ACTION
  // ==========================================
  let linkage_proposal: LinkageActionProposal = "create_new_job_and_customer";
  let proposal_explanation = "No matching records found. Create new customer and new job.";

  if (bestJob) {
    // If note specifies only a payment or mentions existing job balance
    const isPaymentUpdate =
      parsed.amount_received.value !== null &&
      (parsed.total_amount.value === null || parsed.total_amount.value === bestJob.total_amount);

    if (isPaymentUpdate && bestJob.balance > 0) {
      linkage_proposal = "record_payment_only";
      proposal_explanation = `Update existing Job ${bestJob.job_number} for ${bestJob.customer_name} (Current balance: ₹${bestJob.balance})`;
    } else {
      linkage_proposal = "update_existing_job";
      proposal_explanation = `Matches active Job ${bestJob.job_number} for ${bestJob.customer_name} (${bestJob.photo_type})`;
    }
  } else if (bestCustomer) {
    linkage_proposal = "create_new_job_for_existing_customer";
    proposal_explanation = `Found existing customer ${bestCustomer.customer_name} (${bestCustomer.phone || "No phone"}). Create new job linked to this profile.`;
  }

  return {
    matched_customer: bestCustomer,
    candidate_customers: candidateCustomers,
    matched_job: bestJob,
    candidate_jobs: candidateJobs,
    linkage_proposal,
    proposal_explanation,
  };
}
