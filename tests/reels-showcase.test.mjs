import test from "node:test";
import assert from "node:assert/strict";
import { pickActive } from "../src/components/reels/reel-active.ts";
import { mergeContent, pruneContent } from "../src/components/home-merge.ts";

test("only the most visible reel plays, and a tap wins while it stays visible", () => {
  const ratios = new Map([["a", 0.7], ["b", 1], ["c", 0.3]]);
  assert.equal(pickActive(ratios, null), "b");
  assert.equal(pickActive(ratios, "a"), "a");
  assert.equal(pickActive(ratios, "c"), "b");
  assert.equal(pickActive(new Map([["a", 0.2]]), null), null);
});

test("saved page text overrides defaults; blanks and untouched values fall back", () => {
  const defaults = { title: "Default", list: [{ q: "Q", a: "A" }] };
  assert.deepEqual(mergeContent(defaults, undefined), defaults);
  assert.deepEqual(mergeContent(defaults, { title: "  ", list: [] }), defaults);
  assert.deepEqual(mergeContent(defaults, { title: 5, list: [{ q: "New" }] }), {
    title: "Default",
    list: [{ q: "New", a: "" }],
  });
  assert.equal(pruneContent(defaults, structuredClone(defaults)), undefined);
  assert.deepEqual(pruneContent(defaults, { ...defaults, title: "Mine" }), { title: "Mine" });
});
