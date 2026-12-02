import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../src/components/guest-finder/guest-selfie-finder.tsx", import.meta.url), "utf8");
test("production guest path is guarded from demo selfie matching", () => {
  assert.match(source, /if \(!import\.meta\.env\.DEV\)/);
  assert.match(source, /Event photo finder is being prepared/);
});
test("never create fake JPEG files or claim photo downloads", () => {
  assert.doesNotMatch(source, /SIMULATED_HIGH_RES_JPEG_BYTES_FOR_/);
  assert.doesNotMatch(source, /createZipArchive\(files\)/);
  assert.match(source, /Photo downloads are not connected yet/);
});
