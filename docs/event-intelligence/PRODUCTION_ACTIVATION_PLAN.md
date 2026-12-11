# Rajmoti Event Intelligence — Production Activation, Backup & Rollback Plan

**Target Environment:** `rajmotistudio.in` (Cloudflare Pages + Supabase project `clxtxzeqzckgplwsotgh`)
**Reference Commit:** `2c4a45b` (PR #33) + Stage 1/2 Activation Patch

---

## 1. Pre-Migration Backup Plan (Mandatory Before Running SQL)

1. **Supabase Logical Backup / Metadata Snapshot:**
   - In Supabase Dashboard (`clxtxzeqzckgplwsotgh`) → **Database → Backups**, verify the latest automated daily backup or trigger a manual snapshot if on a paid plan.
   - Export current schema + policies before applying migrations:
     ```bash
     pg_dump --schema-only --no-owner --no-privileges "$SUPABASE_DB_URL" > rajmoti_pre_event_v2_schema.sql
     ```
   - Capture row counts of critical existing tables (`customers`, `bookings`, `studio_jobs`, `gift_orders`, `images`, `user_roles`) so post-migration parity can be verified.

2. **Cloudflare Pages Rollback Anchor:**
   - Record the currently active Cloudflare Pages Deployment ID before updating environment variables or redeploying.

---

## 2. Reviewed SQL Migration Plan

Apply the 5 pending Dec 11 migrations in **strict chronological order** via Supabase Dashboard → SQL Editor (or authenticated `supabase db push` after reconciling `supabase_migrations.schema_migrations`):

| Order | Migration File | Purpose | Destructive? |
|---|---|---|---|
| 1 | `20261211160000_rajmoti_admin_allowlist.sql` | Restricts `public.has_role(..., 'admin')` to `jatinsakhija@gmail.com`, `rajmotistudio@gmail.com`, `pankajsakhija44@gmail.com` with confirmed emails; ensures `handle_new_user()` only creates customer profiles | No (function replacement only; preserves existing rows) |
| 2 | `20261211170000_private_event_foundation.sql` | Creates core Event Intelligence tables (`event_projects`, `event_ceremonies`, `event_media_assets`, `event_asset_locations`, `event_media_derivatives`, `event_collections`, `event_collection_assets`, `event_processing_jobs`, `storage_connections`, `event_storage_roots`, `event_storage_oauth_states`, `guest_sessions`, `guest_asset_grants`, `event_delivery_audit`, `event_legacy_mappings`, `upload_sessions`) and strict RLS | No (additive `CREATE TABLE`) |
| 3 | `20261211171000_event_collections.sql` | Adds normalized many-to-many collection helpers, composite indexes, and `event_collection_assets` constraints | No (additive) |
| 4 | `20261211172000_private_shared_storage.sql` | Creates `event_storage_objects` and Drive/OneDrive shared storage metadata | No (additive) |
| 5 | `20261211173000_local_quality_worker.sql` | Creates `event_worker_sessions` and `event_analysis_results` with non-biometric defaults | No (additive) |

*(Note: `20261209152841_least_privilege_project_access.sql` was already applied during the Dec 9 security repair.)*

---

## 3. Cloudflare Pages Environment Configuration (Names Only)

In **Cloudflare Dashboard → Workers & Pages → `rajmoti-studio` → Settings → Variables and Secrets (Production)**:

| Variable | Required Value / Source | Notes |
|---|---|---|
| `SUPABASE_URL` | `https://clxtxzeqzckgplwsotgh.supabase.co` | Must match `src/lib/backend-project.json` |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_vfdQIjZz6FPaIFZRNPNxmA_Ss-YJ6mu` | Public browser key |
| `SUPABASE_SERVICE_ROLE_KEY` | *(Secret from Supabase Project Settings → API)* | Server-only; never `VITE_*` |
| `EVENT_GALLERY_SECRET` | *(32+ char random secret)* | Server-only token encryption key |
| `EVENT_DRIVE_CLIENT_ID` | *(Google Cloud OAuth Client ID)* | Authorized redirect: `https://rajmotistudio.in/api/event-drive-callback` |
| `EVENT_DRIVE_CLIENT_SECRET` | *(Google Cloud OAuth Client Secret)* | Server-only |
| `EVENT_ONEDRIVE_CLIENT_ID` | *(Optional — Microsoft Entra App ID)* | Authorized redirect: `https://rajmotistudio.in/api/storage/callback/onedrive` |
| `EVENT_ONEDRIVE_CLIENT_SECRET` | *(Optional — Microsoft Entra Secret)* | Server-only |
| `EVENT_ENGINE_V2_ENABLED` | `true` | **Enable ONLY after Step 2 SQL migrations pass** |

After saving variables, trigger a **Production Redeploy** in Cloudflare Pages.

---

## 4. Rollback Procedure

### A. Immediate Feature Rollback (Zero Data Loss, < 1 minute)
1. Set `EVENT_ENGINE_V2_ENABLED` to `false` in Cloudflare Pages Production variables and redeploy (or roll back to the recorded Cloudflare Pages Deployment ID).
2. All public storefront, gifting, and existing admin workflows continue unaffected.

### B. Database Schema Rollback (Only if Additive Tables Must Be Removed)
Because all 5 migrations are additive (except `20261211160000_rajmoti_admin_allowlist.sql` which hardens `has_role`), **never drop `public.has_role` or restore broad policies**. If you must remove the new event tables before any production data exists:
```sql
BEGIN;
DROP TABLE IF EXISTS
  public.event_analysis_results,
  public.event_worker_sessions,
  public.event_storage_objects,
  public.upload_sessions,
  public.event_legacy_mappings,
  public.event_delivery_audit,
  public.guest_asset_grants,
  public.guest_sessions,
  public.event_storage_oauth_states,
  public.event_storage_roots,
  public.storage_connections,
  public.event_processing_jobs,
  public.event_collection_assets,
  public.event_collections,
  public.event_media_derivatives,
  public.event_asset_locations,
  public.event_media_assets,
  public.event_ceremonies,
  public.event_projects
CASCADE;
COMMIT;
```
