# Genesis V1 metadata backup and restore drill

The optional daily snapshot copies the event catalogue from Supabase to a private Google Drive folder. It runs through the existing Pages backend and needs neither Render nor the studio PC. A separate Drive account is preferable when available. Using the existing originals account leaves both the originals and backup dependent on that account.

## Setup after schema review

1. Rehearse the nine V1 migrations first. Apply `scripts/event-intelligence/metadata-snapshot.sql` to the matching environment. Only the backend service role has the export RPC grant.
2. In Pages set `STUDIO_BACKUP_CONNECTION_ID` to the UUID of a connected Google Drive account. Set `STUDIO_BACKUP_FOLDER_ID` to a private, app-accessible folder ID outside event folders. The app-created root can be used. Require a single user owner and zero shared permissions. The endpoint checks permissions before and after transfer.
3. Generate two independent random 32-byte credentials with a password manager. Use 64 lowercase hex characters each. Escrow `STUDIO_BACKUP_KEY` offline and also store it in Pages secrets. Keep prior keys until their backups expire. Store `STUDIO_BACKUP_SECRET` in Pages secrets and the same value as `studio_backup_secret` in Supabase Vault. Keep these distinct from every worker and scheduler secret. Use separate credentials per environment.
4. Deploy the backup endpoint. In the same operator SQL session, run `set studio.reconcile_origin='https://staging.rajmotistudio.in';` then `scripts/event-intelligence/install-metadata-backup.sql`. Use `https://rajmotistudio.in` only after production approval. This registers one job at 21:00 UTC daily (02:30 India time the next day). To pause, use `select cron.unschedule('studio-metadata-backup');`.
5. Check `cron.job_run_details`, the matching pg_net HTTP response and the Drive file date. Require HTTP 200 with `verified:true` and a fresh file within 26 hours. Scheduler SQL success alone cannot prove a saved backup. On failure resolve permissions, quota, throttling, key mismatch or export size and rerun the job. Each attempt uses a fresh filename. Review retention manually and remove superseded backups according to studio policy after successful drills.

## Restore into an isolated catalogue

Download one `Genesis-*.gcm` file privately. Use a fresh disposable, migrated PostgreSQL 17 instance on loopback with the V1 schema, `psql` on PATH and Node 22+. Supply `STUDIO_BACKUP_KEY` through a private environment injection. Set PGPORT and PGUSER for the disposable server as needed. Example in Bash from the repository root:

```bash
export PGHOST=127.0.0.1 PGDATABASE=postgres EVENT_TEST_DATABASE_DISPOSABLE=1
read -rs -p "Offline backup key " STUDIO_BACKUP_KEY
export STUDIO_BACKUP_KEY
node scripts/event-intelligence/restore-metadata.mjs /private/path/Genesis-backup.gcm
unset STUDIO_BACKUP_KEY
```

The drill authenticates AES-256-GCM before decompressing. It creates a fresh `genesis_drill` schema, restores typed rows and checks event, photo, collection and location relationships in one transaction. An existing schema causes failure. Compare row counts and source hashes to the event manifest, sample both provider references and verify the QR public code. Keep the database private and discard the disposable instance after the drill. Recovery into the live application needs independent review and OAuth reconnection.

## Scope and evidence

The snapshot includes event metadata, customer and booking IDs, owner provenance, storage references, photo hashes, associations, job states and ordinary analysis results. It excludes media bytes, account secrets, session grants, lease tokens, customer contact records and biometric indexes. Restored rows are inspection copies without application triggers or active sharing grants. The pilot limits each snapshot to 32 MiB JSON and 8 MiB compressed. Track database egress, Pages CPU and Drive storage during staging.

The Node regression uses a synthetic Drive boundary and migrated PGlite. Run `node --import ./tests/json-imports.mjs --test tests/metadata-backup.test.mjs`. A separate PostgreSQL 17 loopback rehearsal executed the installed SQL against simulated cron, Vault and pg_net, then restored one event, one asset and one processing job via the CLI. Live delivery still requires testing the actual configured accounts and quota.
