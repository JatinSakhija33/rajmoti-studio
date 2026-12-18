#!/usr/bin/env python3
"""Install checksum-pinned free scanners on Linux amd64 with retry and verification."""
import argparse
import hashlib
import http.client
import io
import json
import os
from pathlib import Path
import tarfile
import time
import urllib.error
import urllib.request
import zipfile


def download_with_retries(url: str, expected_sha256: str, tool_name: str, attempts: int = 4) -> bytes:
    """Download a release archive with exponential backoff and SHA-256 verification."""
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "rajmoti-studio-security-gates/1.0 (+https://github.com/JatinSakhija33/rajmoti-studio)",
                    "Accept": "application/octet-stream",
                },
            )
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = resp.read()
            actual = hashlib.sha256(data).hexdigest()
            if actual != expected_sha256:
                raise RuntimeError(
                    f"Checksum mismatch for {tool_name} (expected {expected_sha256}, got {actual})"
                )
            return data
        except (
            urllib.error.URLError,
            urllib.error.HTTPError,
            http.client.IncompleteRead,
            TimeoutError,
            RuntimeError,
            OSError,
        ) as exc:
            last_error = exc
            if attempt < attempts:
                delay = 2 ** attempt
                print(
                    f"Attempt {attempt}/{attempts} failed for {tool_name}: {exc}. Retrying in {delay}s...",
                    flush=True,
                )
                time.sleep(delay)
    raise SystemExit(f"Failed to install {tool_name} after {attempts} attempts: {last_error}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("tools", nargs="+", choices=["gitleaks", "trivy", "osv-scanner", "zap"])
    args = parser.parse_args()
    manifest = json.loads(Path(__file__).with_name("tools.json").read_text())
    root = Path(os.environ.get("SECURITY_TOOLS_DIR", ".security-tools")).resolve()
    (root / "bin").mkdir(parents=True, exist_ok=True)
    for name in args.tools:
        item = manifest[name]
        data = download_with_retries(item["url"], item["sha256"], name)
        if name == "zap":
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                for member in archive.namelist():
                    if not (root / member).resolve().is_relative_to(root):
                        raise SystemExit("Unsafe archive path")
                archive.extractall(root)
        else:
            if item["archive"].endswith(".tar.gz"):
                with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
                    extracted = archive.extractfile(name)
                    if extracted is None:
                        raise SystemExit(f"Binary {name} not found in archive {item['archive']}")
                    data = extracted.read()
            binary = root / "bin" / name
            binary.write_bytes(data)
            binary.chmod(0o755)
        print(f"Installed {name} {item['version']} with verified SHA-256")


if __name__ == "__main__":
    main()
