import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import seed from "../src/features/catalogue/seed.json";
import extras from "../src/features/catalogue/gift-extras.json";
import searchPages from "../src/lib/search-pages.json";
import {
  DEVOTIONAL_DEITIES,
  DEVOTIONAL_PRICING_MATRIX,
  DEVOTIONAL_PRODUCTS,
  DEVOTIONAL_VARIANT_SPECS,
} from "../shared/devotional-catalogue.js";
import { buildProductJsonLd } from "../shared/pdp-jsonld.js";
import {
  calculateVariantPricePaise,
  cleanOrder,
  STANDARD_DELIVERY_CHARGE_PAISE,
} from "../functions/_lib/security.js";
import { searchPage } from "../functions/_middleware.js";

const SITE = "https://rajmotistudio.in";
const ALL_PRODUCTS = [...seed.products, ...extras.products];

test("devotional pricing matrix carries the exact 8 studio prices", () => {
  const matrix = Object.fromEntries(
    DEVOTIONAL_PRICING_MATRIX.map((row) => [row.id, { price: row.price_inr, sku: row.sku, size: row.size_code, finish: row.finish_code }]),
  );
  assert.deepEqual(Object.keys(matrix), [
    "8x12-simple",
    "10x14-simple",
    "12x18-simple",
    "12x18-acrylic",
    "16x24-simple",
    "16x24-acrylic",
    "18x24-acrylic",
    "18x24-temple",
  ]);
  assert.equal(matrix["8x12-simple"].price, 399);
  assert.equal(matrix["10x14-simple"].price, 499);
  assert.equal(matrix["12x18-simple"].price, 650);
  assert.equal(matrix["12x18-acrylic"].price, 850);
  assert.equal(matrix["16x24-simple"].price, 1499);
  assert.equal(matrix["16x24-acrylic"].price, 1850);
  assert.equal(matrix["18x24-acrylic"].price, 1950);
  assert.equal(matrix["18x24-temple"].price, 5799);
  assert.equal(matrix["18x24-temple"].sku, "RM-MANDIR-1824");
});

test("gift-extras DEVOTIONAL-FRAMES variants match the pricing matrix and have spec sheets", () => {
  const product = extras.products.find((item) => item.id === "DEVOTIONAL-FRAMES");
  assert.ok(product, "DEVOTIONAL-FRAMES must exist");
  assert.equal(product.variants.length, DEVOTIONAL_PRICING_MATRIX.length);
  for (const row of DEVOTIONAL_PRICING_MATRIX) {
    const variant = product.variants.find((item) => item.id === row.id);
    assert.ok(variant, `missing variant ${row.id}`);
    assert.equal(variant.price, row.price_inr);
    assert.ok(DEVOTIONAL_VARIANT_SPECS[row.id], `missing spec for ${row.id}`);
    for (const key of ["material", "front", "glass", "lighting", "hardware", "weight", "box", "shipping", "description"]) {
      assert.ok(DEVOTIONAL_VARIANT_SPECS[row.id][key], `${row.id}.${key} must be present`);
    }
    const paise = calculateVariantPricePaise("DEVOTIONAL-FRAMES", variant.size, variant.finish);
    assert.equal(paise, row.price_inr * 100, `${row.id} paise mismatch`);
  }
});

test("all 17 required deities plus the inclusive extras are present", () => {
  const required = [
    ["dwarkadhish", "Dwarkadhish"],
    ["jalaram-bapa", "Jalaram"],
    ["khodiyar-maa", "Khodiyar"],
    ["swaminarayan", "Swaminarayan"],
    ["mogal-maa", "Mogal"],
    ["meldi-maa", "Meldi"],
    ["bajrangdas-bapa", "Bajrangdas Bapa"],
    ["ramdevpir", "Ramdevpir"],
    ["chamunda-maa", "Chamunda"],
    ["somnath-mahadev", "Somnath"],
    ["shrinathji", "Shrinathji"],
    ["radha-krishna", "Radha Krishna"],
    ["ganeshji", "Ganesh"],
    ["hanumanji", "Hanumanji"],
    ["tirupati-balaji", "Tirupati Balaji"],
    ["sai-baba", "Sai Baba"],
    ["maa-ambe", "Ambe"],
  ];
  for (const [id, name] of required) {
    const deity = DEVOTIONAL_DEITIES.find((item) => item.id === id);
    assert.ok(deity, `missing deity ${id}`);
    assert.match(deity.name, new RegExp(name, "i"));
  }
  assert.ok(DEVOTIONAL_DEITIES.length >= 17);
  assert.ok(DEVOTIONAL_PRODUCTS.some((item) => item.id === "devotional-god-frame"));
  assert.ok(DEVOTIONAL_PRODUCTS.some((item) => item.id === "dwarkadhish-temple-frame"));
  assert.ok(DEVOTIONAL_PRODUCTS.some((item) => item.id === "memorial-tribute-temple-frame"));
});

