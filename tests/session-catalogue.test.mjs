import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeSessionCatalogue } from "../shared/session-catalogue.js";
import { loadSessionCatalogue, sessionPrice } from "../functions/_lib/session-booking.js";

test("owner package edits apply, invalid values keep the shipped ones, server prices match", async (t) => {
  const base = [{ id: "a", name: "A", price: 800, features: ["one"] }];
  assert.deepEqual(mergeSessionCatalogue(base, undefined), base);
  assert.deepEqual(mergeSessionCatalogue(base, [{ id: "a", price: -1, name: " ", features: [], gownPrice: 5 }]), base);
  assert.equal(mergeSessionCatalogue(base, [{ id: "a", price: 900 }])[0].price, 900);

  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let sent;
  globalThis.fetch = async (_url, init) => {
    sent = init.headers;
    return Response.json([{ value: [{ id: "baby-one-theme", price: 950 }] }]);
  };
  const env = { SUPABASE_URL: "https://synthetic.invalid", SUPABASE_PUBLISHABLE_KEY: "public", SUPABASE_SERVICE_ROLE_KEY: "secret" };
  assert.equal(sessionPrice("baby-one-theme", false, await loadSessionCatalogue(env)).total, 950);
  assert.deepEqual(sent, { apikey: "public" }, "reads only what visitors can read");
  globalThis.fetch = async () => new Response("", { status: 503 });
  await assert.rejects(() => loadSessionCatalogue(env), "never charges a stale price when settings cannot be read");
});
