import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

// Build explicitly with VITE_DATA_MODE=demo before running this browser regression.
const dist = resolve(process.env.SECURITY_DIST_DIR || "security-results/admin-demo-dist");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    let path = resolve(dist, "." + decodeURIComponent(pathname));
    if (path !== dist && !path.startsWith(dist + sep)) throw Error("Invalid path");
    if (!(await stat(path).catch(() => null))?.isFile()) path = resolve(dist, "index.html");
    response.writeHead(200, { "Content-Type": mime[extname(path)] || "application/octet-stream" });
    response.end(await readFile(path));
  } catch {
    response.writeHead(500);
    response.end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.EDGE_PATH ? { executablePath: process.env.EDGE_PATH } : {}),
    headless: true,
  });
  const context = await browser.newContext();
  const remote = [], errors = [];
  await context.route("**/*", async (route) => {
    if (route.request().url().startsWith(base)) return route.continue();
    remote.push(route.request().url());
    return route.abort();
  });
  await context.addInitScript(() => {
    localStorage.setItem("sb-clxtxzeqzckgplwsotgh-auth-token", JSON.stringify({
      access_token: "synthetic-demo-administrator-token",
      refresh_token: "synthetic-refresh",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: "bearer",
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        email: "rajmotistudio@gmail.com",
        email_confirmed_at: "2026-12-01T00:00:00Z",
        app_metadata: { role: "admin" },
        user_metadata: { role: "admin", is_admin: true },
      },
    }));
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  for (const path of ["/admin", "/admin/events", "/admin/settings"]) {
    await page.goto(base + path);
    await page.waitForURL(base + "/auth");
    await page.getByText("Studio sign-in is temporarily unavailable.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Sign in", exact: true }).count(), 0);
    assert.equal(await page.getByRole("navigation", { name: "Studio administration" }).count(), 0);
  }
  assert.deepEqual(remote.filter((url) => /\/auth\/v1\/|\/rest\/v1\/|\/api\/owner\//.test(url)), []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    passed: 3,
    checks: ["demo admin redirect", "demo event administration redirect", "demo settings redirect"],
    forgedStoredSession: "ignored",
    privilegedRemoteRequests: 0,
    pageErrors: 0,
  }));
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
