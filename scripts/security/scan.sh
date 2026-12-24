#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
report_dir="${SECURITY_REPORT_DIR:-security-results}"
tool_dir="${SECURITY_TOOLS_DIR:-.security-tools}"
mkdir -p "$report_dir"
case "${1:-all}" in
  secrets)
    scan_status=0
    "$tool_dir/bin/gitleaks" git --redact --report-format json --report-path "$report_dir/gitleaks.json" . || scan_status=$?
    python3 - "$report_dir/gitleaks.json" <<'PYREPORT'
import json, sys
from pathlib import Path
report = Path(sys.argv[1])
if report.exists():
    for finding in json.loads(report.read_text()) or []:
        # Never log matched text, secret values, or surrounding source code.
        print(json.dumps({key: finding.get(key) for key in ("RuleID", "File", "StartLine", "Commit", "Fingerprint")}))
PYREPORT
    exit "$scan_status"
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
    npm_status=0
    osv_status=0
    trivy_status=0
    source_status=0
    python3 scripts/security/check-pillow-source.py || source_status=$?
    npm audit --audit-level=high --json > "$report_dir/npm-audit.json" || npm_status=$?
    "$tool_dir/bin/osv-scanner" scan source -r --format json . > "$report_dir/osv.json" || osv_status=$?
    "$tool_dir/bin/trivy" fs --scanners vuln,secret,misconfig --skip-dirs node_modules,dist,.git,.security-tools,security-results --severity HIGH,CRITICAL --exit-code 1 --format json --output "$report_dir/trivy.json" . || trivy_status=$?
    printf 'Scanner exit statuses: npm=%s osv=%s trivy=%s\n' "$npm_status" "$osv_status" "$trivy_status"
    python3 - "$report_dir" <<'PYREPORT'
import json, sys
from pathlib import Path
directory = Path(sys.argv[1])
def read(name):
    try:
        return json.loads((directory / name).read_text())
    except (OSError, ValueError):
        print(f"{name}: report not available or invalid")
        return {}
npm = read("npm-audit.json")
print(json.dumps({"npm_totals": npm.get("metadata", {}).get("vulnerabilities", {})}))
for name, finding in npm.get("vulnerabilities", {}).items():
    print(json.dumps({"scanner": "npm", "package": name, "severity": finding.get("severity"), "range": finding.get("range"),
                      "advisories": [v.get("url") for v in finding.get("via", []) if isinstance(v, dict)]}))
for result in read("osv.json").get("results", []):
    for package in result.get("packages", []):
        detail = package.get("package", {})
        print(json.dumps({"scanner": "osv", "package": detail.get("name"), "version": detail.get("version"),
                          "vulnerabilities": [v.get("id") for v in package.get("vulnerabilities", [])]}))
for result in read("trivy.json").get("Results", []):
    for finding in result.get("Vulnerabilities") or []:
        print(json.dumps({"scanner": "trivy", "package": finding.get("PkgName"), "id": finding.get("VulnerabilityID"),
                          "installed": finding.get("InstalledVersion"), "fixed": finding.get("FixedVersion")}))
    for finding in result.get("Secrets") or []:
        print(json.dumps({"scanner": "trivy", "target": result.get("Target"), "rule": finding.get("RuleID"),
                          "line": finding.get("StartLine")}))
    for finding in result.get("Misconfigurations") or []:
        print(json.dumps({"scanner": "trivy", "target": result.get("Target"), "id": finding.get("ID")}))
PYREPORT
    if (( npm_status != 0 || osv_status != 0 || trivy_status != 0 || source_status != 0 )); then
      exit 1
    fi
    ;;
  all)
    bash "$0" secrets
    bash "$0" static
    bash "$0" dependencies
    ;;
  *) echo 'Use secrets, static, dependencies or all' >&2; exit 2 ;;
esac
