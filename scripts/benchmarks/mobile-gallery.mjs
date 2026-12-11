// Real browser and application routes. Private provider responses are synthetic.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { privateGalleryServer } from "../../tests/helpers/private-gallery-server.mjs";
import { role } from "../../tests/helpers/private-delivery-fixture.mjs";
import { sealTokens } from "../../functions/_lib/storage-connections.js";
const temporary = await mkdtemp(join(tmpdir(), "rajmoti-mobile-"));
const previewPath = join(temporary, "synthetic.jpg");
execFileSync("python3", [
  "-c",
  "from PIL import Image; import numpy as np,sys; rng=np.random.default_rng(20261211); Image.fromarray(rng.integers(0,256,(640,480,3),dtype=np.uint8)).save(sys.argv[1],quality=70)",
  previewPath,
]);
const bytes = new Uint8Array(await readFile(previewPath));
const fixture = await privateGalleryServer(),
  { f, base } = fixture;
const browser = await chromium.launch({
  headless: true,
  ...(process.env.EDGE_PATH ? { executablePath: process.env.EDGE_PATH } : {}),
});
const report = {
  classification: "REAL_CHROMIUM_SHAPED_MOBILE_SYNTHETIC_PRIVATE_PROVIDER",
  preview: {
    bytes: bytes.length,
    width: 480,
    height: 640,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  },
  samples: [],
  liveProviderCalls: 0,
  limitation:
    "Loopback server and synthetic provider exclude real Drive/OneDrive latency, quota, throttling and Cloudflare CPU limits. Three samples describe this fixture only.",
};
try {
  const sourceModule = await readFile(new URL("../../public/guest/gallery.js", import.meta.url));
  const servedResponse = await fetch(base + "/guest/gallery.js");
  const servedModule = new Uint8Array(await servedResponse.arrayBuffer());
  const digest = value => createHash("sha256").update(value).digest("hex");
  assert.equal(digest(servedModule), digest(sourceModule), "Rebuild browser fixtures before measuring changed guest code");
  report.guestModuleSha256 = digest(sourceModule);
  const event = await f.event("Synthetic shaped mobile event");
  const before = fixture.provider.calls.length;
  const holding = await fetch(base + "/e/" + event.public_code);
  assert.equal(holding.status, 200);
  await holding.text();
  assert.equal(fixture.provider.calls.length, before);
  const { assets, connection } = await f.approvedAssets(event.id, 27, bytes.length);
  await role(f.db, "postgres");
  const tokens = await sealTokens(f.env, "drive:" + connection, {
    access_token: "synthetic-provider-token",
    refresh_token: "synthetic-refresh",
  });
  await f.db.query(
    "update public.storage_connections set encrypted_tokens=$1,token_expires_at=now()+interval '1 hour' where id=$2",
    [JSON.stringify(tokens), connection],
  );
  for (const id of assets)
    for (const variant of ["preview", "original"])
      fixture.provider.files.set(variant + "-" + id, {
        id: variant + "-" + id,
        name: "synthetic.jpg",
        size: bytes.length,
        mimeType: "image/jpeg",
        version: "1",
        content: bytes,
      });
  await f.publish(event.id, assets);
  const guest = await f.guest(event, assets);
  for (const kilobits of [512, 2000])
    for (let sample = 1; sample <= 3; sample++) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await context.addCookies([
        {
          name: "__Host-rajmoti_guest",
          value: guest.token,
          domain: "127.0.0.1",
          path: "/",
          secure: true,
          httpOnly: true,
          sameSite: "Lax",
        },
      ]);
      const page = await context.newPage(),
        session = await context.newCDPSession(page);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await session.send("Network.enable");
      await session.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 150,
        downloadThroughput: (kilobits * 1000) / 8,
        uploadThroughput: (kilobits * 1000) / 8,
      });
      await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      const requestStart = fixture.requests.length,
        providerStart = fixture.provider.calls.length,
        started = performance.now();
      await page.goto(base + "/e/" + event.public_code, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("#photos img")].some(
            (image) => image.complete && image.naturalWidth > 0,
          ),
        { timeout: 60000 },
      );
      const firstPreviewMs = performance.now() - started;
      const state = await page.evaluate(() => ({
        rendered: document.querySelectorAll("#photos article").length,
        loaded: [...document.querySelectorAll("#photos img")].filter(
          (image) => image.complete && image.naturalWidth > 0,
        ).length,
        requested: [...document.querySelectorAll("#photos img")].filter(
          (image) => !!image.getAttribute("src"),
        ).length,
        width: document.documentElement.scrollWidth,
        viewport: innerWidth,
      }));
      const requests = fixture.requests.slice(requestStart);
      assert.equal(requests.filter((request) => request.path.endsWith("/download")).length, 0);
      assert.equal(state.width <= state.viewport, true);
      assert.equal(errors.length, 0);
      report.samples.push({
        kilobitsPerSecond: kilobits,
        latencyMs: 150,
        cpuSlowdown: 4,
        sample,
        firstPreviewMs: Math.round(firstPreviewMs),
        ...state,
        applicationRequests: requests.length,
        syntheticProviderRequests: fixture.provider.calls.length - providerStart,
        originalDownloadRequests: 0,
        pageErrors: errors,
      });
      await context.close();
    }
  for (const speed of [512, 2000]) {
    const times = report.samples
      .filter((sample) => sample.kilobitsPerSecond === speed)
      .map((sample) => sample.firstPreviewMs)
      .sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        kilobitsPerSecond: speed,
        medianFirstPreviewMs: times[1],
        samplesMs: times,
      }),
    );
  }
  await mkdir("security-results", { recursive: true });
  await writeFile("security-results/mobile-gallery.json", JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  await fixture.close();
  await rm(temporary, { recursive: true, force: true });
}
