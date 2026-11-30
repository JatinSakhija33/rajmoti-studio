import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const file = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");

test("XML sitemap always points to the production domain, never Lovable", () => {
  const sitemap = file("src/routes/sitemap[.]xml.ts");
  assert.match(sitemap, /const BASE_URL = "https:\/\/rajmotistudio\.in"/);
  assert.doesNotMatch(sitemap, /rajmotistudio\.lovable\.app/);
  assert.match(sitemap, /published-portfolio-taxonomy\.json/);
  assert.match(sitemap, /path: "\/book"/);
});
test("the official booking route renders a real enquiry experience", () => {
  const book = file("src/routes/book.tsx");
  assert.match(book, /createFileRoute\("\/book"\)/);
  assert.match(book, /canonicalFor\("\/book"\)/);
  assert.match(book, /ContactExperience/);
  assert.doesNotMatch(book, /throw redirect/);
});
test("booking form does not falsely claim a confirmed appointment", () => {
  const contact = file("src/routes/contact.tsx");
  assert.match(contact, /confirmed\s+separately/);
  assert.match(contact, /Open WhatsApp/);
});
test("main homepage CTA opens the official booking route", () => {
  const home = file("src/routes/index.tsx");
  assert.match(home, /heroLink\("cta_primary_href", "\/book"\)/);
});
