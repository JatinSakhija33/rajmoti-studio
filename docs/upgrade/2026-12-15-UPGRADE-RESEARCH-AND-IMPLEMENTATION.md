# Rajmoti Studio storefront upgrade — research & implementation reference

**Date:** 15–16 December 2026
**Branch:** `dev/worker-reliability` (synced to Lovable — history preserved, no force-push/rebase)
**Live site audited:** https://rajmotistudio.in

> **Reference image note.** No reference image or mockup attachment was included with the brief, and the
> image-generation tool available in this environment rejects requests ("Invalid credential"). This
> document is therefore the written reference deliverable: it records what the live site does today, what
> leading photo-gift and portfolio sites do, what was built, and what the studio owner still needs to do
> (prices, migration, deployment). Variant previews are composed in the browser from the real studio
> photography (`FrameMockup`) rather than AI-generated mockups.

---

## 1. Live-site audit (before this upgrade)

Captured with Playwright + Edge at 1440×900 on 15 Dec 2026. Raw data and screenshots are in
`D:/CodexData/Temp/opencode/rajmoti-upgrade/live/` (`report.json`, `*.png`) — not committed because they
are build artefacts.

| Route | Status | Finding |
|---|---|---|
| `/` | 200 | Hero title "Photo studio in Jetpur." with no product or portfolio path. **15 of 30 images broken** on first view. Old floating WhatsApp button only. No reviews summary, no best-sellers. |
| `/portfolios` | 200 | Only 4 images above the fold — no category filter tabs, no story galleries, no restoration before/after, no CTA tailored to the selected genre. |
| `/portfolios/baby`, `/maternity`, `/family` | 200 | Each loads a flat grid; **14–16 of 25 images broken** in the first viewport. `/portfolios/wedding` loads **0 images** (empty gallery with no explanation or alternative action). |
| `/products` | 200 | Served the same page as `/gifts` — a single gift directory. No devotional frames, no memorial frames, no temple frames, no subcategory tabs, no size/finish model. |
| `/products/:slug` | — | Did not exist as a product-detail route. Gifts opened a flat `/gifts/...` landing page with text only. |
| `/gifts` | 200 | 16 images in initial view, **6 broken**. No pricing, no variant selection, no upload, no online ordering. |
| `/gifts/ceramic-photo-mug` | 200 | Static SEO page (1 image, no variants, no price, no cart). |
| `/api/catalogue-prices` | 200 | `{"configured":false,"revision":null,"prices":{}}` — no gift prices published. |
| `/api/devotional-catalogue` | 200 | Returned the HTML app shell — the devotional catalogue API did not exist in production yet. |
| `/sitemap.xml` | 200 | Only legacy `/gifts` discovery pages; no `/products`, no devotional PDPs. |

Diagnosis: the site had strong studio photography and local-SEO copy, but no conversion architecture —
visitors could not move from a hero to a relevant portfolio or product, could not see prices, and could
not act on a product without leaving the site.

---

## 2. Research — what best-in-class sites do

Twelve live gift-commerce sites and four portfolio-inspiration sources were fetched on 15 Dec 2026 (raw
extract: `D:/CodexData/Temp/opencode/rajmoti-upgrade/research-raw.json`). Zazzle, Pixieset and Brooke
Shaden blocked automated fetches (403 / network error) and were not used as evidence; Format's
inspiration URL was a 404. Signals counted across the fetched pages: `custom`/`personaliz*` 11,
`corporate` 11, `upload` 8, `size` 8, `occasion` 8, `review`/`rating` 7+4, `recipient` 7, `photo gift` 7,
`preview` 4, `filter` 3.

