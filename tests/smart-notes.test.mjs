import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizeIndicDigits,
  normalizePhoneNumber,
  normalizePrintSize,
  normalizeCurrency,
  normalizeDate,
  computeSha256,
} from "../src/lib/smart-notes/normalizer.ts";
import { parseSmartNote } from "../src/lib/smart-notes/parser.ts";

test("Smart Notes — Indic digit and phone normalization", () => {
  // Test Gujarati numeral normalization
  const gujaratiPhone = "૯૮૨૫૧૦૨૦૩૦";
  assert.equal(normalizeIndicDigits(gujaratiPhone), "9825102030");

  // Test Devanagari numeral normalization
  const devanagariPhone = "९८२५१०२०३०";
  assert.equal(normalizeIndicDigits(devanagariPhone), "9825102030");

  // Phone normalization with Indian +91 prefix
  const phone1 = normalizePhoneNumber("+91 98251 02030");
  assert.equal(phone1.valid, true);
  assert.equal(phone1.normalized, "9825102030");
  assert.equal(phone1.formatted, "+91 98251 02030");

  // Phone normalization with leading zero
  const phone2 = normalizePhoneNumber("09825102030");
  assert.equal(phone2.valid, true);
  assert.equal(phone2.normalized, "9825102030");

  // Ambiguous phone with 9 digits
  const phoneInvalid = normalizePhoneNumber("982510203");
  assert.equal(phoneInvalid.valid, false);
  assert.ok(phoneInvalid.warning?.includes("Ambiguous phone digits"));
});

test("Smart Notes — Print size normalization against Rajmoti catalogue", () => {
  // 12x18 variations
  assert.equal(normalizePrintSize("12x18").normalized, "12×18");
  assert.equal(normalizePrintSize("12X18").normalized, "12×18");
  assert.equal(normalizePrintSize("12*18").normalized, "12×18");
  assert.equal(normalizePrintSize("12 × 18").normalized, "12×18");
  assert.equal(normalizePrintSize("૧૨x૧૮").normalized, "12×18");

  // 16x24 and 20x30
  assert.equal(normalizePrintSize("16x24").normalized, "16×24");
  assert.equal(normalizePrintSize("20x30").normalized, "20×30");

  // Passport & Stamp sizes in Gujarati and English
  assert.equal(normalizePrintSize("passport size").normalized, "Passport 35×45 mm");
  assert.equal(normalizePrintSize("પાસપોર્ટ સાઇઝ").normalized, "Passport 35×45 mm");
  assert.equal(normalizePrintSize("35x45").normalized, "Passport 35×45 mm");
  assert.equal(normalizePrintSize("stamp size").normalized, "Stamp Size 25×35 mm");
});

test("Smart Notes — Multilingual Gujarati shorthand note parsing", () => {
  const gujaratiNote = `સ્વ. સાવિત્રીબેન રમેશભાઈ દવે
મો: ૯૪૨૬૭૧૨૩૪૫
૧૬x૨૪ સાગ ફ્રેમ - ગોલ્ડ બોર્ડર
તિથિ: આસો વદ દશમ
કુલ રકમ: ૨૮૦૦, જમા: ૧૫૦૦ રોકડા
કાલે સાંજે ૫ વાગ્યે
ચેહરો નેચરલ રાખવો, સફેદ સાડી માં ફોટો એડિટ કરવો`;

  const parsed = parseSmartNote(gujaratiNote);

  // Identity and template
  assert.equal(parsed.template_type.value, "memorial_portrait");
  assert.equal(parsed.photo_type.value, "Memorial Portrait");
  assert.equal(parsed.phone.value, "9426712345");
  assert.equal(parsed.phone.confidence, "high");

  // Size and specifications
  assert.equal(parsed.requested_size.value, "16×24");
  assert.ok(parsed.frame_material.value?.includes("Teak"));

  // Memorial specifics
  assert.ok(parsed.memorial_details !== null);
  assert.ok(parsed.memorial_details?.name.includes("સાવિત્રીબેન"));
  assert.ok(parsed.memorial_details?.tithi.includes("આસો વદ દશમ"));

  // Financials
  assert.equal(parsed.total_amount.value, 2800);
  assert.equal(parsed.amount_received.value, 1500);
  assert.equal(parsed.remaining_balance.value, 1300); // 2800 - 1500
  assert.equal(parsed.payment_method.value, "cash");

  // CRITICAL INVARIANT: Payment verified must ALWAYS be false at parse time!
  assert.equal(parsed.payment_verified, false);
});

test("Smart Notes — Urgent passport walk-in parsing", () => {
  const passportNote = `Urgent Schengen visa passport photos
Customer: Dr. Alok Trivedi
Phone: 9825633445
8 copies 35x45 mm passport size
Total 200 UPI paid
Need in 1 hour today`;

  const parsed = parseSmartNote(passportNote);

  assert.equal(parsed.template_type.value, "passport_photos");
  assert.equal(parsed.customer_name.value, "Dr. Alok Trivedi");
  assert.equal(parsed.phone.value, "9825633445");
  assert.equal(parsed.requested_size.value, "Passport 35×45 mm");
  assert.equal(parsed.quantity.value, 8);
  assert.equal(parsed.total_amount.value, 200);
  assert.equal(parsed.payment_method.value, "upi");
  assert.equal(parsed.payment_verified, false);
});

test("Smart Notes — Restoration and framing note with mathematical inference", () => {
  const note = `જૂનો ફોટો રીપેર
નામ: હર્ષદરાય જોશી
ફોન: 9898234567
સાઇઝ: ૮x૧૨
ટોટલ ૧૪૦૦, બાકી ૭૦૦
ઓરીજનલ સાચવવું`;

  const parsed = parseSmartNote(note);

  assert.equal(parsed.template_type.value, "photo_restoration");
  assert.equal(parsed.customer_name.value, "હર્ષદરાય જોશી");
  assert.equal(parsed.phone.value, "9898234567");
  assert.equal(parsed.requested_size.value, "8×12");
  assert.equal(parsed.total_amount.value, 1400);
  assert.equal(parsed.remaining_balance.value, 700);
  // Inferred received amount: 1400 - 700 = 700
  assert.equal(parsed.amount_received.value, 700);
  assert.ok(parsed.inferences.some((inf) => inf.includes("Inferred advance received ₹700")));
  // Invariant holds
  assert.equal(parsed.payment_verified, false);
});

test("Smart Notes — Idempotency and SHA-256 provenance hashing", async () => {
  const rawNote = `Pooja & Jignesh Patel
Mo: 9825102030
12x18 baby portrait
Adv 1500 cash, total 3500`;

  const hash1 = await computeSha256(rawNote);
  const hash2 = await computeSha256(rawNote);

  assert.equal(typeof hash1, "string");
  assert.equal(hash1.length, 64);
  assert.equal(hash1, hash2, "Identical content must produce identical hash");

  // With different whitespace around note, should normalize to same hash
  const trimmedVariant = `  \n  Pooja & Jignesh Patel\nMo: 9825102030\n12x18 baby portrait\nAdv 1500 cash, total 3500  \n`;
  const hash3 = await computeSha256(trimmedVariant);
  assert.equal(hash1, hash3);
});

test("Smart Notes — Ambiguity and missing critical fields detection", () => {
  // Note with no phone and conflicting financials
  const faultyNote = `Sanjaybhai
Total 1000, Adv 1500`;

  const parsed = parseSmartNote(faultyNote);

  assert.ok(parsed.missing_critical_fields.some((m) => m.includes("Customer phone number is missing")));
  assert.ok(parsed.ambiguities.some((a) => a.includes("Financial mismatch")));
});
