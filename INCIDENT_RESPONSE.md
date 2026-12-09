# Incident response and rollback

## First response

Record the incident time in IST and UTC, affected service, observed behavior and a sanitized request identifier. Preserve Cloudflare logs, Supabase Auth logs, RLS exports, D1 audit events and private object metadata in restricted storage. Avoid exporting customer photographs into issue trackers.

For payment anomalies, stop fulfilment of affected orders and independently reconcile the beneficiary, amount, reference and bank settlement. Preserve the original audit trail. Record corrections as additional events.

For photograph exposure, revoke the affected gallery, disable the compromised grant or rotate its signing secret, and verify bucket access. A signing-secret rotation invalidates outstanding links. Communicate replacement links privately when service resumes.

For administrator compromise, revoke provider sessions, disable the affected account, rotate exposed credentials and review role assignments. Remove unauthorized role rows only after identifying legitimate owners. Coordinate customer notification and applicable reporting obligations with the studio owner.

## Containment controls

- Set `GIFT_CHECKOUT_ENABLED=false` to pause new online checkout while retaining the catalogue and quotation flow.
- Set `EVENT_ENGINE_V2_ENABLED=false` to disable that optional event API if required.
- Revoke an individual gallery through the owner action before rotating all gallery sessions.
- Rotate `ORDER_UPLOAD_SECRET`, `EVENT_GALLERY_SECRET`, Google client credentials and any privileged Supabase credentials according to the affected boundary.
- Keep customer originals and order records during investigation.

## Before deployment

The audit baseline is main commit `1853b125fa76eacb7d1ecc63a6c6c162bf10e78c`. A local source/configuration archive and baseline logs were captured before changes. These contain repository configuration and provide no backup of production data or deployment-secret values.

Before applying database changes, export D1, export the intended Supabase schema/policies and take a recoverable database backup using the provider's existing available facilities. Record Cloudflare binding names, secret names, deployment ID and the current environment configuration in restricted operational storage. Check the project identity before any migration. This session lacked access to the intended Supabase and Cloudflare accounts.

Apply `db/migrations/0006_verified_payment_caps.sql` only after checking for existing overpayments. Reconcile existing invalid rows with the owner before enabling enforcement. Apply `supabase/migrations/20261209075123_production_security_controls.sql` once, in staging first. Test a known owner session and an ordinary signup independently. Existing broad staff access is deliberately removed. Legitimate staff require explicit administrator authorization under the existing role model.

## Rollback

1. Pause checkout or the affected feature if its state is inconsistent.
2. Roll back Pages to the recorded previous deployment, or create a normal revert commit on a review branch. Avoid history rewrites. The audit branch includes a merge of the existing security branch, so inspect merge parent selection before reverting that merge.
3. Keep the repaired database authorization, append-only audit and payment caps in place during an application rollback when compatible. Reinstating permissive customer-data policies would restore the identified exposure.
4. If a schema rollback is essential, prepare a reviewed compensating migration from the restricted pre-change schema export. Restore data only from the recorded recoverable backup and verify row counts and payment sums first. Never drop the audit table or customer media as routine rollback cleanup.
5. Run checkout, private-photo access, anonymous/customer/admin negative tests and reconciliation checks. Reopen only after the owner approves the observed result.

## Recovery checks

Verify account ownership, authorized role rows, private bucket flags, signing-secret rotation, payment totals, gallery expiry/revocation and SEO/public portfolio rendering. Review `admin_audit_events` in Supabase and `order_events` in D1. The current R2 catalogue-price edits and some event operations have incomplete durable administrator auditing, recorded in the audit as an outstanding risk.
