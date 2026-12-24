import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { privateGalleryServer } from "./helpers/private-gallery-server.mjs";
import { role } from "./helpers/private-delivery-fixture.mjs";

const fixture = await privateGalleryServer();
const { base, out, f } = fixture;
const browser = await chromium.launch({
  ...(process.env.EDGE_PATH ? { executablePath: process.env.EDGE_PATH } : {}),
  headless: true,
});
const report = [],
  errors = [];
let failCustomers = false;
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.url().startsWith(base + "/api/") && response.status() >= 400) {
      // Diagnostic-only metadata; response bodies may disappear during OAuth navigation.
      console.log(new URL(response.url()).pathname, response.status());
    }
  });
  await page.route("https://qa-auth.invalid/**", async (route) => {
    const url = new URL(route.request().url());
    const headers = {
      "Access-Control-Allow-Origin": base,
      "Access-Control-Allow-Headers": "*",
      "Content-Type": "application/json",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    let data = [];
    if (url.pathname === "/auth/v1/token")
      data = {
        access_token: "qa-admin",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "synthetic-refresh",
        user: {
          id: "00000000-0000-4000-8000-000000000001",
          email: "rajmotistudio@gmail.com", email_confirmed_at: "2026-12-01T00:00:00Z",
          aud: "authenticated",
          role: "authenticated",
        },
      };
    else if (url.pathname === "/auth/v1/user")
      data = { id: "00000000-0000-4000-8000-000000000001", email: "rajmotistudio@gmail.com", email_confirmed_at: "2026-12-01T00:00:00Z" };
    else if (url.pathname === "/rest/v1/rpc/has_role") data = true;
    else if (url.pathname.includes("/rpc/")) data = 0;
    else if (failCustomers && url.pathname === "/rest/v1/customers")
      return route.fulfill({
        status: 403,
        headers,
        body: JSON.stringify({ message: "Synthetic denied customer table" }),
      });
    return route.fulfill({ status: 200, headers, body: JSON.stringify(data) });
  });
  // External authorization is observed locally, without contacting either provider.
  await page.route(/https:\/\/(accounts\.google\.com|login\.microsoftonline\.com)\//, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<p>Synthetic provider authorization destination</p>",
    }),
  );
  await page.goto(base + "/auth");
  await page.getByLabel("Email", { exact: true }).fill("rajmotistudio@gmail.com");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-browser-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/admin");
  await page.getByRole("link", { name: "Connect studio services" }).click();
  await page.getByRole("heading", { name: "Connect your studio", exact: true }).waitFor();
  await page.getByText("Last updated", { exact: false }).waitFor();
  const database = page.getByRole("region", { name: "Studio database connection" });
  await database.getByText("Available", { exact: true }).first().waitFor();
  await page.getByText("Different project configured", { exact: true }).waitFor();
  assert.equal(
    await page.getByText("Saved photo accounts could not load.", { exact: false }).count(),
    0,
  );
  report.push("Header Connect opens service cards and surfaces the actual server project mismatch");

  await page.getByRole("button", { name: "Set up Google Drive", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("heading", { name: "Connect Google Drive", exact: true }).waitFor();
  await dialog.getByText("Provider OAuth application configuration", { exact: true }).waitFor();
  assert.equal(await dialog.locator("code").textContent(), base + "/api/event-drive-callback");
  await dialog.getByRole("button", { name: "Copy redirect URL" }).waitFor();
  assert.equal(await dialog.locator("input").count(), 0);
  await page.keyboard.press("Escape");
  report.push(
    "Incomplete provider setup opens a usable redirect/setup dialog without credential fields",
  );

  await page.getByText("Welcome back.", { exact: true }).waitFor({ state: "hidden" });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.screenshot({
      path: resolve(out, "admin-connections-" + width + ".png"),
      fullPage: true,
    });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
      console.log(
        await page.evaluate(() =>
          Array.from(document.querySelectorAll("body *"))
            .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
            .map((el) => ({
              tag: el.tagName,
              classes: el.className,
              text: el.textContent.slice(0, 70),
              right: el.getBoundingClientRect().right,
            }))
            .slice(-15),
        ),
      );
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      "Overflow at " + width,
    );
  }
  report.push("Connection page fits 320, 390, 768 and 1440 px");

  failCustomers = true;
  await page.getByRole("button", { name: "Test database", exact: true }).click();
  await database.getByText("Needs setup", { exact: true }).waitFor();
  await database.getByText("Needs attention", { exact: true }).waitFor({ state: "attached" });
  assert.equal(await database.getByText("Available", { exact: true }).count(), 4);
  failCustomers = false;
  await page.getByRole("button", { name: "Test database", exact: true }).click();
  await database.getByText("Available", { exact: true }).first().waitFor();
  report.push(
    "A denied customer-table check preserves other results and can recover through Test database",
  );

  Object.assign(f.env, {
    EVENT_DRIVE_CLIENT_ID: "synthetic-client-id",
    EVENT_DRIVE_CLIENT_SECRET: "synthetic-drive-secret",
    EVENT_ONEDRIVE_CLIENT_ID: "synthetic-ms-id",
    EVENT_ONEDRIVE_CLIENT_SECRET: "synthetic-ms-secret",
  });
  await page.getByRole("button", { name: "Check connections", exact: true }).click();
  await page.getByRole("button", { name: "Connect Google Drive", exact: true }).click();
  await page.waitForURL("https://accounts.google.com/**");
  let authorization = new URL(page.url());
  assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
  assert.equal(
    authorization.searchParams.get("redirect_uri"),
    base + "/api/event-drive-callback",
  );
  assert.ok(authorization.searchParams.get("state").length >= 32);
  await page.goto(base + "/admin/settings?tab=connections");
  await page.getByRole("button", { name: "Connect OneDrive", exact: true }).click();
  await page.waitForURL("https://login.microsoftonline.com/**");
  authorization = new URL(page.url());
  assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
  assert.equal(
    authorization.searchParams.get("redirect_uri"),
    base + "/api/storage/callback/onedrive",
  );
  await role(f.db, "postgres");
  assert.equal(
    (await f.db.query("select count(*)::int n from public.event_storage_oauth_states")).rows[0].n,
    2,
  );
  report.push(
    "Both Connect buttons invoke actual owner endpoints and create PKCE state before locally intercepted provider navigation",
  );
  assert.deepEqual(errors, []);
  await writeFile(
    resolve(out, "admin-connections-report.json"),
    JSON.stringify({ classification: "SYNTHETIC_EXTERNAL_SERVICES", report, errors }, null, 2),
  );
  console.log(JSON.stringify({ report, errors }, null, 2));
} finally {
  if (f.diagnostics.length) console.log("Fixture diagnostics", f.diagnostics);
  await browser.close();
  await fixture.close();
}
