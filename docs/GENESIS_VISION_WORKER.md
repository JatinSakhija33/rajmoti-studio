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

## Experimental editing and video tools
Editing: provide a JSON array of explicitly verified pairs, each {"approved":true,"type":"global","event":"event-id","original":"relative/original.jpg","xmp":"relative/settings.xmp"}. Only JPEG/PNG/WebP and all eight explicitly recorded global XMP adjustments are supported. No RAW processing or exact JPEG-to-XMP recovery. Use at least 30 pairs from two training events and 10 from a held-out event:

```powershell
& $python genesis\vision\editing.py --folder "D:\ApprovedPairs" --output "D:\Vision\profile.json" train --pairs "D:\Vision\pairs.json" --holdout-event "event-id"
& $python genesis\vision\editing.py --folder "D:\ApprovedPairs" --output "D:\Vision\adjustments.json" predict --profile "D:\Vision\profile.json" --image "relative\photo.jpg"
```
Compare held-out MAE versus the fixed mean baseline per parameter before applying anything. Suggestions are JSON, not Lightroom sidecars. Real pair validation, rendered previews and Lightroom integration pending.
Video: install a trusted FFmpeg build (ffmpeg/ffprobe on PATH), then:

```powershell
& $python genesis\vision\video.py --folder "D:\ApprovedEvent" --video "clip.mp4" --output "D:\Vision\video-report.json" --seconds 120
```
Reports codec/duration metadata and scene-change candidates from a bounded sampled segment. No automatic highlight editing or proxy generation yet. No FFmpeg installation performed; licence/codec distribution review required before bundling.
Highlight candidates in the admin panel prioritize photographer picks, exclude rejected assets and diversify perceptual groups. This is technical ranking, not ceremony-aware artistic selection.

A separate bounded GitHub Actions CPU checkpoint smoke downloads public model files and checks real image/text inference and dependency consistency. This is not a studio-computer installation or accuracy benchmark. Video CI creates a synthetic two-scene clip with FFmpeg; no private footage is used.

Admin review supports side-by-side private previews, technical-score/filename sorting and scoped keyboard controls. These still use the existing 480px previews and are not a full-resolution RAW culling interface.
