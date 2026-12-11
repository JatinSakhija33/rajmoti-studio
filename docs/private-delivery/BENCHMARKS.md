# Provider evaluation and storage decision

Evaluation date is 9 December 2026. No real provider throughput or supported guest count has been established.

| Target                   | Evidence classification  | Result                                                                                                          |
| ------------------------ | ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Private Google Drive     | BLOCKED                  | No authorized benchmark access token or dedicated test folder available, zero live benchmark requests           |
| Private OneDrive         | BLOCKED                  | No authorized benchmark access token, drive ID or dedicated test folder available, zero live benchmark requests |
| Rajmoti Supabase project | BLOCKED                  | Connector denied project access, connected project list contains another application                            |
| Loopback guest gateway   | MOCKED_EXTERNAL_SERVICES | Actual handlers and PostgreSQL authorization, synthetic 631-byte JPEG, mocked provider HTTP                     |
| Mobile and admin browser | MOCKED_EXTERNAL_SERVICES | Actual application UI and handlers, synthetic authentication/provider boundary                                  |

The user selected validation with Supabase and both private providers. Selecting accounts in chat does not establish an OAuth connection or install server credentials. Reconnect the account that owns Rajmoti and configure the staging provider OAuth clients through secure account/hosting settings. Keep passwords, refresh tokens, cookies and client secrets out of chat, Git, reports and screenshots.

## Synthetic gateway measurements

The following run includes loopback HTTP, real SQL authorization in disposable PostgreSQL and an in-memory provider HTTP boundary. It measures local application overhead on this execution host. Its tiny fixture and mock transport provide no evidence about internet gallery speed, cloud quotas, concurrency capacity or a preferred provider.

| Concurrent requests | Workload | Samples | Response headers p95 ms | Complete p95 ms | Mock provider calls |
| ------------------- | -------- | ------- | ----------------------- | --------------- | ------------------- |
| 1                   | matches  | 8       | 43.4                    | 44.8            | 0                   |
| 1                   | preview  | 24      | 16.9                    | 17.1            | 48                  |
| 1                   | download | 24      | 10.2                    | 10.4            | 48                  |
| 2                   | matches  | 8       | 13.7                    | 13.8            | 0                   |
| 2                   | preview  | 24      | 19.8                    | 19.9            | 48                  |
| 2                   | download | 24      | 18.3                    | 18.4            | 48                  |
| 4                   | matches  | 8       | 21.6                    | 21.7            | 0                   |
| 4                   | preview  | 24      | 60.4                    | 60.5            | 48                  |
| 4                   | download | 24      | 33.7                    | 33.8            | 48                  |
| 8                   | matches  | 8       | 40.7                    | 40.7            | 0                   |
| 8                   | preview  | 24      | 87.8                    | 88.0            | 48                  |
| 8                   | download | 24      | 68.1                    | 68.3            | 48                  |

## Real provider protocol

Run Drive and OneDrive separately against dedicated, explicitly authorized private test folders, using synthetic photographs. Read-only configuration checks send no provider requests.

```bash
node scripts/benchmarks/private-providers.mjs --provider drive --check-config
node scripts/benchmarks/private-providers.mjs --provider onedrive --check-config
```

Inject a short-lived token securely as `BENCH_DRIVE_ACCESS_TOKEN` or `BENCH_ONEDRIVE_ACCESS_TOKEN`. OneDrive also needs `BENCH_ONEDRIVE_DRIVE_ID`. The runner prints no credentials and leaves authorization setup with the official account flow.

```bash
node scripts/benchmarks/private-providers.mjs --provider drive --test-root PRIVATE_TEST_FOLDER_ID --preview synthetic-preview.jpg --original synthetic-original.jpg --confirm-test-folder --concurrency 1,2,4 --samples 12 --out security-results/drive-real.json
node scripts/benchmarks/private-providers.mjs --provider onedrive --test-root PRIVATE_TEST_FOLDER_ID --preview synthetic-preview.jpg --original synthetic-original.jpg --confirm-test-folder --concurrency 1,2,4 --samples 12 --out security-results/onedrive-real.json
```

The test first checks private root metadata and quota, performs a tiny write/read/remove probe, then uploads uniquely named test files and verifies them by reading bytes back. It separately measures preview and original TTFB p50/p95, total p95, transferred bytes and API operations at gradual concurrency. It stops escalation after an error or throttling response and respects Retry-After. In-flight requests may finish. Immediate cleanup is deferred when Retry-After exceeds 30 seconds. Reports retain only the generated test-file identifiers needed for later cleanup. Resume cleanup in that dedicated folder after cooldown, verifying recorded UUID filenames and IDs before deleting any test object.

These direct-provider measurements exclude the deployed website and Supabase latency. A second staging run must measure the same guest endpoints through Cloudflare, using real browser devices and representative image sizes, along with an authorized revocation and provider-outage drill. Record mobile network/device/region, preview dimensions and byte distribution, page size, provider calls per page, database calls, Cloudflare subrequests/CPU, error rate, Retry-After, full download bytes and simultaneous guests. Use representative 24-preview pages and occasional downloads at gradual, bounded concurrency. Keep active/load tests away from the production site.

The current path usually makes a metadata read plus a byte read per image, with extra operations for redirect or token refresh. A 24-preview page therefore produced 48 mock provider requests in the local test. The page-list RPC makes no provider file-list request. Stream authorization adds database checks before transfer and at bounded intervals. Provider quota units and billable usage can differ from simple HTTP request count. Account-specific quota dashboards must be reviewed before estimating cost or capacity.

Agree acceptable latency and error thresholds for the studio's real guest workload before the live run. Do not treat an isolated burst benchmark as sustained capacity. Repeat at more than one time of day and record throttling recovery.

## R2 decision

The current decision is to keep R2 optional and inactive for the new provider path. Both real benchmarks are blocked, so no measured requirement justifies enabling it. There is no automatic fallback that copies photos or starts billable storage.

If live results miss the agreed latency or concurrency requirements, first document the provider, workload, p95 latency, error/throttling rate, API usage and recovery evidence. Then estimate any proposed R2 copy using stored original bytes, derivative bytes, retention time, upload/read/list operations, the applicable storage class, the current free allowance, taxes/currency and Cloudflare backend request/CPU costs. Identify whether originals remain in Drive/OneDrive, making the R2 copy additional stored data. Obtain explicit approval of that measured reason and billing estimate before enabling a new binding, subscription or replication job. Re-run the same workload against the proposed path while preserving asset IDs, access policy and permanent event code.

The existing R2 pilot has its existing configuration. This branch changes no account billing settings.

## Official references

- [Google Drive downloads and ranges](https://developers.google.com/workspace/drive/api/guides/manage-downloads)
- [Google Drive resumable upload recovery](https://developers.google.com/workspace/drive/api/guides/manage-uploads)
- [Google Drive quotas and usage](https://developers.google.com/workspace/drive/api/guides/quotas)
- [Microsoft Graph download capability and range handling](https://learn.microsoft.com/en-us/graph/api/driveitem-get-content?view=graph-rest-1.0)
- [Microsoft Graph upload sessions and chunk rules](https://learn.microsoft.com/en-us/graph/api/driveitem-createuploadsession?view=graph-rest-1.0)
- [Microsoft application-folder permissions](https://learn.microsoft.com/en-us/graph/onedrive-sharepoint-appfolder)
- [Microsoft Graph throttling](https://learn.microsoft.com/en-us/graph/throttling)
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [Official pyvips binary installation and processing](https://libvips.github.io/pyvips/README.html)
