/**
 * Shared phone normalization helpers for both frontend (TS) and Cloudflare Functions (JS).
 */

/**
 * Normalise a phone number into a wa.me-safe digit string.
 * Indian numbers: 9876543210 / +91 9876543210 / 09876543210 -> 919876543210
 * International numbers with a country code are preserved as-is.
 */
export function normalizePhone(raw, defaultCountry = "91") {
  if (!raw || !String(raw).trim()) return { ok: false, digits: "", reason: "No mobile number" };
  const text = String(raw).trim();
  const hadPlus = text.startsWith("+");
  let d = text.replace(/\D/g, "");
  if (!d) return { ok: false, digits: "", reason: "No digits in number" };

  if (hadPlus) {
    return d.length >= 8 && d.length <= 15
      ? { ok: true, digits: d }
      : { ok: false, digits: d, reason: "Number looks invalid" };
  }

  if (d.length > 10 && d.startsWith("0")) d = d.replace(/^0+/, "");

  if (d.startsWith(defaultCountry) && d.length === defaultCountry.length + 10) {
    return { ok: true, digits: d };
  }
  if (d.length === 10) return { ok: true, digits: defaultCountry + d };
  if (d.length >= 11 && d.length <= 15) return { ok: true, digits: d };
  return { ok: false, digits: d, reason: "Number looks invalid" };
}

/**
 * Extract a validated 10-digit Indian mobile number (starting with 6-9), or null.
 */
export function indianTenDigitPhone(raw) {
  const result = normalizePhone(raw, "91");
  if (!result.ok) return null;
  const ten =
    result.digits.startsWith("91") && result.digits.length === 12
      ? result.digits.slice(2)
      : result.digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}
