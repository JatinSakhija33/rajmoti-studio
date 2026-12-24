import test from "node:test";
import assert from "node:assert/strict";
import { distribute } from "../src/lib/masonry.ts";

test("appending a page never moves photos already placed", () => {
  const photos = Array.from({ length: 60 }, (_, i) => ({ width: 100, height: 50 + ((i * 37) % 150) }));
  const first = distribute(photos.slice(0, 24), 3);
  const all = distribute(photos, 3);
  first.forEach((column, i) => assert.deepEqual(all[i].slice(0, column.length), column));
  assert.equal(all.flat().length, 60);
});
