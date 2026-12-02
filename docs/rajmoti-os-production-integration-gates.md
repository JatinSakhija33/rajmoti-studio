# Rajmoti OS — production integration gates (2026-12-01)

**Current work:** Draft PR #19 against `feature/rajmoti-visual-system-redesign`.
**Do not merge to `main` or deploy this branch until gated integrations are verified.**

## Verified in source
- `/admin/smart-notes`: parser, review UI, customer/job linking logic; note source is **browser localStorage**.
- `/admin/finances`: report/forecast engine and ledger prototype; ledger data is **browser localStorage**.
- `/admin/sync`: cross-system mapping types, conflict detection, retry model; UI source is **synthetic localStorage sample records**.
- The existing `studio_jobs` Supabase table is the actual website job write path.
- Real Android Firestore bridge is separately proposed in PR #16; PR #19 is not that live bridge.

## Production safety enforced in PR #19
1. Production finance panel loads no browser-local sample balances or transactions.
2. Production financial create/edit/reconcile writes through the prototype ledger are blocked.
3. Android sync simulation is hidden in production; no local outbox action masquerades as successful Firestore sync.
4. Smart Notes does not seed fictional sample clients; notes remain browser-local and visibly labelled as such.
5. Auto-link customers only with a matching phone anchor or explicit reviewer selection; generated UUID is assigned by Supabase.
6. The customer insert's returned error is checked; failure stops downstream job creation.
7. Production Smart Notes cannot post verified payments to the job balance until the real ledger integration exists.
8. Re-approving a linked local note is blocked and payment-only updates cannot mark production as ready.
9. New jobs cannot inherit unverified template quotes, vendor cost or sample supplier as facts.

## Blocker: Rajmoti Supabase connection
Connected Supabase access currently lists only project `Meri Rasoi`, not the Rajmoti project. **Do not run SQL against the wrong project.**
Before enabling persistent features, inspect the actual Rajmoti database's current tables, policies and migrations using the correct, explicitly connected project.

## Next engineering tranche — durable Smart Notes
- Add `studio_smart_notes` table with UUID primary key, source type, raw text/format, SHA-256 content hash, parsed fields, reviewer state, linked customer/job IDs, created/reviewed timestamps and immutable audit events.
- Add a unique hash constraint scoped to the studio/tenant and RLS for studio-admin roles.
- Replace synchronous local read/write APIs with async authenticated database operations, with a migration path for user-created local notes.
- Implement a single transactional DB function to create/link customer + job + approved note, with idempotency and optimistic concurrency.
- Never update `amount_received` from parsed notes; post payment in the authoritative verified ledger via a separate auditable operation.

## Next engineering tranche — authoritative finance ledger
- Inspect existing payment/order records first to avoid double counting.
- Create append-only journal records with transaction IDs, customer/job/order source IDs, paise amount, verification reference, category, actor and timestamp.
- Verify paid status from trusted payment webhooks, bank reconciliation or authorized confirmed cash intake; never from a customer note checkbox alone.
- Implement reversal entries rather than editing/deleting original journal entries. Require role-scoped RLS.
- Derive revenue, paid cash, outstanding, COGS and margin metrics from authoritative journal/verified order sources only.
- Keep financial forecasts visibly hypothetical and based on owner-approved inputs; never invent vendors.

## Next engineering tranche — Android sync
- Use PR #16's authenticated Firebase read-only integration and named database `ai-studio-rajmotistudioai-72e2debd-055c-4ab8-a5ef-f9c759cebfaf`.
- Verify studio-member ACL and tenant isolation on live staging data; preserve Android IDs and source metadata.
- Durable cross-system mapping must use actual session/family IDs, not `demo-job-*`.
- Add server-side outbox event recording, retries, DLQ, reconciliation audit, and real remote acknowledgements.
- Protect against field ownership conflicts and replay; keep actual Firestore writes disabled until explicitly tested and approved.

## Mandatory release tests
- `npm ci && npm test && npm run build && npx tsc --noEmit`
- Staging authenticated admin with real, consent-safe data.
- Duplicate note import, failed customer insert, retry of job creation, matching phone collision.
- Claimed cash / unverified UPI must not change paid balance.
- Duplicate payment webhook must not duplicate journal entries.
- Cross-device Smart Notes persistence and RLS rejection for unauthorized users.
- Offline sync, conflict, DLQ replay and no false success.
- Live dashboards must show *unknown/unavailable* instead of fake zero or demo revenue when source isn't connected.
- Audit exact Cloudflare deployed branch and perform rollback rehearsal.

## Non-goal of PR #19
This PR does **not** complete or claim live financial recording, real Firestore sync, or durable Smart Notes. Those require the authorized database and authenticated integration tests above.
