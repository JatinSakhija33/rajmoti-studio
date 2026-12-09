# Rajmoti Studio threat model

## Assets and actors

Assets include customer originals, children’s photographs, contact records, orders, UPI reconciliation history, merchant configuration, published portfolio media and OAuth refresh credentials. Actors include anonymous visitors, customers holding an order receipt, ordinary signed-in users, authorized studio administrators, external authentication providers and CI maintainers.

## Trust boundaries

```mermaid
flowchart TD
  B["Customer browser"] --> P["Cloudflare Pages and Functions"]
  A["Studio administrator"] --> P
  B --> S["Supabase Auth and RLS"]
  A --> S
  P --> D["D1 order ledger"]
  P --> R["Private R2 objects"]
  P --> S
  S --> G["Postgres and Storage"]
  P --> O["Google OAuth and Drive"]
```

| Boundary | Attack | Control | Residual exposure |
|---|---|---|---|
| Browser to checkout | Price/quantity forgery, retries and stolen receipt | Canonical catalogue pricing, option validation, transactional writes, rechecked idempotency key, expiring order-bound HMAC grants | A stolen unexpired receipt remains a bearer capability |
| Browser to owner API | Role spoofing, CSRF and IDOR | Verified Supabase user plus server role lookup, or signed Access JWT with issuer/audience/email checks, same-origin mutation checks | Password-only Supabase administrator access remains available |
| Browser to Postgres | Direct REST bypass of dashboard | RLS with explicit administrator role, restricted table privileges and immutable audit metadata | Selected-project access repair verified on 9 December 2026. Future drift, Auth controls and deployment bindings still require monitoring |
| Browser to photo storage | Guessing keys, SVG payloads, excessive pixels | Private storage, authorization, byte/signature/dimension checks, bounded metadata-filtered previews and local full decoding | Immutable originals receive structural inspection, complete original pixel decoding remains deferred |
| Browser to gallery | Code guessing, session theft, stale access | 128-bit random code, HttpOnly/Secure cookie, HMAC session, expiry and revocation checks | Live edge rate-limit rules remain unverified |
| Worker to Google | OAuth state substitution, token theft and SSRF | Owner initiation, cookie-bound atomically consumed state, encrypted refresh data, fixed Google API hosts | Provider account scopes and production consent require account review |
| Worker to D1 | Payment spoofing and competing writes | Customer UTR stays pending, owner bank confirmation, unique references and verified-sum triggers, audit events | Human reconciliation errors and privileged database operators |
| CI to deployment | Malicious dependency, leaked secret, bypassed checks | Pinned scanner downloads, pinned Actions, full-history secret scan and aggregate check | Required branch rules and Cloudflare integration activation require account verification |

## Abuse scenarios

1. A public signup directly calls the customer REST table. The historical source policies permit this. The new migration restores administrator predicates and removes broad staff policies.
2. Two checkout submissions race with the same request key. Each return path must compare the persisted order before issuing credentials.
3. A customer uploads a file with a JPEG prefix and malicious or enormous contents. Header inspection rejects truncated and oversized encodings. Customer-facing gallery previews receive structural checks within a four-megapixel budget and recognized metadata filtering. A separate local tool performs full decoding and re-encoding. Large immutable originals require further decoder isolation before a full sanitization claim.
4. A forged UPI callback claims payment success. Customer payment APIs retain pending status and owner bank reconciliation is required.
5. An attacker bypasses the React admin screen and calls APIs or PostgREST directly. API authorization and RLS operate independently of the screen.

## Availability and operating limits

The free Cloudflare edge, Supabase Auth, Google OAuth, browser and advisory feeds are independent dependencies. HTTP/2 handling, HTTP parsing, origin exposure, account quotas, bot controls and OTP protections require provider configuration evidence. No production stress testing was performed.

## Distributed face discovery extension

Browser tensors and vectors are attacker-controlled inputs. Private face indexes and photo authorization stay server-side. A face score filters only previously authorized asset grants. Event publication, tenant/model binding, current guest access, rate budgets and integrity checks are revalidated on the server. Expiring search references bind subsequent pagination to the same guest session. No browser query grants access to photographs.

Private provider IDs are mapped to canonical asset IDs and remain in trusted storage. Stable QR codes contain a public event code only. The optional B2 adapter is restricted to an official HTTPS endpoint, existing private bucket and tenant namespace. No provider key or upload capability is returned to clients.

Compromise of a service-role binding, encryption key or approved inference service is a privileged boundary risk. Keep cloud IAM private and separate from guest authentication. A single-instance replay cache cannot provide cross-instance replay guarantees. The prepared fallback has no active gateway invocation or production deployment. Model weight distribution, physical-device performance, labelled recognition accuracy and real provider capacity require separate acceptance evidence.

The selected website backend is `clxtxzeqzckgplwsotgh`. Its approved live repair additionally removes email-based administrator registration and client TRUNCATE/TRIGGER/REFERENCES privileges. Both live phone/contact views use invoker security. Admin Connect diagnostics expose readiness only, and actual provider sign-in and throughput remain pending. See `docs/SUPABASE_PROJECT.md` for the live receipt, synthetic rehearsal limits and release plan.
