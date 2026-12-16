import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEVOTIONAL_DEITIES, DEVOTIONAL_PRICING_MATRIX } from "../shared/devotional-catalogue.js";
import extras from "../src/features/catalogue/gift-extras.json" with { type: "json" };
import { cleanOrder } from "../functions/_lib/security.js";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("storefront copy names Jetpur only and has no Junagadh references", () => {
  for (const file of [
    "src/routes/index.tsx",
    "src/components/portfolio-showcase.tsx",
    "src/components/deity-strip.tsx",
    "src/routes/products.index.tsx",
    "src/routes/products.$slug.tsx",
    "src/lib/seo.ts",
  ]) {
    assert.doesNotMatch(read(file), /Junagadh/i, file);
  }
  for (const file of [
    "src/routes/index.tsx",
    "src/components/portfolio-showcase.tsx",
    "src/routes/products.index.tsx",
    "src/lib/seo.ts",
  ]) {
    assert.match(read(file), /Jetpur/, file);
  }
});

test("Warm Editorial Heritage design tokens exist in both style layers", () => {
  const styles = read("src/styles.css").toLowerCase();
  const editorial = read("src/features/editorial/editorial.css").toLowerCase();
  const tokens = {
    "warm ivory": ["--warm-ivory", "#faf7f2"],
    sandstone: ["--sandstone", "#f2ece1"],
    "deep charcoal": ["--deep-charcoal", "#1c1917"],
    "temple brass": ["--temple-brass", "#b8860b"],
    emerald: ["--emerald", "#15803d"],
  };
  for (const source of [styles, editorial]) {
    for (const [name, [token, hex]] of Object.entries(tokens)) {
      assert.ok(source.includes(token), name + " token");
      assert.ok(source.includes(hex), name + " hex");
    }
  }
});

