# Infrastructure estimates for 1–10 photographers

The ₹7,499/year offer, ₹776 annual storage allowance and 70–80% operating margin are planning targets. Actual account usage and the complete infrastructure bill are unavailable. This estimate uses current published prices checked on 9 December 2026 and explicit synthetic workload assumptions.

## Assumptions

One shared managed B2 account, steady 100 decimal GB per photographer, including originals, previews and private indexes, and 300 GB downloads per photographer each month. The account's first 10 GB is deducted once. FX is an assumed ₹90/USD and tax is temporarily zero for arithmetic only. Currency conversion fees and applicable taxes require actual billing inputs.

B2 storage is priced at $6.95/TB/month. Published free download allowance is three times average monthly storage, followed by $0.01/GB overage. The provider publishes free transactions. Provider conditions and actual account billing remain authoritative. Existing Drive/OneDrive subscriptions and available capacity require separate measurement.

Source links are recorded below.

- https://www.backblaze.com/cloud-storage/pricing
- https://developers.cloudflare.com/r2/pricing/
- https://cloud.google.com/run/pricing

## Annual known B2 subtotal

| Photographers | Steady storage | Annual storage USD | Annual egress USD | Known subtotal INR | Remaining annual budget at 80% target margin INR |
| --- | --- | --- | --- | --- | --- |
| 1 | 100 GB | 7.506 | 0.00 | 675.54 | 824.26 |
| 3 | 300 GB | 24.186 | 0.00 | 2176.74 | 2322.66 |
| 5 | 500 GB | 40.866 | 0.00 | 3677.94 | 3821.06 |
| 10 | 1000 GB | 82.566 | 0.00 | 7430.94 | 7567.06 |

The remaining budget is the maximum available for all other costs under that target. It establishes no achieved margin. Total infrastructure cost and operating margin remain null in the machine-readable estimate while these components are unquoted.

| Cost component | Current evidence |
| --- | --- |
| Originals | Included in aggregate storage assumption, actual byte share pending |
| Previews | Included in aggregate quota, WebP functional generation verified, real size distribution pending |
| Face indexes | Float32 synthetic 1000-face shard measured at 2,068,327 bytes, real face counts pending |
| Database | Actual Supabase plan, rows, backups and consumption inaccessible |
| Serverless inference | CPU service prepared, no Cloud Run requests or region SKU quote |
| Trusted vector matching | Local compute benchmark only, actual deployed CPU and request bill pending |
| Model distribution | AuraFace 260,694,151 bytes, YuNet 229,738 bytes, real cold-user download count pending |
| Photograph bandwidth | Workload sensitivity below, backend delivery bandwidth and CPU unquoted |
| Provider API operations | B2 publishes free transactions, Drive/OneDrive throttling benchmarks pending |
| Bulk processing | CPU timing measured on execution host, physical laptop energy/time and hosting pending |
| Backup and recovery | Additional copies, retention and restoration usage unquoted |
| Taxes and provider fees | Pending actual location, billing account, FX and applicable tax |

## Download sensitivity for one photographer

| Monthly downloads | Annual storage USD | Annual excess egress USD | Known subtotal INR |
| --- | --- | --- | --- |
| 300 GB | 7.506 | 0.00 | 675.54 |
| 600 GB | 7.506 | 36.00 | 3915.54 |
| 1000 GB | 7.506 | 84.00 | 8235.54 |

## Optional delivery providers and spending controls

Drive and OneDrive must be benchmarked separately before selection. Existing paid capacity can be attractive, but provider throttling, private-preview latency and backend transfer costs remain unknown. Folder permissions must stay private.

R2 remains optional. The published standard rate in December 2026 is $0.015/GB-month with account-level free allowances and billed Class A/B operations. The provider has announced $0.0185/GB-month for new subscriptions from January 2027 and existing subscriptions from 15 March 2027. Recheck the actual account's effective terms before comparing costs or activation. No new R2 storage or billing is enabled by this branch.

Cloud Run minimum zero and a proposed maximum one instance can limit scale for an initial pilot. Region availability, actual Mumbai SKU, request CPU/memory, cold starts, logging, registry/build and gateway invocation are unmeasured. Budget alerts and instance limits provide no hard currency ceiling. The admin monthly budget value is an audited preference, and cloud deployment remains disabled.

Select delivery storage only after measured gallery p50/p95, concurrent guest behavior, API requests and actual storage/bandwidth impact are reviewed. A provider switch changes private location records while preserving event QR and canonical asset IDs.
