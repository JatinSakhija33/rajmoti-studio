import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Canonical Host Enforcement — Strictly https://rajmotistudio.in without preview leaks", async () => {
  const sitemap = fs.readFileSync("public/sitemap.xml", "utf8");
  const robots = fs.readFileSync("public/robots.txt", "utf8");
  const indexHtml = fs.readFileSync("index.html", "utf8");

  // No third-party builder or preview domains allowed
  const forbiddenDomains = ["lovable.app", "lovableproject.com", "pages.dev", "vercel.app", "localhost", "127.0.0.1"];
  for (const domain of forbiddenDomains) {
    assert.equal(sitemap.includes(domain), false, `sitemap.xml leaked forbidden domain ${domain}`);
    assert.equal(robots.includes(domain), false, `robots.txt leaked forbidden domain ${domain}`);
    assert.equal(indexHtml.includes(domain), false, `index.html leaked forbidden domain ${domain}`);
  }

  // Canonical tag and sitemap host must strictly be official domain
  assert.equal(sitemap.includes("<loc>https://rajmotistudio.in/"), true, "sitemap.xml must use https://rajmotistudio.in/");
  assert.equal(robots.includes("Sitemap: https://rajmotistudio.in/sitemap.xml"), true, "robots.txt must declare official sitemap URL");
  assert.equal(indexHtml.includes('<link rel="canonical" href="https://rajmotistudio.in/" />'), true, "index.html must have official canonical URL");
});

test("Sitemap Completeness — Includes /book, local service hubs, and products", async () => {
  const sitemap = fs.readFileSync("public/sitemap.xml", "utf8");

  const expectedUrls = [
    "https://rajmotistudio.in/",
    "https://rajmotistudio.in/book",
    "https://rajmotistudio.in/products",
    "https://rajmotistudio.in/same-day",
    "https://rajmotistudio.in/services/photo-restoration",
    "https://rajmotistudio.in/locations/jetpur",
    "https://rajmotistudio.in/locations/jetpur/photography-studio",
    "https://rajmotistudio.in/locations/jetpur/photo-frames",
    "https://rajmotistudio.in/portfolios",
    "https://rajmotistudio.in/portfolios/baby",
    "https://rajmotistudio.in/portfolios/maternity",
    "https://rajmotistudio.in/portfolios/family",
    "https://rajmotistudio.in/portfolios/wedding",
    "https://rajmotistudio.in/portfolios/wedding/traditional-mandap",
    "https://rajmotistudio.in/portfolios/wedding/pre-wedding",
  ];

  for (const url of expectedUrls) {
    assert.equal(sitemap.includes(`<loc>${url}</loc>`), true, `sitemap.xml must contain ${url}`);
  }
});

test("Robots.txt Safety — Allows indexing and protects private desk/admin routes", async () => {
  const robots = fs.readFileSync("public/robots.txt", "utf8");

  assert.equal(robots.includes("Allow: /"), true);
  assert.equal(robots.includes("Disallow: /admin"), true);
  assert.equal(robots.includes("Disallow: /desk"), true);
  assert.equal(robots.includes("Disallow: /track"), true);
  assert.equal(robots.includes("Disallow: /auth"), true);
});