test("PDP Product JSON-LD exposes AggregateOffer with all 8 variants (₹399–₹5,799)", () => {
  const product = extras.products.find((item) => item.id === "DEVOTIONAL-FRAMES");
  const offers = DEVOTIONAL_PRICING_MATRIX.map((row) => ({
    name: `${row.size_label} — ${row.finish_label}`,
    price: row.price_inr,
    sku: row.sku,
    url: `/products/memorial-tribute-temple-frame?variant=${row.id}&size=${row.size_code}&finish=${row.finish_code}`,
  }));
  const jsonLd = buildProductJsonLd({
    siteUrl: SITE,
    slug: "memorial-tribute-temple-frame",
    title: "Memorial frame",
    description: "Memorial frame description",
    images: ["/products/temple-frames/memorial-tribute-18x24-temple-frame.jpg"],
    sku: "RM-MANDIR-MEMORIAL-1824",
    category: "memorial-tribute",
    offers,
  });
  assert.equal(jsonLd["@context"], "https://schema.org");
  assert.equal(jsonLd["@type"], "Product");
  assert.equal(jsonLd.offers["@type"], "AggregateOffer");
  assert.equal(jsonLd.offers.priceCurrency, "INR");
  assert.equal(jsonLd.offers.lowPrice, "399");
  assert.equal(jsonLd.offers.highPrice, "5799");
  assert.equal(jsonLd.offers.offerCount, String(DEVOTIONAL_PRICING_MATRIX.length));
  assert.equal(jsonLd.offers.offers.length, 8);
  for (const offer of jsonLd.offers.offers) {
    assert.equal(offer["@type"], "Offer");
    assert.equal(offer.priceCurrency, "INR");
    assert.match(offer.url, /^https:\/\/rajmotistudio\.in\/products\/memorial-tribute-temple-frame\?variant=/);
    assert.ok(offer.sku);
    assert.ok(Number(offer.price) >= 399 && Number(offer.price) <= 5799);
  }
  assert.deepEqual(
    jsonLd.offers.offers.map((offer) => offer.price),
    ["399", "499", "650", "850", "1499", "1850", "1950", "5799"],
  );
  // A gift without published prices still returns a valid Product without an offer block.
  const quoteOnly = buildProductJsonLd({
    siteUrl: SITE,
    slug: "MUG-001",
    title: "Ceramic photo mug",
    description: "Quote only",
    sku: "MUG-001",
    offers: [{ name: "325 ml", price: null, sku: "MUG-001-01" }],
  });
  assert.equal(quoteOnly.offers, undefined);
  assert.equal(quoteOnly.url, `${SITE}/products/MUG-001`);
});

