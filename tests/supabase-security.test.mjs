import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {supabaseFixture} from './helpers/supabase-fixture.mjs';
const admin = '10000000-0000-4000-8000-000000000001';
const customer = '10000000-0000-4000-8000-000000000002';
async function seed(db) {
  await db.exec(`INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
    ('${admin}','jatinsakhija@gmail.com','2026-12-01T00:00:00Z','{}'),
    ('${customer}','customer@example.invalid',NULL,'{"role":"admin"}');
    INSERT INTO public.user_roles(user_id,role) VALUES ('${admin}','admin');
    INSERT INTO public.customers(customer_name,phone) VALUES ('Synthetic client','9876543210');
    INSERT INTO storage.objects(bucket_id,name) VALUES ('gift-order-photos','private.jpg');`);
}
async function asRole(db, role, id = '') {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec(`SET ROLE ${role}`);
}
test('source baseline reproduces customer-data exposure and privileged mutation', async () => {
  const db = await supabaseFixture({hardened:false});
  try {
    await seed(db);
    await asRole(db, 'authenticated', customer);
    assert.equal((await db.query('SELECT * FROM public.customers')).rows.length, 1);
    assert.equal((await db.query("UPDATE public.customers SET notes='unauthorized' RETURNING id")).rows.length, 1);
    // The global policy rewrite also exposed product administration.
    await db.exec("INSERT INTO public.settings(key,value) VALUES ('synthetic-setting','{}')");
    await assert.rejects(db.query('SELECT public.generate_upcoming_reminders(7)'), /permission denied/);
    await asRole(db, 'anon');
    await db.exec("INSERT INTO public.inquiries(name,status,admin_notes) VALUES ('Synthetic forged workflow','booked','forged internal note')");
  } finally { await db.close(); }
});
test('all source migrations plus hardening enforce anon, customer and admin boundaries', async () => {
  const db = await supabaseFixture();
  try {
    await seed(db);
    await asRole(db, 'authenticated', customer);
    for (const table of ['customers','contact_notes','contact_tasks','reminders','reminder_offers','message_templates','inquiries','gift_orders','studio_jobs']) {
      assert.equal((await db.query(`SELECT * FROM public.${table}`)).rows.length, 0, table);
    }
    assert.equal((await db.query("UPDATE public.customers SET notes='unauthorized' RETURNING id")).rows.length, 0);
    await assert.rejects(db.exec("INSERT INTO public.settings(key,value) VALUES ('forbidden','{}')"), /row-level security/);
    await assert.rejects(db.query('SELECT public.generate_upcoming_reminders(7)'), /permission denied/);
    assert.equal((await db.query("SELECT * FROM storage.objects WHERE bucket_id='gift-order-photos'")).rows.length, 0);
    await assert.rejects(db.exec("INSERT INTO storage.objects(bucket_id,name) VALUES ('gallery','forbidden.jpg')"), /row-level security/);
    await assert.rejects(db.exec(`INSERT INTO public.user_roles(user_id,role) VALUES ('${customer}','admin')`), /permission denied|row-level security/);
    assert.equal((await db.query("SELECT * FROM public.user_roles WHERE role='admin'")).rows.length, 0);
    await asRole(db, 'anon');
    await assert.rejects(db.query('SELECT * FROM public.customers'), /permission denied/);
    await assert.rejects(db.query('SELECT public.generate_upcoming_reminders(7)'), /permission denied/);
    await db.exec("INSERT INTO public.inquiries(name,phone) VALUES ('Public synthetic enquiry','9876543210')");
    await assert.rejects(db.exec("INSERT INTO public.inquiries(name,status,admin_notes) VALUES ('Forged','booked','paid')"), /row-level security/);
    assert.equal((await db.query("SELECT * FROM storage.objects WHERE bucket_id='gift-order-photos'")).rows.length, 0);
    await asRole(db, 'authenticated', admin);
    assert.equal((await db.query('SELECT * FROM public.customers')).rows.length, 1);
    await db.exec("UPDATE public.customers SET notes='authorized'");
    await db.exec("INSERT INTO public.settings(key,value) VALUES ('authorized','{}')");
    assert.equal((await db.query('SELECT * FROM public.inquiries')).rows.length, 1);
    assert.equal((await db.query('SELECT * FROM storage.objects')).rows.length, 1);
    await assert.rejects(db.query('SELECT public.generate_upcoming_reminders(7)'), /permission denied/);
    await assert.rejects(db.query('SELECT public.generate_upcoming_reminders(1000000)'), /permission denied/);
    const audit = (await db.query("SELECT * FROM public.admin_audit_events WHERE table_name='customers' AND operation='UPDATE'")).rows;
    assert.equal(audit.length,1);
    assert.equal(audit[0].actor_id,admin);
    assert.ok(audit[0].changed_fields.includes('notes'));
    assert.equal(JSON.stringify(audit).includes('authorized'),false);
    await assert.rejects(db.exec('DELETE FROM public.admin_audit_events'), /permission denied/);
    await asRole(db, 'authenticated', customer);
    assert.equal((await db.query('SELECT * FROM public.admin_audit_events')).rows.length,0);
    await asRole(db, 'postgres');
    const policies = (await db.query("SELECT * FROM pg_policies WHERE qual LIKE '%(auth.uid() IS NOT NULL)%' OR with_check LIKE '%(auth.uid() IS NOT NULL)%'")).rows;
    assert.equal(policies.length, 0);
  } finally { await db.close(); }
});

test("client grants exclude truncate and profiles/settings preserve owner-scoped public boundaries", async () => {
  const db = await supabaseFixture();
  try {
    await seed(db);
    await db.exec(
      "INSERT INTO public.settings(key,value) VALUES ('maps_embed_url','\"public-map\"'),('private-admin-setting','{}') ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    );
    const visibleKeys = (
      await db.query(
        "SELECT key FROM public.settings WHERE key IN ('maps_embed_url','google_profile_share_url') ORDER BY key",
      )
    ).rows.map((r) => r.key);
    await db.exec("GRANT TRUNCATE,TRIGGER,REFERENCES ON public.customers TO anon,authenticated");
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/20261209152841_least_privilege_project_access.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await asRole(db, "authenticated", customer);
    assert.equal((await db.query("SELECT * FROM public.profiles")).rows.length, 1);
    assert.equal((await db.query("SELECT id FROM public.profiles")).rows[0].id, customer);
    assert.deepEqual(
      (await db.query("SELECT key FROM public.settings ORDER BY key")).rows.map((r) => r.key),
      visibleKeys,
    );
    for (const role of ["anon", "authenticated"])
      for (const table of ["customers", "studio_notes", "user_roles", "admin_audit_events"]) {
        const result = (
          await db.query("SELECT has_table_privilege($1,$2,'TRUNCATE') AS allowed", [
            role,
            "public." + table,
          ])
        ).rows[0];
        assert.equal(result.allowed, false, role + " " + table);
      }
    await asRole(db, "anon");
    assert.deepEqual(
      (await db.query("SELECT key FROM public.settings ORDER BY key")).rows.map((r) => r.key),
      visibleKeys,
    );
    await asRole(db, "authenticated", admin);
    assert.equal((await db.query("SELECT * FROM public.profiles")).rows.length, 2);
    assert.equal(
      (await db.query("SELECT key FROM public.settings WHERE key='private-admin-setting'")).rows
        .length,
      1,
    );
    assert.equal(
      (await db.query("SELECT count(*)::int AS count FROM public.user_roles WHERE role='admin'"))
        .rows[0].count,
      1,
    );
  } finally {
    await db.close();
  }
});
