# Genesis distributed delivery staging slice

This branch adds working bounded CPU indexing, private index ingestion, trusted guest discovery, optional managed-storage transport and admin diagnostics to the existing photography application. Existing direct UPI checkout, catalogues, portfolio, public SEO and invitation galleries use their established entry points.

Production is unchanged. Supabase sign-in was deferred by the user. The real project schema, tenant usage and provider accounts require inspection before creating a production migration. The full real upload-to-mobile-selfie acceptance flow has not been demonstrated.

## Code and operating boundaries

| Component | Entry point | Boundary |
| --- | --- | --- |
| Local CPU indexing | `genesis/vision/index_event.py` | Explicit verified manifest and consented media only, no public local listener |
| Private index format | `genesis/vision/private_index.py` and `functions/_lib/private-face-index.js` | Event, tenant, hash, model and preprocessing bound, 4096 faces per shard |
| Resumable private index upload | Existing admin event Uploads tab, Private face index ingestion | Approved model UUID, owner authentication, private provider verification, quota transaction |
| Trusted discovery | `POST /api/guest/search` | Existing guest grant intersection, current publication, consent, model calibration and rate budgets |
| Paginated discovery list | `GET /api/guest/matches?search=…&cursor=…` | Session-scoped five-minute search reference and signed cursor |
| Private delivery | `GET /api/guest/assets/:assetId/preview` and `/download` | Per-asset authorization, private stream, conditional/range reads |
| Bounded multi-download | `POST /api/guest/downloads` | One to five authorized originals, streaming ZIP, no whole-archive browser buffer |
| CPU fallback service | `genesis/inference_service/app.py` | Prepared private service, gateway invocation and cloud deployment pending |
| Infrastructure preferences | Existing admin events page | Actual quota/model/job records, audited limits, disconnected services labelled unconfigured |

Guest-provided embeddings filter existing authorized assets. They grant no identity or photo access. No event index, complete folder, provider credential, face embedding or score is returned to guests. Originals and pre-generated previews stay private. A pending model calibration prevents guest face discovery.

## Safe staging configuration

All of the following flags default off and require reviewed staging configuration.

- `EVENT_ENGINE_V2_ENABLED` enables the existing private event catalogue.
- `GENESIS_QUOTAS_ENABLED` opts new photo and index jobs into transactional reservations. Backfill and reconcile existing provider bytes before enabling quotas for an existing tenant.
- `EVENT_FACE_INDEXING_ENABLED` enables bounded private index ingestion only after model and tenant records are configured.
- `EVENT_FACE_SEARCH_ENABLED` and `FACE_MODEL_COMMERCIAL_APPROVED` jointly gate discovery. The selected database model also requires commercial approval, labelled recognition calibration and a recorded threshold.
- `GENESIS_DIAGNOSTICS_ENABLED` enables actual schema-backed diagnostics and audited quota/preferences changes.
- `MANAGED_B2_ENABLED` permits the B2 adapter only after a private bucket, restricted server application key, encrypted connection envelope and namespace have been configured and tested. No B2 account provisioning or billable activation is performed by this code.

The pinned model registry has `production_approved=false`. It must receive a separate reviewed change after licensing and consented recognition evaluation. Browser model metadata remains null until a compatible approved model and authorized delivery path exist. The current AuraFace weights exceed the experimental 32 MiB mobile budget. Smaller-model integration needs numerical and recognition validation.

Infrastructure preferences record requested processing and budget choices. They do not provision a service or enforce a financial ceiling. Photographer-specific login onboarding and tenant membership roles remain a separate security slice. Existing studio administrators manage the current tenants.

## Local installation and indexing

Use Python 3.13 in an isolated environment. Install `genesis/inference_service/requirements.txt` for the full CPU prototype or `genesis/vision/requirements-ai.txt` for indexing. Download only the exact two model weights listed in the registry from their official publisher repositories, verify bytes and SHA-256, preserve the supplied licences and keep weights outside Git.

