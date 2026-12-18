# V1 processing measurements

Use the acceptance ladder's database timestamps to separate the delay from the last verified upload to the last analysis from the delay to publication. The latter includes studio review. A published collection may precede analysis because approval, a verified original and a verified preview govern publication. Check real guest delivery independently on a phone.

On each completed drain, the Docker worker logs aggregate counts, seconds, peak RSS and cumulative stageMs. The four fields measure claims (including an empty final claim), private fetches with checksum verification, quality and preview creation, and finish RPCs. Metadata parsing, failures reported via fail, cleanup and heartbeat work can leave a residual. Startup and aborted drains require separate platform logs. No event identifiers, paths, customer fields or lease tokens go into the timing log.

## JPEG comparison

Run `python scripts/benchmarks/jpeg-draft.py` with the vision dependencies. The script times the real process_bytes recipe, including SHA-256 verification, orientation, blur, dHash, exposure and temporary JPEG preview creation. It varies only the JPEG decoder draft request inside the benchmark. Each source gets one warmup per option and five timed trials in alternating order. These are local medians from a Linux development host running Pillow 13 with libjpeg-turbo, using deterministic synthetic 4000 × 3000 RGB inputs. Provider and network time are excluded.

| Input | Full 4000 × 3000 | Current 2000 × 1500 | Trial 1000 × 750 | Trial vs current dHash changes |
| --- | ---: | ---: | ---: | ---: |
| Sharp | 244.71 ms | 158.48 ms | 106.58 ms | 0 bits |
| Soft | 221.99 ms | 131.12 ms | 69.14 ms | 0 bits |
| Clipped | 272.70 ms | 175.10 ms | 118.40 ms | 4 bits |

Both media_pipeline.py and quality.py already request a 1024-pixel draft. The 512-pixel trial cut local time by 32–47% but changed Laplacian variance by 6–11% and all three generated preview hashes. Highlight fraction for the clipped sample moved from 0.001887 to 0.001592. Keep the existing versioned recipe until a labelled studio sample validates changes to duplicate and blur decisions. No face model ran.

The upload UI, owner API and worker handle still JPEG, PNG and WebP. RAW has no existing decoder or verified preview path to optimize. Obtain representative approved files and define format-specific bounds before extending ingestion. The cloud path already hashes before raster analysis and uses private previews for large images. Guest pages already request previews before downloads. Publishing before original verification would violate event_collection_ready_v3 and allow delivery of incomplete assets.
