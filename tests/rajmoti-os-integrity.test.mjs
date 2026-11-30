import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("production finance reads no seeded browser-local ledger", () => {
  const s = source("src/lib/finance/storage.ts");
  assert.match(s, /if \(!import\.meta\.env\.DEV\) return \[\]/);
  assert.match(s, /assertLocalFinancialDemo\(\)/);
  assert.doesNotMatch(s.slice(s.indexOf("export function fetchLedgerTransactions"), s.indexOf("export function saveLedgerTransactions")), /getSampleLedgerTransactions\(\)/);
});
test("production Android sync does not display seed state or simulate success", () => {
  const state = source("src/lib/sync/storage.ts");
  const screen = source("src/components/admin/sync/android-reconciliation-view.tsx");
  assert.match(state, /if \(!import\.meta\.env\.DEV\)/);
  assert.match(screen, /Android synchronization not connected/);
  assert.match(screen, /No remote write occurred/);
  assert.doesNotMatch(screen, /processed successfully with verified idempotency/);
});
test("smart notes never auto-seed fictional clients or silently accept customer insert failure", () => {
  const s = source("src/lib/smart-notes/storage.ts");
  assert.doesNotMatch(s.slice(s.indexOf("export function fetchSmartNotes"), s.indexOf("export function saveSmartNotes")), /getSampleSmartNotes\(\)/);
  assert.match(s, /customerError \|\| !newCustomer\?\.id/);
  assert.match(s, /matched_customer/);
  assert.match(s, /phoneAnchoredMatch/);
  assert.match(s, /Payment posting is disabled/);
  assert.match(s, /note\.status === "linked"/);
});
