# Genesis Vision — Wave 1 initial increment

This is a real CPU image-metrics implementation, not trained AI. It adapts the older Genesis prototype's downsampled Laplacian/dHash approach, without importing its separate database or identity research. It uses the pilot's existing collection/asset IDs and checksums. V2 relational cutover remains pending.

## Run on Windows
Clone/check out the development branch, open PowerShell in its root. Use Python 3.12:
```powershell
py -3.12 -m venv .vision-venv
.\.vision-venv\Scripts\python.exe -m pip install -r genesis\vision\requirements.txt
.\.vision-venv\Scripts\python.exe genesis\vision\run_manifest.py --manifest "D:\Vision\manifest.json" --folder "D:\ApprovedEvent" --cache "D:\Vision\cache.sqlite" --output "D:\Vision\report.json"
```
In the preview admin Events page select one existing uploaded collection and export the analysis manifest. Only matching SHA-256 originals are decoded; select the corresponding authorised event folder. The scanner hashes eligible JPEG/PNG/WebP files in that folder to find matches, never writes there, skips symbolic links and junctions. Cache and report must live outside it. Import the report from the same collection's Media intelligence section. Results are stored privately in R2 under the collection and version, bound to existing asset IDs and checksums. Reports contain no local paths or image bytes. Do not commit private manifests, cache or reports.

## Scope
One file at a time; input <=10 MiB, <=40 MP, single-frame JPEG/PNG/WebP. Whole-image and regional Laplacian, gradient energy, tonal percentiles, clipping proxies, dHash; conservative review flags, not calibrated rejection. Perceptual similarity candidates are not exact duplicates and are not identity matching. No automatic deletion or publishing. The 200-asset pilot cap remains. No thumbnail generation from this worker; existing gallery thumbnails remain. Cache commits each successful image; rerun with new report filename to resume. Import retries are idempotent by asset ID and validate batches of up to 10; simultaneous writes fail on ETag conflict. Server verifies asset association and reported bounds, not whether an authorised operator actually computed the metrics.

## Dependencies
Pillow 12.3.0 (MIT-CMU per PyPI release), NumPy 2.3.5 (BSD-3-Clause; bundled component notices must be reviewed for redistribution), Python 3.12 standard library. No pretrained weights. Exact pins are a pilot baseline, not a security audit or hash-locked distribution. Review advisories before shipping installers. No paid AI APIs.

## Remaining gates
- Run CI and actual Windows studio tests; no 1,000-photo or accuracy claims from synthetic tests.
- Secure outbound polling worker with scoped credentials, job lease/fencing, heartbeat, resource budgets and derivative upload; current offline export/import is manual, not connected to queue.
- V2 asset migration/cutover, persistent photographer decisions, culling workspace with previews and comparison, annotated accuracy tests, benchmark, semantic models/licensing, ceremony classifier, highlights, learned editing, video, and commercial multi-tenancy.
- No separate web/mobile client until the studio workflow is validated. No live migration or deployment authorised by this increment.

### Photographer review
Private preview retrieval requires existing owner authentication and ready asset membership. Pick, review later, not selected and reset are persisted alongside versioned analysis; importing the same checksum keeps the photographer's decision. Filter technical flags or decisions, export selected asset IDs. This is a first review workspace, not a Lightroom-compatible export or calibrated best-shot model.

### Shared admin entry point
`/admin/ai-studio` and Events now use the same EventVision review component, existing collection API and persisted result records. No second catalogue or extra authentication. Integration tests use mock auth/storage, not live accounts.

## Next increment
Collection-scoped 12h worker codes, direct quality-result synchronisation, heuristic group ranking, optional pinned SigLIP2 CPU setup and local experimental search/scene suggestions. See GENESIS_VISION_WORKER.md. Actual studio PC installation, real checkpoint inference, persistent queue integration and commercial QA pending.
