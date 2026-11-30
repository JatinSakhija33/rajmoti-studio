import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const editorial = readFileSync(new URL("../src/features/editorial/editorial.css", import.meta.url), "utf8");
const gallery = readFileSync(new URL("../src/features/editorial/home-gallery.css", import.meta.url), "utf8");
const palette = [
  { label: "Story kicker", foreground: "#5c482e", background: "#ede6da", source: editorial, selector: ".story-feature .ed-kicker" },
  { label: "Story caption", foreground: "#625849", background: "#ede6da", source: editorial, selector: ".story-feature figcaption" },
  { label: "Gallery kicker", foreground: "#5c482e", background: "#efe9df", source: gallery, selector: ".home-gallery-section .ed-kicker" },
  { label: "Gallery counter", foreground: "#55483b", background: "#efe9df", source: gallery, selector: ".home-gallery-total" },
  { label: "Gallery footer", foreground: "#55483b", background: "#efe9df", source: gallery, selector: ".home-gallery-bottom > span" },
  { label: "Gallery italic heading", foreground: "#5c482e", background: "#efe9df", source: gallery, selector: ".home-gallery-heading h2 em" },
];
function luminance(hex) {
  const components = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const [r, g, b] = components.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
for (const rule of palette) {
  test(`${rule.label} meets WCAG AA normal text contrast`, () => {
    assert.ok(rule.source.includes(rule.selector), `Missing CSS for ${rule.selector}`);
    assert.ok(rule.source.includes(`color: ${rule.foreground};`), `Missing intended color ${rule.foreground}`);
    assert.ok(contrastRatio(rule.foreground, rule.background) >= 4.5,
      `${rule.label}: ${contrastRatio(rule.foreground, rule.background).toFixed(2)}:1`);
  });
}
