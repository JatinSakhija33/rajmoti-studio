import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/routes/index.tsx", import.meta.url), "utf8");
const feed = readFileSync(new URL("../src/components/instagram-feed.tsx", import.meta.url), "utf8");

test("official LightWidget is mounted after the approved home gallery", () => {
  assert.match(home, /ec17a148a96054eeb4481229ac3c734c/);
  assert.match(home, /<InstagramFeed cms=\{instagramCms\} \/>/);
  assert.ok(home.indexOf("<HomeGalleryMarquee />") < home.indexOf("<InstagramFeed cms={instagramCms} />"));
});
test("admin content overrides the default feed and can hide it", () => {
  assert.match(home, /\.\.\.instagram/);
  assert.match(home, /instagram\.widget_id\?\.trim\(\)/);
  assert.match(feed, /if \(cms\.enabled === false\) return null/);
});
test("iframe uses the supplied LightWidget host with lazy loading and resize script", () => {
  assert.match(feed, /https:\/\/cdn\.lightwidget\.com\/widgets\/\$\{hash\}\.html/);
  assert.match(feed, /https:\/\/cdn\.lightwidget\.com\/widgets\/lightwidget\.js/);
  assert.match(feed, /loading="lazy"/);
  assert.match(feed, /title=\{\x60Instagram photographs from/);
});
