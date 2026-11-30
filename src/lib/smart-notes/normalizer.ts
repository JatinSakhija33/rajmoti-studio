import { PRINT_SIZES } from "../studio-jobs";

const GUJARATI_DIGITS: Record<string, string> = {
  "૦": "0",
  "૧": "1",
  "૨": "2",
  "૩": "3",
  "૪": "4",
  "૫": "5",
  "૬": "6",
  "૭": "7",
  "૮": "8",
  "૯": "9",
};

const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

/**
 * Converts Gujarati and Devanagari numerals to standard ASCII 0-9 digits.
 */
export function normalizeIndicDigits(text: string): string {
  if (!text) return "";
  let res = "";
  for (const ch of text) {
    if (GUJARATI_DIGITS[ch]) {
      res += GUJARATI_DIGITS[ch];
    } else if (DEVANAGARI_DIGITS[ch]) {
      res += DEVANAGARI_DIGITS[ch];
    } else {
      res += ch;
    }
  }
  return res;
}

export interface NormalizedPhone {
  normalized: string;
  valid: boolean;
  formatted: string;
  warning?: string;
}

/**
 * Normalizes Indian mobile phone numbers from shorthand strings.
 * Handles Gujarati numerals, country prefixes (+91, 0), and whitespace/dashes.
 */
export function normalizePhoneNumber(raw: string): NormalizedPhone {
  if (!raw || !raw.trim()) {
    return { normalized: "", valid: false, formatted: "", warning: "No phone number provided" };
  }

  // Never cross newlines
  const line = raw.split(/\r?\n/)[0];
  const converted = normalizeIndicDigits(line);
  const digitsOnly = converted.replace(/\D/g, "");

  // Match standard 10-digit Indian mobile starting with 6-9, optionally prefixed by 91 or 0
  const match10 = digitsOnly.match(/^(?:91|0)?([6-9]\d{9})/);
  if (match10) {
    const tenDigits = match10[1];
    return {
      normalized: tenDigits,
      valid: true,
      formatted: `+91 ${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}`,
    };
  }

  let tenDigits = digitsOnly;
  if (digitsOnly.length === 12 && digitsOnly.startsWith("91")) {
    tenDigits = digitsOnly.slice(2);
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith("0")) {
    tenDigits = digitsOnly.slice(1);
  }

  if (tenDigits.length === 10) {
    const isIndianMobile = /^[6-9]\d{9}$/.test(tenDigits);
    return {
      normalized: tenDigits,
      valid: isIndianMobile,
      formatted: `+91 ${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}`,
      warning: isIndianMobile ? undefined : "10-digit number does not start with 6-9 (standard Indian mobile)",
    };
  }

  return {
    normalized: tenDigits,
    valid: false,
    formatted: raw.trim(),
    warning: `Ambiguous phone digits (${tenDigits.length} digits extracted: "${tenDigits}")`,
  };
}

export interface NormalizedSize {
  normalized: string;
  matched: boolean;
  raw_matched: string;
}

/**
 * Normalizes print sizes matching Rajmoti's standard catalogue.
 */
export function normalizePrintSize(raw: string): NormalizedSize {
  if (!raw || !raw.trim()) {
    return { normalized: "12×18", matched: false, raw_matched: "" };
  }

  const converted = normalizeIndicDigits(raw).toLowerCase().trim();

  if (
    converted.includes("passport") ||
    raw.includes("પાસપોર્ટ") ||
    raw.includes("પાસપોટ") ||
    converted.includes("35x45") ||
    converted.includes("35×45")
  ) {
    return { normalized: "Passport 35×45 mm", matched: true, raw_matched: raw };
  }

  if (converted.includes("stamp") || raw.includes("સ્ટેમ્પ") || converted.includes("25x35")) {
    return { normalized: "Stamp Size 25×35 mm", matched: true, raw_matched: raw };
  }

  // Look for dimension patterns like 12x18, 12X18, 12*18, 12×18, 12 by 18
  const dimMatch = converted.match(/(\d{1,2})\s*(?:x|X|\*|×|by)\s*(\d{1,2})/);
  if (dimMatch) {
    const dim1 = parseInt(dimMatch[1], 10);
    const dim2 = parseInt(dimMatch[2], 10);
    const smaller = Math.min(dim1, dim2);
    const larger = Math.max(dim1, dim2);
    const standardCandidate = `${smaller}×${larger}`;

    const exists = PRINT_SIZES.find((s) => s === standardCandidate);
    if (exists) {
      return { normalized: exists, matched: true, raw_matched: dimMatch[0] };
    }
    return { normalized: standardCandidate, matched: false, raw_matched: dimMatch[0] };
  }

  // Check direct matches in PRINT_SIZES
  for (const s of PRINT_SIZES) {
    if (converted.includes(s.toLowerCase())) {
      return { normalized: s, matched: true, raw_matched: s };
    }
  }

  return { normalized: "12×18", matched: false, raw_matched: raw };
}

