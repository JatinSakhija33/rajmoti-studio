# Warm Editorial Heritage Storefront Upgrade

**Prepared:** 2026-12-16  
**Ticket:** 2026-12-15 storefront upgrade  
**Repository:** `rajmoti-studio`  
**Branch:** `dev/worker-reliability`  
**Domain:** `rajmotistudio.in`

## 1. Research Findings Applied

### Brand and positioning
- Rajmoti Studio is a single physical studio in **Jetpur, Gujarat**, trusted since **1982**. The storefront must not claim a second studio or service location.
- The visual direction is **Warm Editorial Heritage**: warm ivory and sandstone surfaces, deep charcoal typography, temple brass accents, emerald action colour, editorial serif display headings, and geometric sans UI text.
- The commercial story is craft and trust: handcrafted frames, in-house photo restoration, clear size/finish pricing, and direct WhatsApp assistance from the studio.

### Catalogue and conversion findings
- Devotional frames, memorial portraits, carved mandir frames, wall art, and personalised gifts were spread across overlapping discovery surfaces. A single `/products` hub with five clear intents gives customers one browse path and keeps devotional depth distinct from gift breadth.
- Deity-led buying is the fastest route for Saurashtra and all-India devotional customers. A 17-deity shortcut strip on Home and `/products` links directly to a devotional PDP with the deity pre-selected.
- Gift discovery needs family-level entry points plus occasion filtering, not a truncated subset of products.
- Memorial and restoration customers need an explicit before/after proof and a free-restoration message rather than an unrelated sample image.
- Checkout reliability requires the PDP options to match the server allow-list in `functions/_lib/security.js`; otherwise an apparently valid Buy Now flow is rejected during order creation.

### Technical baseline findings
- The dynamic devotional catalogue migration referenced a missing `public.is_studio_admin()` function in four RLS policies, causing fresh PGlite test databases to fail during migration replay. It now uses the existing locked-down `public.has_role(auth.uid(), 'admin'::public.app_role)` helper.
- `GiftPdp` previously used non-catalogue fallback option strings for `personalisation`, `packaging`, and `orderType`. It now sends the first valid option from the product record.
- Devotional PDP order payloads now use the real `DEVOTIONAL-FRAMES` catalogue product, valid variant ids, and valid option strings.
- SEO metadata and sitemaps need every new product route to remain canonical, unique, and present in both `search-pages.json` and `public/sitemap.xml`.

## 2. Implemented Scope

### Visual system
- Added and applied Warm Editorial Heritage tokens in `src/styles.css` and `src/features/editorial/editorial.css`.
- Updated key storefront surfaces to use the new palette, editorial display type, brass borders, emerald CTAs, and warm neutral cards.

### Home and Portfolios
- Removed all `Junagadh` copy from storefront-facing source and fixed the studio location to Jetpur.
- Rewrote `src/components/portfolio-showcase.tsx` around five verticals:
  1. Weddings & Pre-Weddings
  2. Maternity & Newborn Baby
  3. Family, Anniversary & Birthday
  4. Modelling & Commercial Shoots
  5. Vintage Photo Restoration
- Added an interactive restoration before/after comparison with pointer drag, keyboard arrows, a labelled range control, and a direct WhatsApp restoration quote CTA.
- Removed unrelated photo fallback behaviour for empty verticals and added an honest empty-state request path.

### Products hub and deity navigation
- Rewrote `src/routes/products.index.tsx` with five tabs:
  1. Devotional God & Sant Frames
  2. Memorial & Pitru Tribute Frames (Swargiya)
  3. 18×24 Grand Carved Mandir/Temple Frames (₹5,799)
  4. Wall Art, Frames & Print Editions
  5. Personalized Gifts & Hampers
- Added `src/components/deity-strip.tsx` with the 17 requested deities:
  Dwarkadhish, Jalaram Bapa, Khodiyar Maa, Swaminarayan, Mogal Maa, Meldi Maa, Bajrangdas Bapa, Ramdevpir, Chamunda Maa, Somnath Mahadev, Shrinathji, Radha Krishna, Ganeshji, Hanumanji, Tirupati Balaji, Sai Baba, and Maa Ambe.
- Deity links open `/products/jalaram-bapa-temple-frame?deity=<id>` so the deity is pre-selected on the PDP.
- Removed the gift `slice(0, 16)` truncation and exposed all 14 gift families, all gifts, occasion filters, search, and wall-art filtering.

### Dynamic PDP and checkout
- `src/routes/products.$slug.tsx`:
  - Validates `?deity=` search state.
  - Passes `initialDeityId` to `DevotionalPdp` and keeps the selected deity in sync.
  - Includes product, deity/photo, size, finish, exact price, custom text/nameplate, Tithi/Swargiya date, and upload status in WhatsApp order messages.
  - Supports photo upload previews and custom text on both devotional and gift PDPs.
  - Uses valid server-accepted option values for Buy Now and gift checkout.
  - Fixed hidden file inputs that were causing document width overflow on desktop and mobile.
