# Genesis V1 • Rajmoti pilot release checklist

## Review before merging

Base `2c4a45b` is an ancestor of development snapshot `49f7404`. The snapshot changes 43 files including the earlier production-activation changes, CI and scanner installer. The working tree hash for that snapshot was `2aff71d9eabbecd6d2dadaa2a1bbaabd92b92b7b`. No push or pull-request workflow run was returned for that SHA at review time. Security gates trigger on a PR, manual dispatch or a push to main.

- [ ] Run security gates on the final reviewed revision. Check the Pages Functions build, Docker startup, migration rehearsal and guest authorization tests. Review any further diff since the snapshot. Keep the existing commit history.
- [ ] Confirm the GitHub-to-Pages production branch and Render auto-deploy settings. Record both working deployment IDs and the rollback build configuration. Hold production deployment while reviewing migrations and matching server credentials. Separate preview and production credentials, origins, test files and databases. A real staging host and isolated database have to exist before running hosted staging tests.
- [ ] Test the first 50 authorized photos and a recovery cycle before customer use. Treat larger steps as separate capacity tests. Confirm a manually approved collection works with Render asleep. Free Render is a pilot dependency and the provider advises against production workloads. Keep the manual delivery path available. [Render Free](https://render.com/docs/free)

## Database order

The 12 December read-only project check found 43 public tables, one verified administrator, existing customer, booking and role prerequisites, no canonical event tables, no reconciled migration ledger, the three required extensions installed, zero scheduled jobs and no named scheduler credential. Repeat the checks immediately before applying changes. The December 9 security repairs are baseline prerequisites. Preserve role assignments, row counts, schema, functions, grants and policies in a restricted pre-change backup. Complete a restore drill first.

Use the following files in `supabase/migrations/` in order on a matching disposable baseline. Apply to the intended project only after separate review. Use one file per transaction as provided and stop on error. Record each successful version and checksum externally if the migration ledger is still absent. On retries reconcile the live objects and last committed version first. The foundation intentionally refuses pre-existing event tables. A blanket historical migration replay risks existing data.

| Order | File | Verify |
| --- | --- | --- |
| 1 | `20261211160000_rajmoti_admin_allowlist.sql` | Existing verified admin retains access. Signup grants no admin role. |
| 2 | `20261211170000_private_event_foundation.sql` | Canonical event, upload, provider, session and audit tables with RLS. |
| 3 | `20261211171000_event_collections.sql` | Collection ownership, event-scoped memberships and invitation RPCs. |
| 4 | `20261211172000_private_shared_storage.sql` | Private shared objects and pending/ready ingestion. |
| 5 | `20261211173000_local_quality_worker.sql` | Jobs, worker sessions and result storage. |
| 6 | `20261212010000_cloud_sessions.sql` | Creator-bound session renewal. New events require one create_project audit entry. |
| 7 | `20261212011000_event_archive_limits.sql` | Both byte constraints replaced, upper bound 26,214,400. Schedule for low activity because ALTER TABLE takes locks. |
| 8 | `20261212012000_cloud_queue.sql` | Verification trigger, eligible queue, lease-bound media RPC. |
| 9 | `20261212013000_cloud_reconciliation.sql` | Private cursor, operator repair and server-only readiness RPC. |

Check for later reviewed migrations separately. Recheck admin and customer access and baseline counts after migration. The historical admin connections probe covers seven tables only. Check the worker functions and scheduler independently.

## Configure the matching deployments

| Setting | Staging | Production after approval |
| --- | --- | --- |
| Pages origin | `https://staging.rajmotistudio.in` | `https://rajmotistudio.in` |
| Supabase | Isolated rehearsal project | `https://clxtxzeqzckgplwsotgh.supabase.co` |
| Render callback | `https://staging.rajmotistudio.in/api/studio/cloud-worker` | `https://rajmotistudio.in/api/studio/cloud-worker` |
| Render `CLOUD_WORKER_STAGING_HOST` | `staging.rajmotistudio.in` | Unset |

1. **Render** — Use the existing Free Docker web service, one instance, exact reviewed commit, root directory `genesis/vision`, Dockerfile path `./Dockerfile`, build context `.`, and default image command. Leave the port to Render. The Python server binds `0.0.0.0:$PORT`. Set health path `/health`. Set `CLOUD_WORKER_ENDPOINT` to the callback above. Keep `CLOUD_WORKER_ALLOW_LOCAL` unset. Use `CLOUD_WORKER_CONCURRENCY=1`, `CLOUD_WORKER_MAX_BATCH=25`, `CLOUD_WORKER_EVENT_BUDGET=5000`, and `CLOUD_WORKER_TIMEOUT_SECONDS=240`. Store a dedicated high-entropy `CLOUD_PROCESSOR_SECRET` of at least 32 characters in Render and Pages only. Render needs no Google OAuth or Supabase credentials. Verify the image runs as worker and health reports quality-only with biometrics false. [Docker](https://render.com/docs/docker) · [Root directory](https://render.com/docs/monorepo-support) · [Port](https://render.com/docs/web-services)
2. **Cloudflare Pages** — Keep the existing project and storefront bindings. Node 22, `npm run build`, output `dist`. Public build variables are `VITE_DATA_MODE=supabase`, `VITE_PUBLIC_SITE_URL`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Set matching runtime `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Store `SUPABASE_SERVICE_ROLE_KEY` as an encrypted Pages secret. Set `CLOUD_PROCESSOR_URL` to the exact HTTPS Render service origin without a path. Pages appends `/process-event`. Leave Cloud Run service-account settings unset. Preserve private cache bypass on API and guest routes. Set `EVENT_FACE_SEARCH_ENABLED`, `EVENT_FACE_INDEXING_ENABLED`, `FACE_MODEL_COMMERCIAL_APPROVED` and `GENESIS_QUOTAS_ENABLED` to `false`. [Pages secrets](https://developers.cloudflare.com/pages/functions/bindings/)
3. **Google Drive** — Enable Drive API in the existing OAuth project. Register the exact Pages origin plus `/api/event-drive-callback` for each environment. Set Pages secrets `EVENT_DRIVE_CLIENT_ID` and `EVENT_DRIVE_CLIENT_SECRET`. Use the default callback and `drive.file` scope. Preserve `EVENT_GALLERY_SECRET` and the active `EVENT_STORAGE_KEY_VERSION` with its matching encryption key. For a fresh setup use `v1` and a separate `EVENT_STORAGE_KEY_V1` of at least 32 random characters. Replacing an existing v1 fallback key can strand encrypted tokens. Check OAuth publishing status. External Testing refresh tokens for this scope expire after seven days. [Google OAuth](https://developers.google.com/identity/protocols/oauth2#expiration)
4. **Scheduler** — Verify pg_cron, pg_net and Vault. In the intended database use `scripts/event-intelligence/provision-scheduler-key.sql`. Copy the generated `cloud_reconcile_secret` from the restricted Vault UI directly to the matching Pages secret `CLOUD_RECONCILE_SECRET`. Keep this value distinct from the processor and service role secrets. Exclude values from chat, logs and source. Set `EVENT_ENGINE_V2_ENABLED=true` after schema verification and redeploy Pages with secrets in place. Through `/admin/events` connect Drive, verify the private root and exercise an empty event. [Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions)
5. **Install last** — In the same operator SQL session as `scripts/event-intelligence/install-cloud-reconciliation.sql`, first set `studio.reconcile_origin` to the intended exact HTTPS Pages origin. For example, use `SET studio.reconcile_origin = 'https://staging.rajmotistudio.in';` for staging. Confirm exactly one active `studio-quality-reconciliation` job every minute. Verify idle ticks emit zero HTTP calls. For missed dispatch, verify the database job transitions to done through Pages and Render with the studio computer off. Cron success alone establishes only SQL execution.

## Capacity and rollback

Each distinct fresh upload currently costs at least `ceil(original MiB / 1.25) + 4` Pages requests for preparation, status, chunks, one preview and finalization. Worker claim, original fetch and result add three, plus one for a large photo's preview. Thus 5,000 × 25 MiB would take at least 140,000 calls before guest traffic or retries. Free Pages Functions and Workers share 100,000 requests per UTC day. Check existing use, CPU and provider quotas at every step. Split oversized rehearsals across UTC days. Keep Render idle between events and watch workspace usage and suspension notices. [Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

To pause automated processing, unschedule with `select cron.unschedule('studio-quality-reconciliation');` as the installing operator, remove the Pages processor URL and redeploy. Previously verified original and preview pairs can still be approved and published manually. Large new originals above 10 MiB require the configured worker. If access is in doubt, pause publication, revoke invitations, disable `EVENT_ENGINE_V2_ENABLED` and redeploy. Restore prior Pages and Render versions together with matching settings. Preserve the migrated database, private files, encryption keys and pending jobs. Check role access, guest denial, storefront and checkout. Review files over 10 MiB before reverting to the older upload limits.

## Basic monitoring

Apply `scripts/event-intelligence/install-monitor.sql` after the V1 scheduler with the same explicit session origin. Every 15 minutes Supabase verifies the Pages configuration response and records aggregate failed jobs, overdue jobs and reconciliation activity. This adds 96 Pages requests per day. It leaves idle Render workers asleep. The probe checks deployment configuration only. Cloudflare function logs contain route group and status for 429 and 5xx failures or a fixed exception category. Keep log access restricted.

Review as the operator before each event and during delivery.

```sql
select * from studio_monitor.samples order by sampled_at desc limit 12;
```

The newest Pages sample awaits the next tick. Investigate a gap over 30 minutes, a failed Pages check, a missing scheduler success, or any overdue or failed job. Check Cron history, worker status and the storage connection before retrying. The SQL retains 14 days of aggregate samples. This is a manual review monitor. To pause checks run `select cron.unschedule('studio-readiness');`.
