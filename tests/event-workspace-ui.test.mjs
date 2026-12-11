import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import ts from "typescript";
import { favoriteStore } from "../public/guest/favorites.js";
import { onRequestGet as listAssets } from "../functions/api/owner/events/[eventId]/assets.js";
const eventId = "10000000-0000-4000-8000-000000000001";
const ids = [1, 2, 3].map((n) => "20000000-0000-4000-8000-" + String(n).padStart(12, "0"));
test("favorites are scoped, bounded and survive storage denial", () => {
  const values = new Map(),
    storage = {
      getItem: (key) => values.get(key),
      setItem: (key, value) => values.set(key, value),
    };
  const store = favoriteStore("a".repeat(32), storage);
  assert.equal(store.toggle(ids[0]), true);
  assert.equal(favoriteStore("a".repeat(32), storage).has(ids[0]), true);
  assert.equal(favoriteStore("b".repeat(32), storage).has(ids[0]), false);
  assert.throws(() => store.toggle("../bad"));
  for (let index = 1; index < 500; index++)
    store.toggle("30000000-0000-4000-8000-" + String(index).padStart(12, "0"));
  assert.throws(() => store.toggle(ids[1]), /500/);
  const denied = favoriteStore("c".repeat(32), {
    getItem() {
      throw Error("denied");
    },
    setItem() {
      throw Error("denied");
    },
  });
  assert.equal(denied.toggle(ids[2]), true);
  denied.clear();
  assert.equal(denied.has(ids[2]), false);
});
test("QR artwork retains the stable locator and escapes labels", async () => {
  const source = await readFile(new URL("../src/lib/event-qr.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const module = { exports: {} };
  new Script(code).runInNewContext({
    module,
    exports: module.exports,
    require: createRequire(import.meta.url),
    URL,
    Blob,
    setTimeout,
    window: { location: { origin: "https://rajmotistudio.in" } },
  });
  const first = await module.exports.eventQrArtwork("a".repeat(32), "<script>label</script>", "");
  const second = await module.exports.eventQrArtwork("a".repeat(32), "renamed", "");
  assert.equal(first.publicUrl, second.publicUrl);
  assert.equal(first.publicUrl, "https://rajmotistudio.in/e/" + "a".repeat(32));
  assert.equal(first.svg.includes("<script>"), false);
  assert.equal(first.svg.includes("invitation="), false);
  assert.equal(typeof module.exports.downloadQrPng, "function");
  const preview = await module.exports.eventQrArtwork(
    "a".repeat(32),
    "preview",
    "",
    "https://test.invalid",
  );
  assert.match(preview.svg, /TEST QR/);
});
test("owner asset cursor pages stay event scoped and bound input", async () => {
  const old = globalThis.fetch,
    observed = [];
  const env = {
    EVENT_ENGINE_V2_ENABLED: "true",
    SUPABASE_URL: "https://event-ui-db.invalid",
    SUPABASE_PUBLISHABLE_KEY: "synthetic",
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input)),
      bearer = new Headers(init.headers).get("Authorization");
    if (url.pathname === "/auth/v1/user")
      return Response.json({
        id: eventId,
        email: "rajmotistudio@gmail.com",
        email_confirmed_at: "2026-12-01T00:00:00Z",
      });
    if (url.pathname === "/rest/v1/user_roles")
      return Response.json(bearer === "Bearer owner" ? [{ role: "admin" }] : []);
    assert.equal(url.pathname, "/rest/v1/event_media_assets");
    assert.equal(url.searchParams.get("event_id"), "eq." + eventId);
    assert.equal(url.searchParams.get("order"), "id");
    observed.push(url);
    const after = url.searchParams.get("id")?.slice(3);
    return Response.json(
      ids
        .filter((id) => !after || id > after)
        .map((id) => ({ id, filename: "synthetic.jpg", ingestion_state: "ready" })),
    );
  };
  const request = (query = "", token = "owner") =>
    listAssets({
      env,
      params: { eventId },
      request: new Request("https://test.invalid/api/owner/events/" + eventId + "/assets" + query, {
        headers: { Authorization: "Bearer " + token },
      }),
    });
  try {
    const first = await (await request("?limit=2")).json();
    assert.equal(first.assets.length, 2);
    assert.equal(first.cursor, ids[1]);
    assert.equal(observed[0].searchParams.get("limit"), "3");
    const next = await (await request("?limit=2&cursor=" + first.cursor)).json();
    assert.equal(next.assets[0].id, ids[2]);
    assert.equal(next.cursor, null);
    for (const query of ["?limit=0", "?limit=101", "?cursor=foreign"])
      assert.equal((await request(query)).status, 400);
    const count = observed.length;
    assert.equal((await request("", "customer")).status, 403);
    assert.equal(observed.length, count);
  } finally {
    globalThis.fetch = old;
  }
});