test("deity strip exposes exactly 17 requested deities and links to devotional PDPs", () => {
  const required = [
    "dwarkadhish",
    "jalaram-bapa",
    "khodiyar-maa",
    "swaminarayan",
    "mogal-maa",
    "meldi-maa",
    "bajrangdas-bapa",
    "ramdevpir",
    "chamunda-maa",
    "somnath-mahadev",
    "shrinathji",
    "radha-krishna",
    "ganeshji",
    "hanumanji",
    "tirupati-balaji",
    "sai-baba",
    "maa-ambe",
  ];
  const strip = read("src/components/deity-strip.tsx");
  const block = strip.match(/const REQUIRED_DEITY_IDS = \[([\s\S]*?)\];/)?.[1] || "";
  const ids = [...block.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(ids, required);
  assert.ok(!ids.includes("guru-nanak"));
  for (const id of required) {
    assert.ok(
      DEVOTIONAL_DEITIES.some((deity) => deity.id === id),
      id,
    );
  }
  assert.match(strip, /to="\/products\/\$slug"/);
  assert.match(strip, /search=\{\{ deity: deity\.id \}\}/);
  assert.match(read("src/routes/index.tsx"), /to="\/products"/);
  assert.match(read("src/routes/products.index.tsx"), /<DeityStrip \/>/);
});

test("products hub has the five requested tabs, complete gift families and no gift slice", () => {
  const hub = read("src/routes/products.index.tsx");
  for (const marker of [
    'id: "devotional-god-sant"',
    'id: "memorial-tribute"',
    'id: "carved-temple-18x24"',
    'id: "wall-art-prints"',
    'id: "personalized-gifts"',
  ]) {
    assert.ok(hub.includes(marker), marker);
  }
  const tabs = hub.match(/const SUBCATEGORY_TABS[\s\S]*?\];/)?.[0] || "";
  assert.equal((tabs.match(/\{ id: "[^"]+", label:/g) || []).length, 5);
  assert.doesNotMatch(hub, /\.slice\(\s*0\s*,\s*16\s*\)/);
  const families = hub.match(/const GIFT_FAMILIES[\s\S]*?\];/)?.[0] || "";
  assert.equal((families.match(/\{ label: "[^"]+", productId:/g) || []).length, 14);
  for (const id of [
    "MUG-001",
    "KEY-001",
    "TEX-003",
    "TEX-002",
    "WOD-001",
    "LED-004",
    "FRM-006",
    "SHP-012",
    "MUG-006",
    "COR-004",
    "STA-003",
    "COR-005",
    "ALB-001",
  ]) {
    assert.ok(families.includes('productId: "' + id + '"'), id);
  }
  assert.match(hub, /All Gift Families/);
});

test("portfolio showcase has five verticals and an interactive restoration sample", () => {
  const source = read("src/components/portfolio-showcase.tsx");
  for (const label of [
    "Weddings & Pre-Weddings",
    "Maternity & Newborn Baby",
    "Family, Anniversary & Birthday",
    "Modelling & Commercial Shoots",
    "Vintage Photo Restoration",
  ]) {
    assert.ok(source.includes(label), label);
  }
  assert.match(source, /aria-label="Restoration before and after comparison"/);
  assert.match(source, /onPointerMove=/);
  assert.match(source, /onPointerDown=/);
  assert.match(source, /type="range"/);
  assert.match(source, /Send Photo for Free Restoration Quote/);
  assert.doesNotMatch(source, /Junagadh/i);
});

test("pricing matrix matches the published and checkout catalogue prices", () => {
  const expected = {
    "8x12:simple": 399,
    "10x14:simple": 499,
    "12x18:simple": 650,
    "12x18:acrylic": 850,
    "16x24:simple": 1499,
    "16x24:acrylic": 1850,
    "18x24:acrylic": 1950,
    "18x24:temple": 5799,
  };
  const actual = Object.fromEntries(
    DEVOTIONAL_PRICING_MATRIX.map((row) => [`${row.size_code}:${row.finish_code}`, row.price_inr]),
  );
  assert.deepEqual(actual, expected);
  const frames = extras.products.find((item) => item.id === "DEVOTIONAL-FRAMES");
  assert.ok(frames);
  assert.deepEqual(
    Object.fromEntries(frames.variants.map((variant) => [variant.id, variant.price])),
    Object.fromEntries(DEVOTIONAL_PRICING_MATRIX.map((row) => [row.id, row.price_inr])),
  );
});

test("server checkout accepts valid temple frame options and rejects invalid ones", () => {
  const base = {
    name: "Upgrade QA",
    phone: "9876543210",
    type: "Devotional Frame",
    fulfillment: "studio_collection",
    paymentChoice: "pay_at_studio",
    quote: [
      {
        productId: "DEVOTIONAL-FRAMES",
        variantId: "18x24-temple",
        quantity: 1,
        personalisation: "Deity portrait or uploaded memorial photo",
        packaging: "Safe Bubble-Box Shipping",
        orderType: "Finished",
      },
    ],
  };
  const order = cleanOrder(base);
  assert.equal(order.totalAmountPaise, 579900);
  assert.throws(
    () =>
      cleanOrder({
        ...base,
        quote: [{ ...base.quote[0], personalisation: "Invalid option" }],
      }),
    /Invalid product options/,
  );
});

test("dynamic PDP wires deity selection, uploads, WhatsApp fields and valid Buy Now payload", () => {
  const pdp = read("src/routes/products.$slug.tsx");
  assert.match(pdp, /validateSearch/);
  assert.match(pdp, /deity: typeof s\.deity === "string"/);
  assert.match(pdp, /initialDeityId=\{deity\}/);
  assert.match(pdp, /productId: "DEVOTIONAL-FRAMES"/);
  assert.match(pdp, /personalisation: "Deity portrait or uploaded memorial photo"/);
  assert.match(pdp, /packaging: "Safe Bubble-Box Shipping"/);
  assert.match(pdp, /orderType: "Finished"/);
  assert.match(pdp, /Photo Upload Status/);
  assert.match(pdp, /Custom Text \/ Nameplate/);
  assert.match(pdp, /Tithi \/ Swargiya Date/);
  assert.match(pdp, /accept="image\/(jpeg|png|webp)/);
  assert.match(pdp, /kind: "personalised"/);
});

test("SEO JSON-LD, search registry and sitemap include the new products routes", () => {
  const seo = read("src/lib/seo.ts");
  assert.match(seo, /"@id": absUrl\(`\/products\/\$\{item\.id\}`\)/);
  assert.match(seo, /url: absUrl\(`\/products\/\$\{item\.id\}`\)/);
  const registry = JSON.parse(read("src/lib/search-pages.json"));
  const routes = registry.pages.map((page) => page.path);
  for (const path of [
    "/products",
    "/products/dwarkadhish-temple-frame",
    "/products/jalaram-bapa-temple-frame",
    "/products/memorial-tribute-temple-frame",
  ]) {
    assert.ok(routes.includes(path), path);
  }
  const sitemap = read("public/sitemap.xml");
  for (const path of [
    "/products",
    "/products/dwarkadhish-temple-frame",
    "/products/jalaram-bapa-temple-frame",
    "/products/memorial-tribute-temple-frame",
  ]) {
    assert.ok(sitemap.includes("https://rajmotistudio.in" + path), path);
  }
  assert.match(read("src/routes/sitemap[.]xml.ts"), /"\/products"/);
});

test("devotional catalogue migration uses the locked-down admin role check", () => {
  const migration = read("supabase/migrations/20261215010000_devotional_temple_catalogue.sql");
  assert.doesNotMatch(migration, /is_studio_admin/);
  assert.match(migration, /public\.has_role\(auth\.uid\(\), 'admin'::public\.app_role\)/);
});
