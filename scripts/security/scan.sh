#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
report_dir="${SECURITY_REPORT_DIR:-security-results}"
tool_dir="${SECURITY_TOOLS_DIR:-.security-tools}"
mkdir -p "$report_dir"
case "${1:-all}" in
  secrets)
    "$tool_dir/bin/gitleaks" git --redact --report-format json --report-path "$report_dir/gitleaks.json" .
    ;;
  static)
    scan_status=0
    semgrep scan --config p/owasp-top-ten --config scripts/security/semgrep.yml --error --metrics=off --json --output "$report_dir/semgrep.json" functions src supabase/functions genesis scripts/genesis || scan_status=$?
    python3 - "$report_dir/semgrep.json" <<'PYREPORT'
import json
import sys
from pathlib import Path
report = Path(sys.argv[1])
if report.exists():
    for finding in json.loads(report.read_text()).get("results", []):
        print(json.dumps({"rule": finding["check_id"], "path": finding["path"],
                          "line": finding["start"]["line"], "message": finding["extra"]["message"]}))
PYREPORT
    exit "$scan_status"
    ;;
  dependencies)
    npm audit --audit-level=high --json > "$report_dir/npm-audit.json"
    "$tool_dir/bin/osv-scanner" scan source -r --format json . > "$report_dir/osv.json"
    "$tool_dir/bin/trivy" fs --scanners vuln,secret,misconfig --skip-dirs node_modules,dist,.git,.security-tools,security-results --severity HIGH,CRITICAL --exit-code 1 --format json --output "$report_dir/trivy.json" .
    ;;
  all)
    bash "$0" secrets
    bash "$0" static
    bash "$0" dependencies
    ;;
  *) echo 'Use secrets, static, dependencies or all' >&2; exit 2 ;;
esac
