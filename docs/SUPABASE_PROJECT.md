# Selected website backend and admin connections

Reviewed 9 December 2026.

## Project selection

The website project is `clxtxzeqzckgplwsotgh`, at `https://clxtxzeqzckgplwsotgh.supabase.co`. The frontend defaults, `.env.example` and `supabase/config.toml` now use that selection. The recorded publishable key is public browser configuration. Privileged service credentials remain server-only.

Explicit frontend URL/key overrides must supply a complete pair. Existing deployment overrides can still select another project. The admin connection page compares the actual server URL with the frontend URL and shows a mismatch. Changing local configuration does not update Cloudflare bindings or establish a CLI remote link.

## Live inventory and repair

The authenticated dashboard showed PostgreSQL 17.12, 42 public tables with RLS, 76 public policies, five storage policies, 23 public functions, two invoker-security views, zero storage buckets, one Auth user and one existing administrator. The two views are `studio_note_contact_candidates` and `studio_note_contact_links`. Additional contact-note import and decision tables were present beyond the historical repository migration set.

A restricted metadata backup was captured before the repair. It contains schema, grants, policies, functions, views, triggers, indexes and default privileges. It contains no customer rows or photographs. The metadata is kept separately from this repository because the old definitions describe vulnerable access rules. A complete data restore requires the owner's independent database backup.

The user approved a guarded live transaction containing `20261209075123_production_security_controls.sql` and `20261209152841_least_privilege_project_access.sql`. The transaction checked the server-derived policy fingerprint, administrator count, table existence and original row counts before commit.

The live verification receipt recorded the following results at 21:18 IST on 9 December 2026.

| Check | Result |
|---|---|
| Public tables / RLS-enabled tables | 43 / 43 |
| Invoker-security views | 2 |
| Business-table audit triggers | 18 |
| Existing administrator roles | 1, preserved |
| Broad signed-in-only policies | 0 |
| Client roles with table TRUNCATE privileges | 0 |
| Anonymous audit read or audit-function execution | Denied |
| Client audit insertion | Denied |
| Email-derived administrator registration | Removed |
| Existing table row counts | Preserved within the transaction |

The final policy fingerprint was `2866fd6f1afdcc646a5ebfb3f3700518778a02b5657b28a70e7c8f6c77ae007c`.

A local reconstruction used the inspected definitions and synthetic rows to reproduce ordinary-user data exposure, apply the repairs, and verify owner access, customer isolation, profile/settings boundaries, removal of TRUNCATE, migration replay and phone-linked note profiling. PGlite runs PostgreSQL 19, so this rehearsal does not exercise managed Auth/Storage or all generated-column behavior. The live repair separately checked PostgreSQL 17 metadata and preservation guards. No production destructive test was run.

Rehearse against the restricted metadata directory with the following command.

```bash
node scripts/security/rehearse-project.mjs /path/to/restricted-baseline
```

The inspected project had no `supabase_migrations.schema_migrations` table. The approved dashboard repair does not reconcile that history. Reconcile the live baseline before running a historical `db push`. Optional private-gallery and Genesis catalog schemas remain review candidates awaiting staging validation.

## Admin connection experience

The header Connect button opens `/admin/settings?tab=connections`. Cards show table-read checks, the current project, server order-database readiness, private gift storage bindings, project alignment and private photo account setup. Each database check retains its individual result. Refresh and Test database let the owner retry.

Drive and OneDrive setup dialogs show missing server requirements and a copyable OAuth callback URL. Once configured, the actual owner-authorized POST endpoint creates encrypted PKCE state and returns the official provider authorization destination. The browser checks the destination host before navigation. Account status reflects a saved connection record. Provider health and speed still require real validation. Browser regression caught an account-list query ordering by an ungranted column. Ordering now uses granted display-name/id metadata, and a native owner/customer/anonymous test verifies the response omits encrypted tokens. The tablet header overflow was corrected and checked at four widths.

The diagnostics return configuration readiness without credentials. They do not provision accounts, storage or R2. New private event delivery keeps R2 optional pending separate Drive and OneDrive benchmarks and storage/billing review. The existing direct-UPI gifting workflow retains its own private-storage requirements.

## Verification limits and operational observations

Supabase connector calls remained denied for this project. The signed-in official dashboard provided authorized inventory and repair access. Cloudflare deployment configuration, MFA/OTP settings, real provider OAuth callbacks and Drive/OneDrive throughput remain unverified.

An initial preflight SELECT used an ambiguous role column. It was qualified before changes. A later comparison correctly refused differently formatted policy text from the browser. The guard was replaced with a canonical server-derived SHA-256 fingerprint. A read-only receipt attempt encountered the dashboard's automatic RLS prompt and failed on an uppercase schema name. A plain verification SELECT then returned the successful receipt above.

The official Supabase CLI created the migration scaffold, then automatic approval review stopped an attempted PostHog telemetry request. The CLI was not retried. SQL preparation continued locally and the approved repair used the authenticated dashboard.

## Release and rollback

1. Review PR 32, the current exact-head security checks and the frontend/server project values.
2. Back up production data independently. Reconcile migration history and rehearse any remaining schema work in staging.
3. Set the matching frontend build URL/publishable key and server URL/publishable key. Put service-role and OAuth secrets only in server bindings. Validate the owner account before rollout.
4. Check the Connect page, customer/notes workflows, checkout, UPI-pending state, portfolio, uploads and admin edits against the intended environment. Configure missing buckets privately and test object policies before relying on upload success.
5. Keep private-delivery activation behind its existing gate until schema and real accounts pass. Measure providers separately and retain the permanent event URL across provider changes.

For a frontend regression, restore the previous Cloudflare deployment and its recorded environment configuration. For database-access regressions, use a reviewed forward policy repair against the captured metadata and current grants. Reinstating the old broad policies would restore the confirmed vulnerabilities. Existing customer rows were preserved and the repair adds an append-only audit table.
