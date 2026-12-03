# Genesis Vision — Windows worker pilot
Requires Python 3.12 64-bit and a checked-out repository. Run from repo root in PowerShell:
```powershell
& .\genesis\vision\setup.ps1
```
No admin privilege or service-role key required. If script policy prevents running a trusted reviewed script, use the individual commands from setup.ps1 rather than disabling system-wide execution policy.

In AI Studio select the intended existing uploaded collection, choose Connect local analyzer, issue a worker code and copy the collection ID. Run:
```powershell
$python = Join-Path $env:LOCALAPPDATA "RajmotiStudio\GenesisVision\venv\Scripts\python.exe"
& $python genesis\vision\sync_worker.py --collection "COLLECTION-UUID" --folder "D:\ApprovedEvent" --cache "D:\Vision\cache.sqlite"
```
Enter the code at the hidden prompt. The code expires after 12 hours; rotation/revocation is available in admin. It only fetches a manifest and submits validated quality reports for that collection; no original/preview read, decisions, guest access, or other events. Results sync in batches with bounded retry. Rerun on failure using the same local cache. No incoming PC network connection. This is a user-started batch runner, not a persistent polling daemon or SQL queue integration. Revocation is checked before each report write; in-flight operations can finish.

## Optional semantic experiment
```powershell
& .\genesis\vision\setup.ps1 -Semantic
```
Installs optional CPU dependencies and downloads the pinned Google SigLIP2 checkpoint (about 1.54 GB repository; dependencies require additional disk). Weight SHA-256 is checked against the official published pointer; config/tokenizer files are pinned by repository revision, not independently hash-locked. No arbitrary remote code, only safetensors. Run smoke test locally before use. Model is Apache-2.0 per pinned model card; other dependency notices still require review before redistribution. CPU RAM/latency unmeasured on studio PC.

Use an exported manifest with the same explicitly approved event folder:
```powershell
& $python genesis\vision\semantic.py --manifest "D:\Vision\manifest.json" --folder "D:\ApprovedEvent" --cache "D:\Vision\semantic.sqlite" --query "yellow floral wedding decoration"
```
Alternative --reference with an authorised scene/composition reference, or --ceremonies for uncalibrated scene candidates. Do not use for person identification. Results and embeddings remain local; no website semantic integration yet. No auto-publication or deletion. Model inference, multilingual performance, and accuracy still need real smoke and evaluation. No model weights or private data committed.