| Source | What works | What we adopted |
|---|---|---|
| [Zoomin](https://www.zoomin.com/) | Category-first navigation (Photobooks, Prints, Frames, Calendars, Décor) with a customisation-first headline. | Product hub starts with subcategory tabs and "Starting at ₹399" badges on every card. |
| [Shutterfly](https://www.shutterfly.com/photo-gifts/) | "Discover our most-loved gifts" carousel, "Curated picks for your people", gifting-by-recipient blocks. | Home "Featured best-sellers" carousel; gift hub groups products by family (mugs, keychains, cushions…). |
| [Snapfish](https://www.snapfish.com/photo-gifts) | "Shop by occasion" entry points and a visible FAQ on the category page. | Gift families carry plain-language descriptions; PDP carries spec sheet + compare table; hub carries size/finish guidance. |
| [IGP](https://www.igp.com/) | Celebration-led shopping blocks and "Best Selling Gifts" placement above the fold. | Home gateway separates the two buying intents (photography vs frames/gifts) with clear starting prices. |
| [Printvenue](https://www.printvenue.com/) | "Most popular products", recently-viewed, corporate/bulk orientation and FAQ. | Corporate & return-gift family; "Custom quote · WhatsApp" instead of hiding unpriced SKUs. |
| [PersonalizationMall](https://www.personalizationmall.com/) | Explicit recipient ("Find a gift for everyone") and "free personalization" value callouts. | "Free photo restoration included" badge on memorial and upload products; upload-first customisation box. |
| [Vistaprint India](https://www.vistaprint.in/) | Dense category taxonomy, size-led product naming, calendars/stationery as first-class categories. | Full 18-category gift taxonomy preserved (no product dropped) and grouped into 9 families; desk calendar added. |
| [FNP](https://www.fnp.com/personalised-gifts) | Price-anchored title ("@249"), occasion filters, trust band (delivery, quality). | "Starting at ₹399" anchors; filter/search/sort toolbar; trust chips (Since 1982, unbreakable acrylic, Pan-India shipping). |
| [Mixbook](https://www.mixbook.com/) | Review proof and "in time for…" delivery reassurance near the top. | Google Reviews summary (4.8★ Jetpur / Junagadh) on Home without inventing quotes. |
| [Giftcart](https://giftcart.com/) | Occasion/recipient portal patterns. | Existing `/gifts` occasion-and-recipient finder kept as a secondary entry point and linked from the hub. |
| [Joe McNally](https://joemcnally.com/) | Portfolio organised as named bodies of work/stories, not an undifferentiated gallery. | Story-driven portfolio galleries (`SHOWCASE_STORIES`) with 15–20 hero frames per story. |
| [Awwwards portfolio index](https://www.awwwards.com/websites/portfolio/) | Filter-first portfolio browsing and full-bleed imagery. | Client-side filter tabs with keyboard support, masonry preview on Home, accessible lightbox. |
| [Squarespace portfolio templates](https://www.squarespace.com/templates/browse/portfolio) | Clear category segmentation and generous whitespace. | Tabbed portfolio layout with per-genre empty states instead of a blank grid. |

Common gaps the studio can own that marketplaces cannot: a real local story ("Trusted since 1982 ·
Jetpur & Junagadh"), free old-photo restoration for memorial portraits, human WhatsApp ordering alongside
online checkout, and made-in-Jetpur handcrafting.

---

## 3. What was implemented

### 3.1 Home (`/`) — conversion hub

- **Split-path hero gateway** (`src/components/home-path-gateway.tsx`): "Trusted Since 1982 · Jetpur &
  Junagadh" gateway with two cards —
  *Photography & Films* (Weddings, Maternity, Baby, Modelling & Commercial) → `/portfolios`, and
  *Devotional, Memorial & Personalized Gifts* ("Starting at ₹399 · Pan-India Shipping") → `/products`.
- **Featured best-sellers carousel** (`home-best-sellers.tsx`): accessible scroll-snap carousel with
  arrows, dots, keyboard and slide counter. Four frame slides per subcategory — 18×24 Temple Frame with
  Canopy Lights & Ghanti, Glassless Acrylic God Frames, Memorial Tribute Frames with Restoration,
  Personalized Gifts — each with a "Starting at ₹399" badge, followed by four live-priced gift slides
  pulled from the merged catalogue (`useProducts`).
- **Curated 6-image masonry portfolio preview** (`home-portfolio-masonry.tsx`) using real published
  work, linking into `/portfolios`.
- **Google Reviews summary** (`home-reviews-summary.tsx`): 4.8★ Jetpur / Junagadh summary, trust points
  and a Google Maps link. No review quotes are fabricated.
- **Sticky WhatsApp quick-inquiry bar** (`home-quick-bar.tsx`): WhatsApp, book-a-shoot, order-frame and
  call actions, dismissible, replaces the old floating button; the duplicate mobile dock is suppressed on
  Home so only one bar shows.

### 3.2 Portfolios (`/portfolios`)

`src/components/portfolio-showcase.tsx` + `src/lib/portfolio-showcase-data.ts` + restored artwork in
`public/portfolio/restoration/`.

- Five filter tabs: **Weddings & Pre-Weddings · Maternity & Newborn Baby · Family & Studio Portraits ·
  Modelling & Commercial Shoots (Junagadh Studio) · Vintage Photo Restoration (Before/After)**.
  Tabs implement the WAI-ARIA tab pattern with roving tabindex and arrow-key navigation.
- **Story-driven galleries** built from `published-portfolio.json` — each story shows 15–20 hero images as
  lazy-loaded WebP (maternity-baby: 4 stories, family: 2 stories; up to 20 images per story).
- **Accessible lightbox**: `role="dialog"`, focus trap, Esc/arrow keys, scroll lock, image counter,
  right-click drag protection, and the contextual CTA **"Book a Similar Shoot on WhatsApp"**.
- **Interactive Before/After restoration slider**: pointer-drag + range input comparing
  `archive-print-before.jpg` (aged/faded derivative generated from the studio memorial photograph) against
  the restored `memorial-tribute-18x24-temple-frame.jpg`. Honestly labelled as an illustrative studio
  restoration workflow because the repository contains no genuine before/after pair.
- **Honest empty states** for Weddings and Modelling (no published photos in those categories yet): an
  explanation, WhatsApp CTA, and links to `/portfolios/wedding` and `/contact?session=Modelling / Commercial`.

### 3.3 Catalogue hub (`/products`, `/gifts` aligned)

`src/routes/products.index.tsx` — URL-driven state via `validateSearch` (`tab`, `q`, `sort`).

- **Subcategory tabs** (keyboard accessible `tablist`): All Products · Devotional God & Sant Frames ·
  Memorial & Pitru Tribute Frames · Grand Carved Temple Frames (18×24) · Personalized Photo Gifts.
- **Search + sort** toolbar: featured/default, price low→high, price high→low, name A→Z; search matches
  product copy and deity names (e.g. "Shrinathji", "Khodiyar"); a result counter and "Reset filters".
- **17+ deity strip**: every deity (the 17 requested plus Guru Nanak Dev Ji) links to the unified custom
  frame builder with `?deity=<id>`, showing the deity portrait or a monogram.
- **Devotional product cards** for all four seeded frame products (no `.slice(0, 16)` truncation):
  Devotional God & Sant Frame builder, Dwarkadhish, Jalaram Bapa and Memorial Tribute — each with
  starting price, restoration/temple/lighting feature bullets and a "Configure size & finish" CTA.
- **Gift families**: all 128 gift products (seed + extras) are shown, grouped into nine families —
  Mugs & Bottles · Keychains & Magnets · Cushions & Textiles · LED Lamps, Engraved Wooden Plaques &
  Crystal · Photo Collages, Frames, Acrylic & Wall Decor · Albums, Diaries & Desk Calendars ·
  Photo Tech, Bags & Wearables · Puzzles, Hampers & Surprise Gifts · Corporate & Return Gifts.
  Every card shows the live minimum price when published, otherwise "Custom quote · WhatsApp".
- **Newly added explicit catalogue items** in `src/features/catalogue/gift-extras.json` (prices `null`
  until the studio sets them in Admin): `MUG-008` inner-colour photo mug (red/blue/yellow), `TEX-008`
  couple photo cushion (square/heart/double-sided), `KEY-012` Spotify/QR-code keychain (acrylic single &
  double-sided, wooden QR), `KEY-013` name keychain (acrylic/wooden), `STA-008` desk photo calendar
  (A5/A4/corporate), `COR-008` personalised badge/pin (round, square, magnetic back), `COR-009` corporate
  return-gift bottle (500/750 ml steel, glass). Together with the seed catalogue this covers every item
  named in the brief: ceramic/magic/inner-colour mugs, acrylic/wooden single & double-sided keychains,
  Spotify/QR and name keychains, sequin/fur/couple cushions, engraved wooden plaques, LED photo lamps,
  collages, wall clocks, bottles, badges and desk calendars.

### 3.4 Unified dynamic PDP (`/products/:slug`)

`src/routes/products.$slug.tsx` — one page per product, no per-size routes.

**Frame PDP** (God & Sant builder, Dwarkadhish, Jalaram Bapa, Memorial Tribute):

- **Variant matrix with exact pricing** — every size/finish combination is on one page; selecting a
  variant live-updates price with a smooth transition, the gallery preview, the description and spec
  sheet. URL search params (`size`, `finish`, `deity`) seed the selection and stay deep-linkable.
- **Deity deep links**: `?deity=<id>` opens the builder on the entry **8×12 Simple (₹399)** variant and
  updates the H1 dynamically (e.g. *"Shrinathji Devotional Photo Frame with Custom Nameplate"*) while
  keeping the product's own temple edition default when no deity is requested. Care is taken to escape
  user-facing strings; free text is never sent as an option field.
- **Live mockup gallery** (`src/components/frame-mockup.tsx`): finish-specific CSS composition of the real
  deity/memorial image inside Simple, Glassless Acrylic or Carved Temple frames, alongside real product
  photography. Simple vs acrylic shows the glass/acrylic sheen difference; temple shows carved border,
  dual overhead canopy spotlights and the hanging brass ghanti. For the memorial product, Simple and
  Glassless Acrylic mockups use `public/products/temple-frames/memorial-portrait-crop.jpg` (a portrait +
  nameplate crop of the temple product photo) so the preview shows a single frame rather than a frame
  inside a frame; the Temple finish and uploaded photos use the original image.
- **Wall Scale Preview toggle**: 8×12 vs 12×18 vs 18×24 (plus active size) shown at consistent scale
  next to a sofa (and a mandir context), with clickable size selection.
- **Customisation box**:
  - God frames: deity quick-chips + searchable selector (all 17+ deities + "upload my own photo").
  - Memorial & gifts: direct photo upload with the **"Free Old Photo Restoration Included"** badge.
  - Custom text / nameplate field with ગુજરાતી / हिन्दी / English script tabs: Name, Date, Tithi and
    blessing/message (shown for Swargiya frames and optional on God frames).
- **Per-variant spec sheet** (`DEVOTIONAL_VARIANT_SPECS` in `shared/devotional-catalogue.js`): frame
  style, material, front, glass vs unbreakable glassless acrylic, canopy lighting, hardware (ghanti),
  weight, shipping box, shipping notes and description for all 8 variants, plus a **compare-all-variants**
  table listing price and SKU for every size/finish.
- **Dual CTA**: "Buy Now" (posts a valid gift-order line to the existing orders pipeline with
  `kind: "frame"`, photo slots and design settings; online payment or studio collection as configured)
  and **"Order & Send Photo on WhatsApp"** which prefills Product Name, Size, Finish, Deity/Subject,
  Custom Text and the **dynamic price**.
- **Dynamic Product JSON-LD** (`shared/pdp-jsonld.js`): `Product` with `AggregateOffer`
  (`lowPrice 399`, `highPrice 5799`, `offerCount 8`) listing every variant as an `Offer` with price, SKU
  and deep-link URL. Head emits it on first paint; `useLiveProductJsonLd` updates the script in place when
  the selected deity/title changes.

**Gift PDP** (`/products/MUG-001`, `KEY-012`, …): unified layout using the live merged catalogue
(`useProducts`), variant grid with live or "Custom quote" prices, gallery + sample thumbs, photo upload
with the restoration badge, script tabs with name/message fields, spec sheet, live `Product` JSON-LD,
WhatsApp prefill and mobile sticky CTA.

**Pricing matrix (source of truth: `shared/devotional-catalogue.js`, mirrored in SQL seed, gift-extras
variants, `functions/_lib/security.js` and the test suite):**

| Variant ID | Size | Finish | Price (₹) | SKU |
|---|---|---|---|---|
| `8x12-simple` | 8×12 in | Simple Frame | 399 | RM-DF-8X12-SMP |
| `10x14-simple` | 10×14 in | Simple Frame | 499 | RM-DF-10X14-SMP |
| `12x18-simple` | 12×18 in | Simple Frame | 650 | RM-DF-12X18-SMP |
| `12x18-acrylic` | 12×18 in | Glassless Acrylic (Unbreakable) | 850 | RM-DF-12X18-ACR |
| `16x24-simple` | 16×24 in | Simple Frame | 1,499 | RM-DF-16X24-SMP |
| `16x24-acrylic` | 16×24 in | Glassless Acrylic (Unbreakable) | 1,850 | RM-DF-16X24-ACR |
| `18x24-acrylic` | 18×24 in | Glassless Acrylic (Unbreakable) | 1,950 | RM-DF-18X24-ACR |
| `18x24-temple` | 18×24 in | Carved Temple Frame (Mandir Edition, canopy spotlights + brass ghanti) | 5,799 | RM-MANDIR-1824 |

### 3.5 Backend, pricing security & SEO surfaces

- `functions/_lib/security.js`: `calculateVariantPricePaise` now understands `DEVOTIONAL-FRAMES`
  size/finish combinations (temple → ₹5,799; acrylic 12×18/16×24/18×24 → ₹850/₹1,850/₹1,950; simple
  8×12/10×14/12×18/16×24 → ₹399/₹499/₹650/₹1,499) and rejects unsupported combinations. Verified:
  `cleanOrder` accepts a memorial PDP line at ₹5,799 (+ ₹100 standard home delivery) and every priced
  variant totals correctly.
- `src/lib/seo.ts`: `templeFrameProductsJsonLd()` now points at `/products/<id>` URLs with an
  `AggregateOffer` that includes a per-variant `offers` list (₹399–₹5,799, 8 offers).
- `src/lib/search-pages.json`: added `/products` to `pages`; added `devotionalProducts` (4 entries:
  `devotional-god-frame`, `dwarkadhish-temple-frame`, `jalaram-bapa-temple-frame`,
  `memorial-tribute-temple-frame`) and 8 `featuredGiftProducts` (`MUG-001`, `MUG-008`, `KEY-012`,
  `TEX-003`, `TEX-008`, `LED-002`, `WOD-001`, `FRM-006`).
- `functions/_middleware.js`: edge SEO shells cover the new pages, emit `Product` + `AggregateOffer`
  JSON-LD for `/products/*`, add related-page internal links and treat `/products` / `/products/*` as
  indexable canonical pages (clean URLs, query strings stripped).
- `public/_routes.json`: removed the blanket `/products/*` exclude so PDP URLs reach the middleware;
  only real static assets under `/products/` (sample JPGs, `collections/*`, `temple-frames/*`) plus
  `/assets/*`, `/portfolio/*`, `/editorial/*`, `/deities/*`, `/demo/*`, `robots.txt`, `sitemap.xml` are
  excluded from Functions.
- `public/_headers`: cache rules for rebuilt frame/collection imagery and sample photos.
- `src/routes/sitemap[.]xml.ts` and `public/sitemap.xml`: include `/products`, the four devotional PDPs
  and the eight featured gift PDPs (sitemap order mirrors `search-pages.json` and the test assertion).
- Navigation: `SiteNav` "Products" and footer links now go to `/products` (with a `/gifts` directory
  link kept); `HomeGiftCollections` links into the hub tabs; legacy `/gifts/<slug>` pages now deep-link
  to their `/products/<SKU>` PDP for online personalisation.

### 3.6 Design, accessibility, performance

- New stylesheet `src/features/editorial/storefront.css` shares the studio's editorial palette (forest
  green `#203e2c`, warm gold `#8b6d3f`, cream paper) across every new surface; responsive down to 360 px;
  `prefers-reduced-motion` respected for carousels, price transitions and slider.
- Fixed horizontal overflow caused by `.editorial label input { width: 100% }` stretching `.sr-only`
  file inputs: visually-hidden inputs are now constrained to 1×1 px inside their labels. This also cured
  the long-standing overflow on `/gifts`.
- Accessible names on icon buttons, `aria-pressed`/`aria-selected` state, visible focus rings, keyboard
  operable carousels/tabs/lightbox, touch targets ≥ 44 px on primary actions.
- Portfolio grids use lazy WebP from the existing asset pipeline; new UI is code-split per route by the
  existing TanStack Router file routes.

---

## 4. Verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass (no errors) |
| `vite build` | Pass — production bundle built and previewed locally |
| `tests/upgrade-storefront.test.mjs` | 7/7 pass: pricing matrix, variant↔spec↔price parity, 17 deities, JSON-LD AggregateOffer (low 399 / high 5799 / 8 offers), `cleanOrder` memorial line (₹5,799 + ₹100 delivery) and every variant total, gift-family coverage, SEO/sitemap/middleware routes |
| `tests/search-discovery.test.mjs`, `tests/catalogue-prices.test.mjs` | Pass with updated page lists/sitemap (12/12 across the three suites) |
| `tests/gift-journey.test.mjs` (and other suites importing `node:sqlite`) | Not runnable on the local Node 20.18.0 binary (`node:sqlite` needs Node ≥ 22; repo `.node-version` is 22.23.5). Pre-existing environment limitation, unrelated to these changes. |
| Playwright + Edge walkthrough of `/`, `/products`, `/portfolios`, `/gifts`, `/products/devotional-god-frame?deity=shrinathji`, `/products/memorial-tribute-temple-frame`, `/products/MUG-001` at desktop (1440) and mobile (390) | 200 OK, zero console/page errors from app code, zero broken images, zero horizontal overflow |
| Merge of `origin/dev/worker-reliability` (editorial About/Contact/Packages/Portfolios-shell work + RLS policy fix, through `3a978d9`) | Resolved in `a20d6d9` keeping this branch's unified storefront/PDP/portfolio showcase, Home gateway, and Home/PDP copy. `tsc`, the three test suites, `vite build`, the 6-page probe (desktop + mobile) and the Playwright interaction script were re-run after the merge: all pass. |

Local preview screenshots and the machine-readable walkthrough report live in
`D:/CodexData/Temp/opencode/rajmoti-upgrade/shots/` (not committed).

---

## 5. Owner follow-ups (required before/after deploy)

1. **Apply the Supabase migration** `supabase/migrations/20261215010000_devotional_temple_catalogue.sql`
   so `/api/devotional-catalogue` returns data from Supabase (`source: "supabase"`) instead of the built-in
   seed fallback. (The API seeds the 3 original frame products; the generic `devotional-god-frame` builder
   is served from the shared catalogue and the hub falls back to an existing God-frame product if the
   database does not include it.)
2. **Publish prices for personalised gifts in Admin** (`/api/catalogue-prices`). Gift variants were left
   deliberately `price: null` rather than inventing prices — the UI shows "Custom quote · WhatsApp" and
   the WhatsApp message asks for a quote. Devotional/memorial/temple frame prices are already live from
   the matrix above.
3. **Verify physical specs** in `DEVOTIONAL_VARIANT_SPECS` (weights, box sizes, courier notes) against
   actual 8×12–18×24 packing; values are realistic defaults, not measured studio data.
4. **Deploy** — this branch is committed and pushed to `origin/dev/worker-reliability`; deployment to
   production/Lovable was not possible from this environment (no deploy credentials). After deploy,
   resubmit `/sitemap.xml` in Google Search Console.
5. **Replace illustrative imagery when available**: the restoration "before" frame is derived from the
   studio's memorial photo so the slider is honest but illustrative; real client before/after pairs would
   be stronger. Missing deity portraits (Mogal Maa, Meldi Maa, Bajrangdas Bapa, Ramdevpir, Chamunda Maa,
   Sai Baba, Guru Nanak) fall back to monograms in the deity strip and `FrameMockup` until the studio
   supplies photos.
6. **Publish wedding and modelling stories** when cleared photos are ready — the tabs already have
   designed empty states with WhatsApp CTAs that will be replaced automatically by stories.

---

## 6. Key files

**New**
- `shared/pdp-jsonld.js`, `shared/pdp-jsonld.d.ts`
- `src/components/frame-mockup.tsx` (`FrameMockup`, `WallScalePreview`)
- `src/components/home-path-gateway.tsx`, `home-best-sellers.tsx`, `home-portfolio-masonry.tsx`,
  `home-reviews-summary.tsx`, `home-quick-bar.tsx`
- `src/lib/portfolio-showcase-data.ts`
- `src/features/editorial/storefront.css`
- `public/portfolio/restoration/archive-print-before.jpg`
- `public/products/temple-frames/memorial-portrait-crop.jpg`
- `docs/upgrade/2026-12-15-UPGRADE-RESEARCH-AND-IMPLEMENTATION.md` (this reference document)
- `tests/upgrade-storefront.test.mjs`

**Changed**
- `shared/devotional-catalogue.js` (+ `.d.ts`): `DEVOTIONAL_VARIANT_SPECS`, `devotional-god-frame`
- `src/features/catalogue/gift-extras.json`: `MUG-008`, `TEX-008`, `KEY-012`, `KEY-013`, `STA-008`,
  `COR-008`, `COR-009`
- `src/routes/index.tsx`, `src/routes/portfolios.index.tsx`, `src/routes/products.index.tsx`,
  `src/routes/products.$slug.tsx`, `src/routes/gifts_.$productSlug.tsx`
- `src/components/portfolio-showcase.tsx`, `home-best-sellers.tsx`, `home-gift-collections.tsx`,
  `site-nav.tsx`, `site-footer.tsx`
- `src/routes/sitemap[.]xml.ts`, `src/lib/seo.ts`, `src/lib/search-pages.json`
- `functions/_lib/security.js`, `functions/_middleware.js`
- `public/sitemap.xml`, `public/_routes.json`, `public/_headers`
- `tests/search-discovery.test.mjs`