- Devotional pricing remains aligned with `shared/devotional-catalogue.js` and the checkout catalogue:
  - 8×12 Simple ₹399
  - 10×14 Simple ₹499
  - 12×18 Simple ₹650
  - 12×18 Glassless Acrylic ₹850
  - 16×24 Simple ₹1,499
  - 16×24 Glassless Acrylic ₹1,850
  - 18×24 Glassless Acrylic ₹1,950
  - 18×24 Carved Temple Frame ₹5,799

### SEO and discovery
- Updated temple-frame Product JSON-LD `@id` and offer URLs in `src/lib/seo.ts` to `/products/${item.id}`.
- Added `/products`, `/products/dwarkadhish-temple-frame`, `/products/jalaram-bapa-temple-frame`, and `/products/memorial-tribute-temple-frame` to:
  - `src/lib/search-pages.json`
  - `public/sitemap.xml`
  - `src/routes/sitemap[.]xml.ts`
- Kept the sitemap order consistent with `search-pages.json` so the existing search-discovery test remains green.

### Database migration safety
- Corrected the four admin-write RLS policies in `supabase/migrations/20261215010000_devotional_temple_catalogue.sql` to use `public.has_role(auth.uid(), 'admin'::public.app_role)` instead of the undefined `public.is_studio_admin()`.

## 3. Verification Evidence

### TypeScript and production build
- `node node_modules/typescript/bin/tsc --noEmit` completed successfully.
- `node node_modules/vite/bin/vite.js build` completed successfully.

### Tests added/updated
- Added `tests/upgrade-storefront.test.mjs` covering:
  - Jetpur-only copy and no Junagadh references
  - Warm Editorial Heritage tokens
  - 17-deity strip and PDP links
  - Five product tabs and 14 gift families without slicing
  - Five portfolio verticals and restoration slider
  - Pricing matrix and checkout catalogue parity
  - Server `cleanOrder` acceptance/rejection of devotional frame options
  - PDP deity/upload/WhatsApp/checkout wiring
  - Product JSON-LD, search registry, and sitemap inclusion
  - Migration admin policy helper usage
- Focused verification passed:
  - `upgrade-storefront`, `search-discovery`, `production-security`, `gift-journey`, `event-worker`, `editorial-gallery`, and `catalogue-prices`: **40 passed, 0 failed**.
  - `admin-allowlist`, `supabase-security`, `production-security`, `event-worker`, `search-discovery`, `editorial-gallery`, `gift-journey`, and `catalogue-prices`: **37 passed, 0 failed**.
- Note: the full `npm test` suite includes a long-running Python HTTP worker drainage test. In the local Windows environment it can fail during process-group teardown with `kill ESRCH` (unrelated to the storefront upgrade). Targeted storefront and security suites are green.

### Browser verification
- Ran local Vite dev server and Playwright with Microsoft Edge at:
  - Desktop: 1440×1000
  - Mobile: 390×844
- Verified no horizontal overflow on Home, Portfolios, Products, Devotional PDP, and Gift PDP at both viewports.
- Verified interactive behaviour in the browser:
  - Products hub exposes exactly five tabs.
  - Deity strip renders 17 links.
  - Gift tab renders the complete gift directory.
  - `?deity=shrinathji` selects Shrinathji on a devotional PDP.
  - Portfolios exposes five tabs and the restoration range slider updates.
- No page errors were recorded.

### Screenshots
Generated in `docs/upgrade/screenshots/`:
- `home-desktop.png`, `home-mobile.png`
- `portfolios-desktop.png`, `portfolios-mobile.png`
- `portfolios-restoration-desktop.png`
- `products-desktop.png`, `products-mobile.png`
- `product-devotional-desktop.png`, `product-devotional-mobile.png`
- `product-gift-desktop.png`, `product-gift-mobile.png`
- `browser-report.json` (no capture errors were recorded)

## 4. Owner Deployment and Smoke Check

1. Apply the corrected Supabase migration if `20261215010000_devotional_temple_catalogue.sql` has not already been applied in the target environment.
2. Build and deploy the frontend through the normal Lovable/Cloudflare workflow; do not force-push, rebase, or rewrite history.
3. Smoke-check:
   - `/` and `/portfolios` for Jetpur copy and the five portfolio verticals.
   - `/products` for all five tabs, 17 deity links, and complete gift families.
   - `/products/dwarkadhish-temple-frame?deity=shrinathji` for pre-selected deity and ₹ prices.
   - A devotional Buy Now order and a gift PDP order against the real backend.
   - `/sitemap.xml` for the new `/products` URLs.

## 5. Files of Record

- `src/styles.css`
- `src/features/editorial/editorial.css`
- `src/components/deity-strip.tsx` (new)
- `src/components/portfolio-showcase.tsx`
- `src/routes/index.tsx`
- `src/routes/products.index.tsx`
- `src/routes/products.$slug.tsx`
- `src/lib/seo.ts`
- `src/lib/search-pages.json`
- `public/sitemap.xml`
- `src/routes/sitemap[.]xml.ts`
- `supabase/migrations/20261215010000_devotional_temple_catalogue.sql`
- `tests/upgrade-storefront.test.mjs` (new)
- `docs/upgrade/2026-12-15-UPGRADE-RESEARCH-AND-IMPLEMENTATION.md` (this document)
- `docs/upgrade/screenshots/` (new)
