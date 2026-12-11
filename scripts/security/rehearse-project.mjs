// Reconstruct inspected metadata in an isolated database using synthetic rows only.
import { PGlite } from "@electric-sql/pglite";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const directory = process.argv[2];
if (!directory) throw Error("Provide the private metadata baseline directory");
const read = (name) => readFile(resolve(directory, name + ".json"), "utf8").then(JSON.parse);
const [schema, policies, dependencies] = await Promise.all([
  read("schema"),
  read("policies"),
  read("dependencies"),
]);
const identifier = (value) => '"' + String(value).replaceAll('"', '""') + '"';
const literal = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const db = new PGlite();
const admin = "10000000-0000-4000-8000-000000000001",
  customer = "10000000-0000-4000-8000-000000000002";
async function role(name, id = "") {
  await db.exec("RESET ROLE");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await db.exec("SET ROLE " + name);
}
try {
  await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN BYPASSRLS;
 CREATE SCHEMA auth;CREATE SCHEMA storage;
 CREATE TABLE auth.users(id uuid primary key,email text,role text,raw_user_meta_data jsonb default '{}');
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated,service_role;
 CREATE TABLE storage.buckets(id text primary key,name text,public boolean default false,file_size_limit bigint,allowed_mime_types text[]);
 CREATE TABLE storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner uuid);
 ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;GRANT ALL ON storage.objects TO anon,authenticated,service_role;`);
  for (const type of dependencies.enums)
    await db.exec(
      "CREATE TYPE public." +
        identifier(type.name) +
        " AS ENUM (" +
        type.labels.map(literal).join(",") +
        ")",
    );
  for (const table of policies.tables) {
    const columns = schema.columns
      .filter((c) => c.table === table.name)
      .sort((a, b) => a.position - b.position);
    await db.exec(
      "CREATE TABLE public." +
        identifier(table.name) +
        " (" +
        columns
          .map(
            (c) =>
              identifier(c.name) +
              " " +
              identifier(c.type_schema) +
              "." +
              identifier(c.type) +
              (c.nullable === "NO" ? " NOT NULL" : ""),
          )
          .join(",") +
        ")",
    );
  }
  for (const fn of schema.functions) await db.exec(fn.definition);
  for (const column of schema.columns.filter(
    (c) => c.default !== null && policies.tables.some((t) => t.name === c.table),
  ))
    await db.exec(
      "ALTER TABLE public." +
        identifier(column.table) +
        " ALTER COLUMN " +
        identifier(column.name) +
        " SET DEFAULT " +
        column.default,
    );
  // Add referenced unique keys before foreign keys.
  for (const constraint of [...schema.constraints].sort(
    (a, b) =>
      Number(a.definition.startsWith("FOREIGN")) - Number(b.definition.startsWith("FOREIGN")),
  ))
    await db.exec(
      "ALTER TABLE public." +
        identifier(constraint.table) +
        " ADD CONSTRAINT " +
        identifier(constraint.name) +
        " " +
        constraint.definition,
    );
  for (const index of dependencies.indexes)
    await db.exec(index.indexdef.replace(" INDEX ", " INDEX IF NOT EXISTS "));
  for (const trigger of schema.triggers) await db.exec(trigger.definition);
  for (const trigger of dependencies.auth_triggers || []) await db.exec(trigger);
  for (const view of schema.views)
    await db.exec(
      "CREATE VIEW public." +
        identifier(view.name) +
        " WITH (security_invoker=true) AS " +
        view.definition,
    );
  for (const table of policies.tables)
    if (table.rls)
      await db.exec("ALTER TABLE public." + identifier(table.name) + " ENABLE ROW LEVEL SECURITY");
  for (const policy of [...policies.policies, ...(schema.storage_policies || [])]) {
    const roles = policy.roles.map((r) => (r === "public" ? "PUBLIC" : identifier(r))).join(",");
    await db.exec(
      "CREATE POLICY " +
        identifier(policy.policyname) +
        " ON " +
        identifier(policy.schemaname) +
        "." +
        identifier(policy.tablename) +
        " AS " +
        policy.permissive +
        " FOR " +
        policy.cmd +
        " TO " +
        roles +
        (policy.qual ? " USING (" + policy.qual + ")" : "") +
        (policy.with_check ? " WITH CHECK (" + policy.with_check + ")" : ""),
    );
  }
  for (const grant of schema.grants.filter((g) => g.table_schema === "public"))
    await db.exec(
      "GRANT " +
        grant.privileges.join(",") +
        " ON public." +
        identifier(grant.table_name) +
        " TO " +
        identifier(grant.grantee),
    );
  for (const fn of schema.functions) {
    const signature = fn.definition.match(/FUNCTION\s+([^\n]+)\n/)[1];
    // Defaults are omitted from the callable signature by using the catalogue identity.
    const identity = (
      await db.query(
        "select p.oid::regprocedure::text as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1",
        [fn.name],
      )
    ).rows;
    assert.equal(identity.length, 1, "Overload requires explicit snapshot handling " + signature);
    await db.exec(
      "REVOKE ALL ON FUNCTION " + identity[0].signature + " FROM PUBLIC,anon,authenticated",
    );
    if (fn.anon_execute)
      await db.exec("GRANT EXECUTE ON FUNCTION " + identity[0].signature + " TO anon");
    if (fn.authenticated_execute)
      await db.exec("GRANT EXECUTE ON FUNCTION " + identity[0].signature + " TO authenticated");
  }
  await db.exec(`INSERT INTO auth.users(id,email) VALUES('${admin}','owner@example.invalid'),('${customer}','customer@example.invalid');
 INSERT INTO public.user_roles(user_id,role) VALUES('${admin}','admin');
 INSERT INTO public.customers(customer_name,phone) VALUES('Synthetic client','9876543210');`);
  await role("authenticated", customer);
  assert.equal(
    (await db.query("SELECT id FROM public.customers")).rows.length,
    1,
    "Inspected exposure must reproduce before hardening",
  );
  assert.equal(
    (await db.query("SELECT has_table_privilege('anon','public.customers','TRUNCATE') AS allowed"))
      .rows[0].allowed,
    true,
  );
  await role("postgres");
  await db.exec(
    await readFile("supabase/migrations/20261209075123_production_security_controls.sql", "utf8"),
  );
  const least = await readFile(
    "supabase/migrations/20261209152841_least_privilege_project_access.sql",
    "utf8",
  );
  await db.exec(least);
  await db.exec(least);
  await role("authenticated", customer);
  assert.equal((await db.query("SELECT id FROM public.customers")).rows.length, 0);
  assert.equal(
    (await db.query("UPDATE public.customers SET notes='unauthorized' RETURNING id")).rows.length,
    0,
  );
  await assert.rejects(
    db.exec("INSERT INTO public.settings(key,value) VALUES('forbidden','{}')"),
    /row-level security/,
  );
  assert.equal((await db.query("SELECT id FROM public.profiles")).rows.length, 1);
  await assert.rejects(
    db.query("SELECT public.studio_customer_note_profile('00000000-0000-4000-8000-000000000099')"),
    /admin access required/,
  );
  for (const client of ["anon", "authenticated"])
    assert.equal(
      (
        await db.query("SELECT has_table_privilege($1,'public.customers','TRUNCATE') AS allowed", [
          client,
        ])
      ).rows[0].allowed,
      false,
    );
  await role("authenticated", admin);
  assert.equal((await db.query("SELECT id FROM public.customers")).rows.length, 1);
  await db.exec("UPDATE public.customers SET notes='authorized'");
  await db.exec(
    "INSERT INTO public.studio_notes(note,note_date) VALUES('Synthetic 9876543210 8x12',current_date)",
  );
  const id = (await db.query("SELECT id FROM public.customers")).rows[0].id;
  assert.equal(
    (await db.query("SELECT public.studio_customer_note_profile($1) AS profile", [id])).rows[0]
      .profile.note_count,
    1,
  );
  await role("postgres");
  assert.equal(
    (await db.query("SELECT count(*)::int AS n FROM public.user_roles WHERE role='admin'")).rows[0]
      .n,
    1,
  );
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int AS n FROM pg_policies WHERE qual LIKE '%(auth.uid() IS NOT NULL)%' OR with_check LIKE '%(auth.uid() IS NOT NULL)%'",
      )
    ).rows[0].n,
    0,
  );
  const report = {
    classification: "REAL_POSTGRES_ENGINE_RECONSTRUCTED_METADATA_SYNTHETIC_ROWS",
    projectRef: policies.project_ref,
    tables: policies.tables.length,
    policiesBefore: policies.policies.length,
    customerIsolation: true,
    adminAccess: true,
    clientTruncate: false,
    noteContactProfilePreserved: true,
    ownerRolesPreserved: true,
    leastPrivilegeReplay: true,
    applicationDataCopied: false,
    engine: (await db.query("SELECT version() AS version")).rows[0].version,
    limitation:
      "Managed auth/storage services and generated-column behavior are outside this local role-policy rehearsal",
  };
  await writeFile(
    "security-results/selected-project-rehearsal.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.close();
}
