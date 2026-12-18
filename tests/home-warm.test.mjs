import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(process.cwd() + "/" + path, "utf8");

const homeFiles = [
  "src/routes/index.tsx",
  "src/components/home-path-gateway.tsx",
  "src/components/home-portfolio-masonry.tsx",
  "src/components/home-best-sellers.tsx",
  "src/components/home-trending.tsx",
  "src/components/home-price-guide.tsx",
  "src/components/home-google-reviews.tsx",
  "src/components/home-faq.tsx",
  "src/components/photography-chapters.tsx",
  "src/components/site-footer.tsx",
  "src/lib/home-answers.ts",
  "src/lib/homepage-gallery.ts",
];

test("home copy follows the brand rules: one Jetpur studio, no age-selling, no low-level services", () => {
  for (const file of homeFiles) {
    // The route keeps one guard regex that names the banned words on purpose.
    const text = read(file).replace("/1982|junagadh|generation/i", "");
    assert.doesNotMatch(text, /junagadh/i, `${file} mentions Junagadh`);
    assert.doesNotMatch(text, /since 1982|three generations|four generations|40\+ years/i, file);
    assert.doesNotMatch(text, /\bquiet(ly)?\b|unhurried|stillness/i, file);
  }
  const home = read("src/routes/index.tsx");
  assert.doesNotMatch(home, /passport|restoration/i);
  assert.doesNotMatch(home, /lang="gu"|ગુજરાતી/);
  assert.doesNotMatch(read("src/routes/__root.tsx"), /Since 1982/);
});

test("the live portfolio carousel is back in the hero", () => {
  const home = read("src/routes/index.tsx");
  assert.match(home, /<HomePhotoCarousel content=\{content\.hero\}>/);
  assert.match(read("src/features/editorial/home-warm.css"), /prefers-reduced-motion: reduce/);
});

test("every FAQ answer is a 40–60 word direct answer and ships as FAQPage JSON-LD", async () => {
  const source = read("src/lib/home-answers.ts");
  const answers = [...source.matchAll(/^\s+a:\s*(?:\n\s*)?["`]([^"`]+)["`]/gm)].map((m) => m[1]);
  assert.ok(answers.length >= 5, "expected at least five answers");
  for (const answer of answers) {
    const words = answer
      .replace(/\$\{[^}]+\}/g, "number")
      .split(/\s+/)
      .filter(Boolean).length;
    assert.ok(words >= 40 && words <= 60, `${words} words: ${answer.slice(0, 50)}`);
  }
  assert.match(read("src/routes/index.tsx"), /JSON\.stringify\(faqJsonLd\(\)\)/);
  assert.match(source, /"@type": "FAQPage"/);
});

test("price guide is a real HTML table driven by the approved session-packages.json rates", () => {
  const guide = read("src/components/home-price-guide.tsx");
  assert.match(guide, /<table className="warm-table">/);
  assert.match(guide, /<caption>/);
  const answers = read("src/lib/home-answers.ts");
  assert.match(answers, /from "@\/lib\/session-packages\.json"/);
  assert.doesNotMatch(
    answers,
    /₹\d/,
    "prices must come from session-packages.json, not be typed in",
  );
  const catalogue = JSON.parse(read("src/lib/session-packages.json"));
  const prices = Object.fromEntries(catalogue.map((item) => [item.id, item.price]));
  assert.deepEqual(
    [
      prices["baby-one-theme"],
      prices["baby-three-themes"],
      prices["baby-outdoor"],
      prices["newborn-first-year"],
    ],
    [800, 2500, 6500, 10500],
  );
  assert.deepEqual([prices["maternity-studio"], prices["maternity-outdoor"]], [3500, 6500]);
  assert.match(answers, /NEWBORN_YEAR/, "the newborn first-year plan is quoted on the homepage");
});

test("review cards only render text from the testimonials table", () => {
  const reviews = read("src/components/home-google-reviews.tsx");
  assert.match(reviews, /testimonialsQuery, enabled: SHOW_REVIEW_CARDS/);
  // Unverified testimonials stay hidden until the owner confirms they are real Google reviews.
  assert.match(reviews, /const SHOW_REVIEW_CARDS = false;/);
  assert.doesNotMatch(reviews, /<blockquote[^>]*>\s*<p>[A-Za-z“"]/);
});
