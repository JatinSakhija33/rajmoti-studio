#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ "${EVENT_TEST_DATABASE_DISPOSABLE:-}" == "1" ]] || { echo "Disposable database opt-in required" >&2; exit 2; }
case "${PGHOST:-}" in localhost|127.0.0.1) ;; *) echo "Loopback PostgreSQL required" >&2; exit 2;; esac
psql -v ON_ERROR_STOP=1 -f docs/event-intelligence/test-bootstrap.sql
for migration in supabase/migrations/*.sql; do
 psql -v ON_ERROR_STOP=1 -f "$migration"
done
for contract in docs/event-intelligence/test-*.sql; do
 [[ "$contract" == "docs/event-intelligence/test-bootstrap.sql" ]] || psql -v ON_ERROR_STOP=1 -f "$contract"
done
psql -v ON_ERROR_STOP=1 -f scripts/event-intelligence/test-cloud-reconciliation.sql
python3 scripts/event-intelligence/test-cloud-sessions.py
