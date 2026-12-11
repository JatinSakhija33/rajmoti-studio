import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import emails from "../shared/rajmoti-admin-emails.json";
import { verifiedAdminIdentity, allowedAdminEmail } from "../functions/_lib/admin-access.js";
import { requireOwner } from "../functions/_lib/security.js";
import { supabaseFixture } from "./helpers/supabase-fixture.mjs";

const confirmed = "2026-12-01T00:00:00Z";
const ids = Array.from({ length: 5 }, (_, index) =>
  `10000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`);
const migration = new URL("../supabase/migrations/20261211160000_rajmoti_admin_allowlist.sql", import.meta.url);

test("fixed identities reject aliases, unverified email and editable metadata", async () => {
  assert.deepEqual(emails, ["jatinsakhija@gmail.com", "rajmotistudio@gmail.com", "pankajsakhija44@gmail.com"]);
  for (const email of emails) assert.equal(verifiedAdminIdentity({ email, email_confirmed_at: confirmed }), true);
  assert.equal(verifiedAdminIdentity({ email: " RAJMOTISTUDIO@GMAIL.COM ", email_confirmed_at: confirmed }), true);
  for (const user of [
    { email: emails[0], confirmed_at: confirmed },
    { email: emails[0], email_confirmed_at: null },
    { email: emails[0], email_confirmed_at: "invalid" },
    { email: emails[0], email_confirmed_at: confirmed, is_anonymous: true },
    { email: "outsider@example.invalid", email_confirmed_at: confirmed, user_metadata: { email: emails[0], role: "admin" } },
    { email: "jatinsakhija+alias@gmail.com", email_confirmed_at: confirmed },
    { email: "jаtinsakhija@gmail.com", email_confirmed_at: confirmed },
  ]) assert.equal(verifiedAdminIdentity(user), false);
  assert.equal(allowedAdminEmail("outsider@example.invalid"), false);
  const sql = await readFile(migration, "utf8");
  assert.deepEqual([...sql.matchAll(/'([a-z0-9]+@gmail\.com)'/g)].map((match) => match[1]), emails);
});

test("server requires approved verified identity and a separately assigned administrator role", async () => {
  const previous = globalThis.fetch;
  let user = { id: ids[0], email: emails[0], email_confirmed_at: confirmed }, role = true;
  const env = { SUPABASE_URL: "https://admin-test.invalid", SUPABASE_PUBLISHABLE_KEY: "synthetic-public" };
  globalThis.fetch = async (input) => String(input).includes("/auth/v1/user")
    ? Response.json(user) : Response.json(role ? [{ role: "admin" }] : []);
  const request = new Request("https://rajmotistudio.in/api/owner/orders", { headers: { Authorization: "Bearer synthetic-session" } });
  try {
    assert.equal(await requireOwner(request, env), emails[0]);
    role = false;
    await assert.rejects(requireOwner(request, env), (error) => error.status === 403);
    role = true;
    for (const change of [
      { email: "outsider@example.invalid" },
      { email: emails[0], email_confirmed_at: null, confirmed_at: confirmed },
      { email: "other@example.invalid", email_confirmed_at: confirmed, user_metadata: { email: emails[0], role: "admin" } },
    ]) {
      user = { ...user, ...change };
      await assert.rejects(requireOwner(request, env), (error) => error.status === 403);
    }
  } finally { globalThis.fetch = previous; }
});

async function asUser(db, id) {
  await db.exec("RESET ROLE");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await db.exec("SET ROLE authenticated");
}

test("database RLS rejects injected signup roles and limits existing administrators without deleting records", async () => {
  const db = await supabaseFixture();
  try {
    await db.query("insert into auth.users(id,email,email_confirmed_at,confirmed_at,raw_user_meta_data) values($1,$2,$3,$3,'{}'),($4,$5,NULL,$3,'{}'),($6,$7,$3,$3,'{}'),($8,'outsider@example.invalid',$3,$3,'{}'),($9,'customer@example.invalid',NULL,NULL,$10)",
      [ids[0], emails[0], confirmed, ids[1], emails[1], ids[2], emails[2], ids[3], ids[4], JSON.stringify({ role: "admin", email: emails[0], email_confirmed_at: confirmed })]);
    assert.equal((await db.query("select * from public.user_roles where user_id=any($1::uuid[])", [ids])).rows.length, 0);
    await db.query("insert into public.user_roles(user_id,role) values($1,'admin'),($2,'admin'),($3,'admin'),($4,'user')", [ids[0], ids[1], ids[3], ids[4]]);
    await db.exec("insert into public.customers(customer_name,phone) values('Synthetic restricted record','9999999999')");
    const allowed = [];
    for (const id of ids) {
      await asUser(db, id);
      allowed.push((await db.query("select public.has_role($1,'admin') as allowed", [id])).rows[0].allowed);
      assert.equal((await db.query("select * from public.customers")).rows.length, id === ids[0] ? 1 : 0);
      await assert.rejects(db.query("select public.rajmoti_admin_email_allowed($1)", [emails[0]]), /permission denied/);
    }
    assert.deepEqual(allowed, [true, false, false, false, false]);
    await db.exec("RESET ROLE");
    assert.equal((await db.query("select public.has_role($1,'user') as allowed", [ids[4]])).rows[0].allowed, true);
    const before = (await db.query("select count(*)::int n from public.user_roles")).rows[0].n;
    await db.exec(await readFile(migration, "utf8"));
    assert.equal((await db.query("select count(*)::int n from public.user_roles")).rows[0].n, before);
    await db.query("update auth.users set email='changed@example.invalid' where id=$1", [ids[0]]);
    await asUser(db, ids[0]);
    assert.equal((await db.query("select * from public.customers")).rows.length, 0);
  } finally { await db.close(); }
});

test("browser checks fresh identity, production demo denies administration and signup confers no role", async () => {
  const hook = await readFile(new URL("../src/lib/use-auth.tsx", import.meta.url), "utf8");
  const auth = await readFile(new URL("../src/routes/auth.tsx", import.meta.url), "utf8");
  const helper = await readFile(new URL("../src/lib/admin-auth.functions.ts", import.meta.url), "utf8");
  assert.match(hook, /supabase\.auth\.getUser\(\)/);
  assert.match(hook, /verifiedAdminIdentity\(data\.user\)/);
  assert.match(hook, /user: null,[\s\S]*session: null,[\s\S]*isAdmin: false/);
  assert.match(helper, /verifiedAdminIdentity\(user\)/);
  const signup = auth.split('mode === "signup"')[1].split('} else {')[0];
  assert.doesNotMatch(signup, /navigate\(|ensureStudioAdmin\(/);
  assert.doesNotMatch(auth, /Create studio account/);
});