test("cleanOrder accepts the unified PDP memorial 18×24 temple line (₹5,799 + ₹100 delivery)", () => {
  const product = extras.products.find((item) => item.id === "DEVOTIONAL-FRAMES");
  const line = {
    productId: "DEVOTIONAL-FRAMES",
    variantId: "18x24-temple",
    quantity: 1,
    personalisation: product.personalisation[0],
    packaging: product.packaging[0],
    orderType: product.orderTypes[0],
    quoteOnly: false,
    design: {
      id: crypto.randomUUID(),
      kind: "frame",
      settings: {
        subject: "Uploaded Memorial Photo (dad.jpg)",
        deityId: null,
        script: "gujarati",
        size: "18 x 24 Inch",
        finish: "Carved Temple Frame",
        sku: "RM-MANDIR-1824",
        customText: "Name: સ્વર્ગસ્થ શ્રી ... | Date & Tithi: આસો વદ ૯",
      },
      photoSlots: [{ source: "upload", index: 0 }],
      photoCount: 1,
    },
  };
  const studio = cleanOrder({
    name: "Local QA Customer",
    phone: "9876543210",
    type: "Photo gifting",
    clientRequestId: crypto.randomUUID(),
    fulfillment: "studio_collection",
    paymentChoice: "pay_at_studio",
    quote: [line],
  });
  assert.equal(studio.quote[0].unitPricePaise, 579900);
  assert.equal(studio.totalAmountPaise, 579900);
  assert.equal(studio.quote[0].design.kind, "frame");
  assert.equal(studio.quote[0].design.settings.sku, "RM-MANDIR-1824");

  const delivered = cleanOrder({
    name: "Local QA Customer",
    phone: "9876543210",
    type: "Photo gifting",
    clientRequestId: crypto.randomUUID(),
    fulfillment: "home_delivery",
    paymentChoice: "pay_online",
    address: { line1: "12 Station Road", city: "Jetpur", state: "Gujarat", pincode: "360370" },
    quote: [line],
  });
  assert.equal(delivered.totalAmountPaise, 579900 + STANDARD_DELIVERY_CHARGE_PAISE);

  // Every priced quantity-1 devotional variant must total correctly end-to-end.
  for (const variant of product.variants) {
    const order = cleanOrder({
      name: "Local QA Customer",
      phone: "9876543210",
      type: "Photo gifting",
      clientRequestId: crypto.randomUUID(),
      fulfillment: "studio_collection",
      quote: [{ ...line, variantId: variant.id }],
    });
    assert.equal(order.totalAmountPaise, variant.price * 100, `${variant.id} total`);
  }

  // A quote-only line is still rejected.
  assert.throws(
    () => cleanOrder({ ...line, quoteOnly: true }),
    /name|phone|service/i,
  );
  assert.throws(
    () =>
      cleanOrder({
        name: "Local QA Customer",
        phone: "9876543210",
        type: "Photo gifting",
        clientRequestId: crypto.randomUUID(),
        fulfillment: "studio_collection",
        quote: [{ ...line, variantId: "8x12-simple", quoteOnly: true }],
      }),
    /quotation/i,
  );
  // Invalid option strings are rejected (the PDP free-text bug must stay fixed).
  assert.throws(
    () =>
      cleanOrder({
        name: "Local QA Customer",
        phone: "9876543210",
        type: "Photo gifting",
        clientRequestId: crypto.randomUUID(),
        fulfillment: "studio_collection",
        quote: [{ ...line, personalisation: "Custom deity: Shrinathji" }],
      }),
    /Invalid product options/,
  );
});

