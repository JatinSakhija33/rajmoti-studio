# Rajmoti Studio — photography-first growth & operations roadmap (November 2026)

## Vision and operating constraints
- Brand: Rajmoti Studio, Jetpur, since 1982.
- One owner serves walk-in customers while editing, coordinating outside manufacturing, and delivering completed jobs.
- Typical customer gift budget ₹500–₹1,800. Price catalogue spans roughly ₹179–₹5,799. These are marketing bands, not verified live SKU prices.
- Preserve all real client images, client privacy, original files, identity and consent.
- No COD. Delivery requires full advance payment; pickup may be offered otherwise.
- No extra independent sources for customers, bookings or payment balances.
- Keep live website on `main`, build/test PRs first; no unreviewed production merge.

## 1. Photography conversion (current PR)
- Photography-first mobile and desktop homepage: curated real-image hero; booking CTA; real-category cards and published gallery before gifts.
- Real published reels appear when the CMS contains them. No fake preview footage.
- Package page must not alternate stale bundled and live Supabase pricing. Loading/error/offline states explicitly labelled.
- Audit admin-published hero override fields and signed-off display images prior to deployment.
- Improve wedding category only when actual client-approved wedding images exist.
- Track view_portfolio, view_package, begin_enquiry, WhatsApp click and enquiry submitted, distinguishing sessions vs products.

## 2. Portfolio & reel CMS
- Existing tools: Admin → Images, Content, Categories, Reels. Extend these rather than create duplicate editors.
- Require consent/approval indicator before publishing a client's photo; move new uploads through draft → review → published → archived lifecycle.
- Use published derivative images in public pages; retain full-resolution private originals separately.
- Add curated shoot-story collections: public image IDs, selected cover, summary, gallery order, relevant package, optional reel ID, client approval.
- Make wedding-gallery completeness visible as an admin warning until actual approved wedding images are published.
- User flows: category → shoot story → save inspiration → matching package → booking enquiry.
- Display no unsupported prices or misleading package photos.

## 3. Gift catalogue and conversion
- Reuse existing GiftCart, personalizers and Cloudflare Checkout APIs; first trace actual persistence of product metadata.
- Existing Admin → Catalogue product metadata is browser-local; do not mislabel that as published CRUD.
- Establish one authoritative products/variants source and admin publish/draft workflow with validation, photo sample fidelity, versions and rollback.
- Shop by occasion, recipient, price band and physical product; use real samples and clearly labelled mockups.
- Keep final price transparent after size/personalization; flag small/blurred uploads before checkout.
- Confirm gateway payment server-side with webhook/idempotent order entry. No COD; delivery requires paid-in-full.
- Track add-to-cart, personalization completed, checkout initiated, paid checkout, refund and product contribution margin.

## 4. Unified studio operations
- Integrate the existing Rajmoti OS Firebase named Firestore database through PR #16; start read-only.
- Android canonical `studios/rajmoti_studio` includes sessions/families/customers/production_tasks/money_transactions.
- Preserve Android numeric IDs, stage spellings and timestamps; do not duplicate Firestore sessions as new Supabase jobs just to display them.
- Define per-entity system of record and explicit mapping IDs before any bidirectional synchronization.
- One Today dashboard: incoming leads, edits due, proof approval, vendor status, ready pickup, outstanding balance.
- Link customer/family by verified normalized phone, merging only with human review when ambiguous.
- Finance changes require audit trail, idempotency and reversals, not hard deletes.

## 5. Smart Notes
- Parse shorthand with original text and formatting preserved; link by phone and source-line hash.
- Require confirmation for inferred total, date, payment/balance and job ID; flag ambiguous abbreviations.
- Present a review queue showing exactly what will be added or updated and possible duplicates.
- Never auto-write payment transactions from uncertain notes.

## Deploy verification
1. Test `npm ci`, `npm run typecheck`, `npm test`, `npm run build`.
2. Visually inspect mobile hero, portfolio cards, published reels, packages loading/error and WhatsApp booking.
3. Verify real product checkout, package data and customer photos not unexpectedly changed.
4. Deploy preview via properly configured Cloudflare Git integration / Wrangler preview, then authorize preview domain for Firebase if needed.
5. Only merge to production after reviewing preview, analytics, publish content and rollback plan.

## Access constraint discovered
The accessible Supabase connector currently lists only project `Meri Rasoi`, not Rajmoti Studio's `clxtxzeqzckgplwsotgh`; do not claim direct database inspection or schema migration until the correct project is connected.
