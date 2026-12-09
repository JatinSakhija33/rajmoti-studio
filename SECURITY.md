# Security policy

## Reporting

Report a suspected vulnerability through GitHub private vulnerability reporting for `JatinSakhija33/rajmoti-studio`, when enabled. Otherwise contact the repository owner privately. Share affected paths, a synthetic reproduction and impact. Keep customer photographs, credentials, bank references and exploit details out of public issues.

The repository owner handles triage and deployment approval. Production changes require review and the `Security gates / deployment-gate` check. The required-check branch rule and Cloudflare deployment integration must be verified in the connected accounts before treating this as an enforced production gate.

## Testing boundary

Active scanners target the synthetic loopback server. `scripts/security/zap-local.py` fixes its target to `127.0.0.1`. Production availability attacks, real customer access and payment submissions require a separately authorized staging exercise.

## Local checks

Use Node 22.12 or newer, Python 3.12 and Java 21 for ZAP.

```sh
npm ci --ignore-scripts
npm test
npm run typecheck
npm run build
python3 scripts/security/install-tools.py gitleaks trivy osv-scanner zap
python3 -m pip install semgrep==1.188.0
npm run security:scan
python3 scripts/security/zap-local.py
```

Browser tests need a synthetic Supabase build. The browser intercepts its external authentication and database traffic.

```sh
npx playwright install --with-deps chromium
VITE_DATA_MODE=supabase VITE_SUPABASE_URL=https://qa-auth.invalid VITE_SUPABASE_PUBLISHABLE_KEY=synthetic-browser-anon-key npm run build -- --outDir security-results/browser-dist
SECURITY_DIST_DIR=security-results/browser-dist npm run test:browser
```

`EDGE_PATH` can select an installed compatible Chromium binary. Never deploy the synthetic build directory. Scanner versions and SHA-256 downloads are pinned in `scripts/security/tools.json`. Security scans fail on findings according to their configured severity. Network or tool failures also fail the job. Scan results describe the advisory databases available at execution time.

## Operational controls

Keep privileged keys in deployment secrets. `VITE_*` values are public build inputs. Customer originals belong in private buckets, with order-bound grants or owner authorization. Independently reconcile direct UPI receipts against the merchant bank account. A submitted reference changes the order to pending verification.

Use least-privilege owner accounts and provider MFA. Review Supabase signup, email confirmation, OTP/password rate limits, session duration and redirect allowlists in the intended project. The application currently permits password-only administrator sessions. MFA enforcement remains an open deployment risk.

See `SECURITY_AUDIT.md`, `SECURITY_TEST_MATRIX.md`, `THREAT_MODEL.md` and `INCIDENT_RESPONSE.md` for evidence, outstanding work and rollback procedures.

## Local photo sanitization

The existing Python toolchain can create a fully decoded, re-encoded derivative while retaining the original. This preprocessing command is separate from the remote upload lifecycle. Server uploads currently apply structural validation and preview metadata filtering.

```sh
python3 -m pip install -r genesis/vision/requirements.txt
python3 genesis/vision/sanitize.py original.jpg sanitized-preview.jpg
```

The tool rejects multipage/animated content, unsupported formats and excessive bytes/pixels. Its output path must be separate and previously absent.