test("personalized gift catalogue covers every requested family item", () => {
  const byId = new Map(ALL_PRODUCTS.map((product) => [product.id, product]));
  const expectType = (id, pattern) => {
    const product = byId.get(id);
    assert.ok(product, `missing product ${id}`);
    assert.match(`${product.name} ${product.type} ${(product.finishes || []).join(" ")}`, pattern, `${id} should match ${pattern}`);
  };
  expectType("MUG-001", /ceramic/i);
  expectType("MUG-002", /magic/i);
  expectType("MUG-008", /inner-colour/i);
  expectType("KEY-001", /acrylic keychain/i);
  expectType("KEY-003", /wooden keychain/i);
  expectType("SHP-006", /single-sided/i);
  expectType("KEY-012", /spotify/i);
  expectType("KEY-012", /qr code/i);
  expectType("KEY-013", /name keychain/i);
  expectType("TEX-003", /sequin/i);
  expectType("TEX-004", /fur/i);
  expectType("TEX-008", /couple photo cushion/i);
  expectType("WOD-001", /engraved wooden plaque/i);
  expectType("LED-002", /photo lamp/i);
  expectType("FRM-006", /collage/i);
  expectType("SHP-012", /wall clock/i);
  expectType("WOD-004", /clock/i);
  expectType("MUG-006", /bottle/i);
  expectType("COR-008", /badge/i);
  expectType("STA-008", /desk calendar/i);
  expectType("COR-009", /bottle/i);
  expectType("COR-001", /logo mug/i);
  expectType("COR-005", /hamper/i);

  // New gift extras must be payable-ready (valid option lists matching cleanOrder).
  for (const id of ["MUG-008", "TEX-008", "KEY-012", "KEY-013", "STA-008", "COR-008", "COR-009"]) {
    const product = byId.get(id);
    assert.ok(product.personalisation.length > 0 && product.packaging.length > 0 && product.orderTypes.length > 0);
    for (const variant of product.variants) {
      assert.equal(variant.price, null, "unpublished prices must stay null until the studio sets them");
    }
  }

  // All 18 seed gift categories are represented in gift-extras + seed so the hub families never drop a product.
  const giftCategories = new Set(ALL_PRODUCTS.filter((p) => p.id !== "DEVOTIONAL-FRAMES" && p.category !== "gods-collection").map((p) => p.category));
  const hubFamilies = new Set([
    "drinkware", "keychains", "magnets", "textiles", "led", "wooden", "crystal",
    "frames", "acrylic", "canvas", "prints", "albums", "stationery", "tech",
    "wearables", "games", "surprise", "corporate",
  ]);
  assert.deepEqual([...giftCategories].sort(), [...hubFamilies].sort());
});

test("SEO shells and sitemaps include /products and the new PDP routes", async () => {
  const productsPage = searchPages.pages.find((page) => page.path === "/products");
  assert.ok(productsPage, "/products page must be in search-pages.json");
  assert.equal(searchPage(new Request(`${SITE}/products?tab=personalized-gifts`))?.path, "/products");

  assert.equal(searchPages.devotionalProducts.length, DEVOTIONAL_PRODUCTS.length);
  for (const item of searchPages.devotionalProducts) {
    const product = DEVOTIONAL_PRODUCTS.find((entry) => entry.id === item.slug);
    assert.ok(product, `unknown devotional product ${item.slug}`);
    assert.equal(item.path, `/products/${item.slug}`);
    assert.equal(item.priceLow, 399);
    assert.equal(item.priceHigh, 5799);
    assert.equal(item.offerCount, DEVOTIONAL_PRICING_MATRIX.length);
    assert.equal(searchPage(new Request(`${SITE}${item.path}`))?.path, item.path);
  }

  const catalogueIds = new Set(ALL_PRODUCTS.map((product) => product.id));
  for (const item of searchPages.featuredGiftProducts) {
    assert.ok(catalogueIds.has(item.sku), `${item.sku} must exist in the catalogue`);
    assert.equal(item.path, `/products/${item.sku}`);
    assert.equal(searchPage(new Request(`${SITE}${item.path}`))?.path, item.path);
  }

  const titles = [searchPages.home, ...searchPages.pages, ...searchPages.services, ...searchPages.products,
    ...searchPages.devotionalProducts, ...searchPages.featuredGiftProducts].map((page) => page.title);
  assert.equal(new Set(titles).size, titles.length, "page titles must stay unique");

  const sitemap = await readFile(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  for (const path of ["/products", ...searchPages.devotionalProducts.map((p) => p.path), ...searchPages.featuredGiftProducts.map((p) => p.path)]) {
    assert.match(sitemap, new RegExp(`<loc>https://rajmotistudio\\.in${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</loc>`));
  }

  const routes = JSON.parse(await readFile(new URL("../public/_routes.json", import.meta.url), "utf8"));
  assert.ok(!routes.exclude.includes("/products/*"), "/products/* must run through the SEO middleware");
  assert.ok(routes.exclude.includes("/products/temple-frames/*"));
  assert.ok(routes.exclude.includes("/products/collections/*"));
  for (const file of ["frame-sample-anniversary.jpg", "frame-sample-baby.jpg", "frame-sample-engagement.jpg", "frame-sample-family.jpg", "frame-sample-wedding.jpg", "magazine-cover.jpg", "mug-sample-couple.jpg", "translight-sample.jpg"]) {
    assert.ok(routes.exclude.includes(`/products/${file}`), `${file} must stay a static asset`);
  }
});
