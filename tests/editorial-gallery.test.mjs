import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(process.cwd() + "/" + path, "utf8");
const photos = JSON.parse(read("src/lib/published-portfolio.json"));
const categories = JSON.parse(read("src/lib/published-portfolio-taxonomy.json"));
const config = read("src/lib/homepage-gallery.ts");
const home = read("src/routes/index.tsx");
const marquee = read("src/components/home-gallery-marquee.tsx");
const available = new Set(photos.flatMap((photo) =>
  Object.values(photo.variants).map((variant) => variant.url)));

test("the exact chosen maternity and family covers exist on Cloudflare", () => {
  assert.equal(categories.find((x) => x.slug === "maternity").cover,
    "/portfolio/maternity/9ea4868277a6b703a682-medium-7b857711de2b.webp");
  assert.equal(categories.find((x) => x.slug === "family").cover,
    "/portfolio/family/8078c206caa42114f4da-large-03fae45dbaa3.webp");
  for (const category of categories) assert.ok(available.has(category.cover), category.slug);
});

test("the five selected hero photos use distinct, matching published variants", () => {
  const slides = [...config.matchAll(/id:\s*"([a-f0-9]{20})"[\s\S]*?src:\s*"([^"]+\.webp)"[\s\S]*?medium:\s*"([^"]+\.webp)"/g)];
  const expected = [
    "07867779b77190df8104", "9fe70fc2384d5b306ce4", "342288076602f2296ab3",
    "dac390d7fe8c318b8b42", "f539e908d6b8d45de2e1",
  ];
  assert.deepEqual(slides.map((slide) => slide[1]), expected);
  assert.equal(new Set(slides.map((slide) => slide[2])).size, expected.length);
  for (const [, id, large, medium] of slides) {
    const photo = photos.find((item) => item.id === id);
    assert.ok(photo, id);
    assert.equal(large, photo.variants.large.url);
    assert.equal(medium, photo.variants.medium.url);
    assert.ok(available.has(large));
    assert.ok(available.has(medium));
  }
});

test("all 385 Cloudflare photos feed the loop with only 14 tiles mounted", () => {
  assert.equal(photos.length, 385);
  assert.match(marquee, /loadPublishedPhotos\(\)/);
  assert.match(marquee, /interleaveGalleryPhotos\(published\)/);
  assert.match(marquee, /length: 14/);
  assert.match(marquee, /onAnimationIteration/);
  assert.ok(home.indexOf("<HomeGalleryMarquee />") > home.indexOf("<PhotographyChapters"));
  assert.ok(home.indexOf("<HomeGalleryMarquee />") < home.indexOf("<StudioMap />"));
  assert.match(read("src/features/editorial/home-gallery.css"), /prefers-reduced-motion: reduce/);
});

test("hero, chapters, portfolios and gallery show the entire foreground photo", () => {
  const editorial = read("src/features/editorial/editorial.css");
  const gallery = read("src/features/editorial/home-gallery.css");
  assert.match(editorial, /\.chapter-image img\s*\{[^}]*object-fit:\s*contain/);
  assert.match(gallery, /\.home-carousel-slide img\s*\{[^}]*object-fit:\s*contain/);
  assert.match(gallery, /\.home-gallery-tile img\s*\{[^}]*object-fit:\s*contain/);
  assert.match(read("src/routes/portfolios.index.tsx"), /size-full object-contain/);
});
