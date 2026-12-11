import {PGlite} from '@electric-sql/pglite';
import {readdir, readFile} from 'node:fs/promises';

// PostgreSQL executes the real migration history. Only managed-platform schemas
// are stubbed. Every test connection switches to non-owner database roles.
export async function supabaseFixture({hardened = true} = {}) {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE SCHEMA storage;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, confirmed_at timestamptz, raw_user_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth, public, storage TO anon, authenticated, service_role;
    CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean DEFAULT false,
      file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text, owner uuid);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    GRANT ALL ON storage.objects TO authenticated, service_role;
    GRANT SELECT ON storage.objects TO anon;
  `);
  const directory = new URL('../../supabase/migrations/', import.meta.url);
  for (const name of (await readdir(directory)).sort()) {
    if (!hardened && ((name.startsWith('20261209') || name.startsWith('20261211')) || name.startsWith('20261211160000'))) continue;
    try { await db.exec(await readFile(new URL(name, directory), 'utf8')); }
    catch (error) { await db.close(); throw Error(`Migration ${name}: ${error.message}`); }
  }
  return db;
}