Prepare a JSON manifest with `tenant_id`, `event_id` and `assets`. Each asset supplies its canonical UUID `id`, relative `path`, immutable original `sha256` and `bytes`. Use the real catalogue's verified asset IDs. Place the processing cache and output outside the originals directory.

```bash
python genesis/vision/index_event.py --manifest /private/event.json --folder /private/originals --cache /private/cache/event.sqlite --output /private/index-new --models /private/models --local-evaluation --consented-media
```

`--local-evaluation` explicitly permits candidate weights for a consented experiment. It does not approve production use. Reuse the cache after interruption and choose a new output directory. Successfully completed per-photo cache entries are reused. Generated index directories use POSIX mode 0700 and files 0600. Configure equivalent private NTFS permissions on Windows. An interrupted output has no final manifest and must never be registered. Upload each completed float32 `.bin` shard through the admin event Uploads tab using its approved model UUID. The backend reads back provider bytes, checks every index row and canonical asset binding, and atomically commits index metadata and quota. Re-select the same file in the same tab to recover provider-confirmed progress. Upload recovery metadata contains a request UUID and expiry, with no credentials or photo bytes.

A paired background local agent, hosted model distribution, camera/selfie guest interface and live Cloud Run gateway invocation remain pending. The CLI is the current explicit local processing entry point.

## Private CPU service preparation

The Dockerfile is a prepared artifact and has not been built or deployed. Supply only the two verified weights through the BuildKit `models` context. Production startup rejects the unapproved registry. Set a random server-only `GENESIS_SERVICE_BEARER`, at least 32 characters. `/infer` accepts a bounded normalized aligned tensor, a UUID request reference and a maximum 120-second expiry. It retains no selfie and permits one inference per instance. Replay protection is per-instance.

A future Cloud Run deployment must require authenticated invocation with a dedicated gateway service identity, avoid public unauthenticated access, use Mumbai only after the region and GPU-free SKU are verified, start with minimum zero and bounded maximum instances, and use a separate approved billing budget. The application token supplements IAM. Maximum instances and budget alerts alone provide no hard currency spending cap. This repository creates no cloud resource or subscription.

## Schema, rollout and rollback

`schema-rehearsal.sql` extends the existing V2 and private delivery rehearsal in disposable databases. It is applied twice by tests. It is intentionally outside production migrations. Inspect actual grants, function overloads, RLS, tenant ownership and historical usage before translating it into a real migration. In particular, the optional WebP argument changes the upload function signature. Reconcile the existing nine-argument overload explicitly in a real migration.

Tenant reservations serialize on the tenant row. Commit and quota accounting occur in the same transaction. Expired partial uploads continue consuming reserved capacity until a separately verified cleanup releases them. Automatic provider deletion and reconciliation are pending. Do not reduce quotas below committed plus reserved bytes.

Record the existing deployment SHA, schema export and secret/configuration inventory securely before staging. Test anonymous, customer, administrator and server roles independently. Keep existing pilot authority until its inventory and authorization mappings are reconciled. Use `docs/private-delivery/MIGRATION_AND_ROLLBACK.md` for the single-writer cutover.

To stop this slice, disable the indexing, search, quota-intent and diagnostics flags and redeploy the recorded prior application revision. Existing reserved jobs must complete or be reconciled through their quota-aware commit path. Retain additive schema, private objects and audit trails. Avoid destructive down-migrations and deleting originals during rollback. Printed QR codes resolve stable event records throughout.

## Verification and evidence

See `ENGINEERING_LEDGER.md`, `BENCHMARKS.md`, `COSTS.md` and the sanitized benchmark JSON files. Re-run npm tests, typecheck, build, actual Pages Functions compile, photography/checkout/admin browser tests, both Python suites and deterministic scanners. CI adds Python 3.12/3.13 and real disposable PostgreSQL concurrent quota tests. Live provider benchmarks and real-media recognition accuracy are distinct acceptance gates.
