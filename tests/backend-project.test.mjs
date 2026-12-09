import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import project from "../src/lib/backend-project.json";
const source = await readFile(new URL("../src/lib/backend-mode.ts", import.meta.url), "utf8");
async function mode(env) {
  const code = source
    .replace(
      /^import project[^\n]+\n/,
      "const project=" + JSON.stringify(project) + ";\nconst env=" + JSON.stringify(env) + ";\n",
    )
    .replaceAll("import.meta.env", "env");
  return import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
}
test("the selected website project is the default live frontend and matches CLI configuration", async () => {
  const defaults = await mode({});
  assert.equal(defaults.liveBackend, true);
  assert.equal(defaults.backendConfigured, true);
  assert.equal(new URL(defaults.backendUrl).hostname, project.projectRef + ".supabase.co");
  assert.equal(project.projectRef, "clxtxzeqzckgplwsotgh");
  assert.match(defaults.backendKey, /^sb_publishable_/);
  const config = await readFile(new URL("../supabase/config.toml", import.meta.url), "utf8");
  assert.ok(config.includes('project_id = "' + project.projectRef + '"'));
  assert.equal(JSON.stringify(project).includes("sb_secret_"), false);
});
test("explicit demo and synthetic staging configuration retain their supported entry points", async () => {
  assert.equal((await mode({ VITE_DATA_MODE: "demo" })).liveBackend, false);
  const staging = await mode({
    VITE_DATA_MODE: "supabase",
    VITE_SUPABASE_URL: "https://qa-auth.invalid",
    VITE_SUPABASE_PUBLISHABLE_KEY: "synthetic-key",
  });
  assert.equal(staging.backendUrl, "https://qa-auth.invalid");
  assert.equal(staging.backendKey, "synthetic-key");
  assert.equal(staging.studioConnected, true);
});

test("partial environment overrides cannot mix credentials from different projects", async () => {
  for (const env of [
    { VITE_SUPABASE_URL: "https://qa-auth.invalid" },
    { VITE_SUPABASE_PUBLISHABLE_KEY: "synthetic-key" },
  ]) {
    const selected = await mode(env);
    assert.equal(selected.backendConfigured, false);
    assert.equal(selected.studioConnected, false);
  }
});