test("Wedding Portfolio Data Resilience — Populated taxonomy and valid bundled photographs", async () => {
  const taxonomy = JSON.parse(fs.readFileSync("src/lib/published-portfolio-taxonomy.json", "utf8"));
  const photos = JSON.parse(fs.readFileSync("src/lib/published-portfolio.json", "utf8"));

  const weddingCategory = taxonomy.find((c) => c.slug === "wedding");
  assert.ok(weddingCategory, "wedding category must exist in published taxonomy");
  assert.equal(weddingCategory.name, "Wedding & Ceremonies");
  assert.ok(weddingCategory.subcategories.length >= 2, "wedding category must have at least 2 subcategories");

  const subSlugs = weddingCategory.subcategories.map((s) => s.slug);
  assert.equal(subSlugs.includes("traditional-mandap"), true);
  assert.equal(subSlugs.includes("pre-wedding"), true);

  const weddingPhotos = photos.filter((p) => p.category === "wedding");
  assert.ok(weddingPhotos.length >= 4, "must have at least 4 curated wedding photos");

  for (const p of weddingPhotos) {
    assert.ok(p.id, "photo must have an id");
    assert.ok(p.title, "photo must have a title");
    assert.ok(p.alt, "photo must have accessible alt text");
    assert.ok(p.variants.thumbnail.url, "photo must have thumbnail url");
    assert.ok(p.variants.large.url, "photo must have large url");
    // Ensure the physical image exists on disk
    const diskPath = path.join("public", p.variants.large.url.replace(/^\//, ""));
    assert.equal(fs.existsSync(diskPath), true, `Image asset must exist on disk: ${diskPath}`);
  }
});

test("LocalBusiness & PhotographyBusiness Structured Data — Coordinates, Hours, Phone and Languages", async () => {
  const indexHtml = fs.readFileSync("index.html", "utf8");
  const jsonLdMatch = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(jsonLdMatch, "index.html must contain JSON-LD structured data script");

  const schema = JSON.parse(jsonLdMatch[1]);
  assert.deepEqual(schema["@type"], ["PhotographyBusiness", "LocalBusiness"]);
  assert.equal(schema.name, "Rajmoti Studio");
  assert.equal(schema.telephone, "+919429070317");
  assert.equal(schema.foundingDate, "1982");
  assert.deepEqual(schema.knowsLanguage, ["gu", "hi", "en"]);

  // Geo Coordinates must precisely match Jetpur studio location
  assert.ok(schema.geo, "schema must include GeoCoordinates");
  assert.equal(schema.geo["@type"], "GeoCoordinates");
  assert.equal(schema.geo.latitude, 21.7555545);
  assert.equal(schema.geo.longitude, 70.6214903);

  // Address
  assert.equal(schema.address.addressLocality, "Jetpur");
  assert.equal(schema.address.addressRegion, "Gujarat");
  assert.equal(schema.address.postalCode, "360370");
  assert.equal(schema.address.addressCountry, "IN");

  // Opening Hours Specification (Mo-Sa 09:00-20:30, Su 09:30-13:30)
  assert.ok(Array.isArray(schema.openingHoursSpecification), "must have openingHoursSpecification array");
  assert.equal(schema.openingHoursSpecification.length, 2);
  assert.equal(schema.openingHoursSpecification[0].opens, "09:00");
  assert.equal(schema.openingHoursSpecification[0].closes, "20:30");
  assert.equal(schema.openingHoursSpecification[1].opens, "09:30");
  assert.equal(schema.openingHoursSpecification[1].closes, "13:30");
});

test("Dedicated /book Route Integrity — Non-redirecting, discoverable reservation UI with Schema", async () => {
  const bookFile = fs.readFileSync("src/routes/book.tsx", "utf8");

  // Must NOT redirect beforeLoad
  assert.equal(bookFile.includes("throw redirect({ to: '/contact'"), false, "Must not redirect away to /contact in beforeLoad");
  assert.equal(bookFile.includes("throw redirect({ to: \"/contact\""), false, "Must not redirect away to /contact in beforeLoad");

  // Must declare canonical link
  assert.equal(bookFile.includes('links: [{ rel: "canonical", href: absUrl(path) }]'), true);

  // Must have ReserveAction schema
  assert.equal(bookFile.includes('"@type": "ReserveAction"'), true);

  // Must feature local service categories
  assert.equal(bookFile.includes("Baby & Newborn Milestones"), true);
  assert.equal(bookFile.includes("Maternity & Motherhood Portraits"), true);
  assert.equal(bookFile.includes("Generational Family Portraits"), true);
  assert.equal(bookFile.includes("Royal Wedding & Ceremonies"), true);
  assert.equal(bookFile.includes("15-Minute Urgent Passport & Visa"), true);
  assert.equal(bookFile.includes("Archival Photo Restoration"), true);

  // Must feature Jetpur studio timings and phone line
  assert.equal(bookFile.includes("Mon – Sat: 9:00 AM – 8:30 PM"), true);
  assert.equal(bookFile.includes("+91 94290 70317"), true);
});
