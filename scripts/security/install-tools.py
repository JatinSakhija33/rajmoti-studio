#!/usr/bin/env python3
"""Install checksum-pinned free scanners on Linux amd64."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import tarfile
import urllib.request
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument('tools', nargs='+', choices=['gitleaks','trivy','osv-scanner','zap'])
args = parser.parse_args()
manifest = json.loads(Path(__file__).with_name('tools.json').read_text())
root = Path(os.environ.get('SECURITY_TOOLS_DIR', '.security-tools')).resolve()
(root / 'bin').mkdir(parents=True, exist_ok=True)
for name in args.tools:
    item = manifest[name]
    data = urllib.request.urlopen(item['url'], timeout=120).read()
    if hashlib.sha256(data).hexdigest() != item['sha256']:
        raise SystemExit(f'Checksum mismatch for {name}')
    if name == 'zap':
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            for member in archive.namelist():
                if not (root / member).resolve().is_relative_to(root):
                    raise SystemExit('Unsafe archive path')
            archive.extractall(root)
    else:
        if item['archive'].endswith('.tar.gz'):
            with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
                data = archive.extractfile(name).read()
        binary = root / 'bin' / name
        binary.write_bytes(data)
        binary.chmod(0o755)
    print(f'Installed {name} {item["version"]} with verified SHA-256')
