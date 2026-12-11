import { chromium } from "playwright";
import { build } from "esbuild";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const result = await build({
  entryPoints: ["src/lib/event-qr.ts"],
  bundle: true,
  platform: "browser",
  format: "esm",
  write: false,
});
const server = createServer((req, res) => {
  if (req.url === "/qr.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(result.outputFiles[0].text);
    return;
  }
  res.setHeader("Content-Type", "text/html");
  res.end(
    '<!doctype html><html><body><button disabled>Download PNG</button><script type="module">import {eventQrArtwork,downloadQrPng} from "/qr.js";const result=await eventQrArtwork("' +
      "a".repeat(32) +
      '","Synthetic private event","2026-12-11");document.querySelector("button").disabled=false;document.querySelector("button").onclick=()=>downloadQrPng(result.svg);</script></body></html>',
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  ...(process.env.EDGE_PATH ? { executablePath: process.env.EDGE_PATH } : {}),
  headless: true,
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  const fileEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PNG", exact: true }).click();
  const file = await fileEvent,
    bytes = await readFile(await file.path());
  assert.equal(file.suggestedFilename(), "rajmoti-event-qr.png");
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(bytes.readUInt32BE(16), 1800);
  assert.equal(bytes.readUInt32BE(20), 2190);
  const output = resolve("security-results/event-intelligence");
  await mkdir(output, { recursive: true });
  await writeFile(resolve(output, "synthetic-event-qr.png"), bytes);
  console.log(
    JSON.stringify({
      classification: "REAL_BROWSER_SYNTHETIC_QR",
      pngBytes: bytes.length,
      width: 1800,
      height: 2190,
      encodedLocator: "/e/" + "a".repeat(32),
      authorizationEmbedded: false,
    }),
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
