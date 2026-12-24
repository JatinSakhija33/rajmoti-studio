"""Supplement OSV manifest scanning for the temporary immutable Pillow VCS pin.

A direct VCS requirement may not be parsed as a versioned PyPI dependency by
all scanners. Query the official OSV service for both the source commit and
the source's declared package version. Fail on any finding or query error.
"""
import json
from pathlib import Path
import re
from urllib.request import Request, urlopen

REQUIREMENTS = Path(__file__).resolve().parents[2] / "genesis/vision/requirements.txt"
PACKAGE = {"name": "pillow", "ecosystem": "PyPI"}
VERSION = "13.1.0.dev0"
EXPECTED_COMMIT = "f1d7ae17507a9131ee5f7599dd045a6ef4d40e08"


def query(payload):
    found = []
    while True:
        request = Request(
            "https://api.osv.dev/v1/query",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urlopen(request, timeout=25) as response:
            result = json.load(response)
        found.extend(item["id"] for item in result.get("vulns", []))
        if not result.get("next_page_token"):
            return sorted(set(found))
        payload = {**payload, "page_token": result["next_page_token"]}


def main():
    match = re.search(
        r"^Pillow @ git\+https://github\.com/python-pillow/Pillow\.git@([0-9a-f]{40})$",
        REQUIREMENTS.read_text(),
        re.MULTILINE,
    )
    if not match or match.group(1) != EXPECTED_COMMIT:
        raise SystemExit("Pillow source pin changed; update and re-review its provenance and version.")
    findings = {
        "commit": query({"commit": EXPECTED_COMMIT, "package": PACKAGE}),
        "version": query({"version": VERSION, "package": PACKAGE}),
    }
    print(json.dumps({"pillow_source_commit": EXPECTED_COMMIT, "pillow_version": VERSION, "findings": findings}))
    if any(findings.values()):
        raise SystemExit("OSV reports a vulnerability for the pinned Pillow source or version.")


if __name__ == "__main__":
    main()
