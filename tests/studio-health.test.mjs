import assert from "node:assert/strict";
import test from "node:test";
import { onRequestGet } from "../functions/api/studio/health.js";

test("configuration probe fails closed with a missing or reused scheduler secret", async () => {
  const env = {
    EVENT_ENGINE_V2_ENABLED: "true",
    SUPABASE_URL: "https://example.invalid",
    EVENT_GALLERY_SECRET: "test".repeat(10),
    SUPABASE_SERVICE_ROLE_KEY: "s".repeat(40),
    CLOUD_PROCESSOR_URL: "https://worker.invalid",
    CLOUD_PROCESSOR_SECRET: "w".repeat(40),
  };
  for (const key of [undefined, env.SUPABASE_SERVICE_ROLE_KEY, env.CLOUD_PROCESSOR_SECRET]) {
    assert.equal(onRequestGet({ env: { ...env, CLOUD_RECONCILE_SECRET: key } }).status, 503);
  }
  const response = onRequestGet({ env: { ...env, CLOUD_RECONCILE_SECRET: "t".repeat(40) } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(await response.text(), '{"genesis":"configured"}');
});
