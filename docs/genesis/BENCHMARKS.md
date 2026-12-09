# Measured performance and remaining validation

Measurements were collected on 9 December 2026 using the execution host. The physical Asus laptop and actual phones were unavailable. All photograph inputs and vectors were synthetic. Recognition precision, recall, false-match rate and missed-match rate remain unmeasured.

## CPU processing

Python 3.13.5, OpenCV 5.1, ONNX Runtime 1.32, one inference thread, CPU only. IPv4 and IPv6 socket creation was denied before loading the engine. ONNX Runtime telemetry was explicitly disabled.

| Batch | Detection and four JPEG previews | Photo p50 | Photo p95 | Separate aligned embedding batch | Embedding p95 |
| --- | --- | --- | --- | --- | --- |
| 50 | 5.224 s | 0.0989 s | 0.1622 s | 15.542 s | 0.3451 s |
| 100 | 8.243 s | 0.0760 s | 0.1119 s | 31.989 s | 0.3710 s |
| 500 | 43.470 s | 0.0828 s | 0.1159 s | 162.664 s | 0.3985 s |

Synthetic photographs were 1024 × 768 with zero detected faces. Separate aligned synthetic crops exercised actual embedding inference. The two batch timings represent separate workloads. Cold model loading took 3.090 seconds. Peak process RSS reached 573.7 MiB. This benchmark does not establish large group-photo recall or real-event processing time. WebP output is covered by functional tests and has no comparative throughput benchmark yet.

## Browser proof of concept

Headless Chromium at a 390-pixel viewport exercised the actual WASM worker. Cold synthetic aligned inference took 8171.7 ms, including weight loading. Warm inference took 1260.2 ms. AuraFace weights were 260,694,151 bytes. The explicit localhost laboratory override allowed this download. The default 32 MiB per-model budget rejected it as expected. This budget is an engineering choice subject to device validation. CPU/WASM output cosine was 1.0 with maximum absolute coordinate difference approximately 1.54 × 10⁻⁷ on one zero RGB input. This checks numerical compatibility. It does not measure recognition accuracy.

Consent rejection and default-budget rejection passed. No external browser requests were made. WebGPU was detected but unused. Peak browser memory, physical Android/iPhone stability, camera behavior and Safari compatibility remain untested. No production model delivery route or guest selfie interface is enabled.

## Trusted matcher microbenchmark

Loopback HTTP requests ran the actual bounded index parser/ranker over prevalidated, immutable synthetic indexes. Counts are indexed synthetic faces. Each synthetic face maps to one asset in this benchmark. Provider download, index integrity hashing per guest request, database calls, authentication and network latency are excluded. This measures local compute behavior and establishes no provider capacity or Cloudflare free-tier fit.

| Face rows | Concurrent requests | Samples | p50 ms | p95 ms | RSS MiB |
| --- | --- | --- | --- | --- | --- |
| 100 | 1 | 10 | 2.9 | 36.9 | 80.1 |
| 100 | 10 | 10 | 11.4 | 14.8 | 84.4 |
| 100 | 30 | 30 | 53.6 | 62.6 | 85.7 |
| 100 | 100 | 100 | 79.8 | 109.2 | 92.2 |
| 100 | 300 | 300 | 210.3 | 317.1 | 111.8 |
| 1000 | 1 | 10 | 3.7 | 24.4 | 124.8 |
| 1000 | 10 | 10 | 43.9 | 44.3 | 124.8 |
| 1000 | 30 | 30 | 131.0 | 132.0 | 131.9 |
| 1000 | 100 | 100 | 424.3 | 429.2 | 136.2 |
| 1000 | 300 | 300 | 716.5 | 1059.1 | 147.9 |
| 5000 | 1 | 10 | 16.1 | 26.0 | 200.0 |
| 5000 | 10 | 10 | 168.6 | 168.8 | 203.3 |
| 5000 | 30 | 30 | 507.9 | 508.9 | 212.9 |
| 5000 | 100 | 100 | 1836.0 | 1840.6 | 231.5 |
| 5000 | 300 | 300 | 2826.8 | 5416.0 | 252.7 |
| 10000 | 1 | 10 | 39.2 | 41.1 | 299.5 |
| 10000 | 10 | 10 | 252.3 | 456.2 | 313.9 |
| 10000 | 30 | 30 | 651.3 | 1301.9 | 293.0 |
| 10000 | 100 | 100 | 1876.7 | 3591.6 | 310.4 |
| 10000 | 300 | 300 | 5501.3 | 10877.1 | 344.7 |

All recorded local requests completed successfully. Larger per-request scans need actual deployed CPU and subrequest measurements before raising the default 8192-row gate. The maximum parser shard is 4096 faces and 9 MiB. The gateway holds only one bounded shard at a time.

## Index representations

| Format | 1000-face file | Synthetic self cosine | Production matcher acceptance |
| --- | --- | --- | --- |
| float32 | 2,068,327 bytes | 1.000000 | Float32 format accepted behind approval gates |
| float16 | 1,044,327 bytes | 1.000000 | Disabled pending labelled accuracy evidence |
| int8 | 532,324 bytes | 0.998705 | Disabled pending labelled accuracy evidence |

## Real account measurements

| Provider or device | Status | Actual requests |
| --- | --- | --- |
| Private Google Drive | BLOCKED by missing test authorization | 0 |
| Private OneDrive | BLOCKED by missing test authorization | 0 |
| Backblaze B2 | Adapter tested against mocked official HTTP boundary | 0 live |
| Cloud Run Mumbai | Prepared CPU service, no image build or deployment | 0 live |
| Physical Asus i5 | Unavailable | 0 |
| Android and iPhone Safari | Unavailable | 0 |

Run the existing `scripts/benchmarks/private-providers.mjs` separately with each authorized private test account. Record p50/p95 first-preview and download latency, transferred bytes, HTTP/API request counts, 429/Retry-After behavior, success rate and provider quota at concurrency 1/2/4 before increasing load. Use synthetic files in a dedicated private test folder and inspect folder permission results. Never benchmark customer folders or destructive attacks on production.

A managed delivery provider can be selected only after these measurements and the actual storage/billing impact are reviewed. R2 remains optional and disabled for this new path. Every provider location resolves through stable event and asset IDs. Printed event URLs remain unchanged across provider changes.