/**
 * Normalizes monetary amounts from Gujarati / Hindi / English shorthand.
 */
export function normalizeCurrency(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return isNaN(raw) ? null : Math.round(raw);

  const clean = normalizeIndicDigits(raw).trim();
  if (!clean) return null;

  // Handle 'k' / 'K' suffix like 1.5k -> 1500, 2k -> 2000
  const kMatch = clean.match(/(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) {
    return Math.round(parseFloat(kMatch[1]) * 1000);
  }

  // Remove currency symbols and non-numeric chars except digits and dot
  const numOnly = clean.replace(/[^0-9.]/g, "");
  const parsed = parseFloat(numOnly);
  return isNaN(parsed) ? null : Math.round(parsed);
}

const GUJARATI_DAYS: Record<string, number> = {
  રવિવાર: 0,
  સોમવાર: 1,
  મંગળવાર: 2,
  બુધવાર: 3,
  ગુરુવાર: 4,
  શુક્રવાર: 5,
  શનિવાર: 6,
};

const ENGLISH_DAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/**
 * Normalizes relative or absolute dates from shorthand notes into YYYY-MM-DD.
 */
export function normalizeDate(raw: string, referenceDate = new Date()): { date: string | null; warning?: string } {
  if (!raw || !raw.trim()) {
    return { date: null };
  }

  const converted = normalizeIndicDigits(raw).toLowerCase().trim();
  const d = new Date(referenceDate);

  // Today
  if (
    converted.includes("today") ||
    converted.includes("આજે") ||
    converted.includes("aaj")
  ) {
    return { date: formatDateKey(d) };
  }

  // Tomorrow
  if (
    converted.includes("tomorrow") ||
    converted.includes("કાલે") ||
    converted.includes("આવતીકાલે") ||
    converted.includes("kal")
  ) {
    d.setDate(d.getDate() + 1);
    return { date: formatDateKey(d) };
  }

  // Day after tomorrow
  if (
    converted.includes("day after tomorrow") ||
    converted.includes("પરમદિવસે") ||
    converted.includes("parso")
  ) {
    d.setDate(d.getDate() + 2);
    return { date: formatDateKey(d) };
  }

  // Named day of the week
  for (const [dayName, targetDay] of Object.entries(GUJARATI_DAYS)) {
    if (converted.includes(dayName)) {
      const currentDay = d.getDay();
      let diff = targetDay - currentDay;
      if (diff <= 0) diff += 7; // Next occurrence
      d.setDate(d.getDate() + diff);
      return { date: formatDateKey(d) };
    }
  }

  for (const [dayName, targetDay] of Object.entries(ENGLISH_DAYS)) {
    if (converted.includes(dayName)) {
      const currentDay = d.getDay();
      let diff = targetDay - currentDay;
      if (diff <= 0) diff += 7;
      d.setDate(d.getDate() + diff);
      return { date: formatDateKey(d) };
    }
  }

  // Absolute date formats: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD/MM
  const isoMatch = converted.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return {
      date: `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`,
    };
  }

  const dmyMatch = converted.match(/(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10);
    let year = dmyMatch[3] ? parseInt(dmyMatch[3], 10) : referenceDate.getFullYear();
    if (year < 100) year += 2000;
    return {
      date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    };
  }

  return { date: null, warning: `Could not parse date from "${raw}"` };
}

export function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Computes a stable SHA-256 hash for raw content to detect duplicate imports.
 * Cross-environment compatible (browser crypto.subtle + Node.js fallback).
 */
export async function computeSha256(content: string): Promise<string> {
  const normalizedText = content.replace(/\r\n/g, "\n").trim();

  // Browser Web Crypto API
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const msgUint8 = new TextEncoder().encode(normalizedText);
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", msgUint8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  // Node.js crypto module if available
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nodeCrypto = require("crypto");
    return nodeCrypto.createHash("sha256").update(normalizedText).digest("hex");
  } catch {
    // Fallback simple 64-character hash for isolated environments
    let hash1 = 5381;
    let hash2 = 52711;
    for (let i = 0; i < normalizedText.length; i++) {
      const char = normalizedText.charCodeAt(i);
      hash1 = (hash1 * 33) ^ char;
      hash2 = (hash2 * 33) ^ char;
    }
    const h1 = (hash1 >>> 0).toString(16).padStart(8, "0");
    const h2 = (hash2 >>> 0).toString(16).padStart(8, "0");
    return `pseudo-${h1}${h2}${h1}${h2}${h1}${h2}${h1}${h2}`.slice(0, 64);
  }
}
