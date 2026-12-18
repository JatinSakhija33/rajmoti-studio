import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { privateGalleryServer } from "./helpers/private-gallery-server.mjs";
import { role } from "./helpers/private-delivery-fixture.mjs";
import { sealTokens } from "../functions/_lib/storage-connections.js";
import { hashSecret } from "../functions/_lib/event-catalogue.js";
import { syntheticJpeg } from "./helpers/synthetic-photo.mjs";
const fixture = await privateGalleryServer(),
  { f, base, out } = fixture;
const browser = await chromium.launch({
  ...(process.env.EDGE_PATH ? { executablePath: process.env.EDGE_PATH } : {}),
  headless: true,
});
const report = [],
  errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://qa-auth.invalid/**", async (route) => {
    const url = new URL(route.request().url()),
      headers = {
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
          email: "rajmotistudio@gmail.com",
          email_confirmed_at: "2026-12-01T00:00:00Z",
          aud: "authenticated",
          role: "authenticated",
        },
      };
    else if (url.pathname === "/auth/v1/user")
      data = {
        id: "00000000-0000-4000-8000-000000000001",
        email: "rajmotistudio@gmail.com",
        email_confirmed_at: "2026-12-01T00:00:00Z",
      };
    else if (url.pathname === "/rest/v1/rpc/has_role") data = true;
    else if (url.pathname.includes("/rpc/")) data = 0;
    return route.fulfill({ status: 200, headers, body: JSON.stringify(data) });
  });
  await page.goto(base + "/auth");
  await page.getByLabel("Email", { exact: true }).fill("rajmotistudio@gmail.com");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-browser-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/admin");
  await page.goto(base + "/admin/events");
  await page.getByRole("button", { name: "Infrastructure & processing" }).click();
  await page
    .getByText("Infrastructure configuration awaits schema and staging validation.", {
      exact: true,
    })
    .waitFor();
  assert.equal(await page.getByRole("button", { name: "Add photographer quota" }).count(), 0);
  report.push(
    "Admin diagnostics show deferred configuration without simulated health or enabled controls",
  );
  const workspace = page.getByRole("region", { name: "Private provider event workspace" });
  await workspace.getByLabel("Event name", { exact: true }).fill("Synthetic private family event");
  await workspace.getByRole("button", { name: "Create event & permanent QR" }).click();
  await workspace.getByLabel("Permanent event URL").waitFor();
  const publicUrl = await workspace.getByLabel("Permanent event URL").inputValue(),
    code = publicUrl.split("/").at(-1);
  assert.match(publicUrl, new RegExp("^" + base + "/e/[a-f0-9]{32}$"));
  const event = (
    await f.db.query("select * from public.event_projects where public_code=$1", [code])
  ).rows[0];
  await page.screenshot({ path: resolve(out, "admin-permanent-qr.png"), fullPage: false });
  const vectorPromise = page.waitForEvent("download");
  await workspace.getByRole("button", { name: "Download vector SVG" }).click();
  const vector = await vectorPromise;
  await vector.saveAs(resolve(out, "event-qr.svg"));
  const popupPromise = page.waitForEvent("popup");
  await workspace.getByRole("button", { name: "Print / Save vector PDF" }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  await popup.pdf({ path: resolve(out, "event-qr.pdf"), format: "A4" });
  await popup.close();
  report.push(
    "Existing admin page creates an empty event and permanent QR without storage, exports SVG and browser vector PDF",
  );
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    guestPage = await guestContext.newPage();
  guestPage.on("pageerror", (error) => errors.push(error.message));
  await guestPage.goto(publicUrl);
  await guestPage.getByText(/photographs are on their way/).waitFor();
  assert.equal(await guestPage.locator("img").count(), 0);
  report.push("Printed URL opens holding page with no media or storage");
  const { assets, connection } = await f.approvedAssets(event.id, 27, syntheticJpeg.length);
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
    for (const variant of ["original", "preview"])
      fixture.provider.files.set(variant + "-" + id, {
        id: variant + "-" + id,
        name: "synthetic.jpg",
        size: syntheticJpeg.length,
        mimeType: "image/jpeg",
        version: "1",
        content: syntheticJpeg,
      });
  await workspace.getByRole("button", { name: "Review", exact: true }).click();
  await workspace.getByRole("button", { name: "Refresh photographs", exact: true }).click();
  await workspace.getByRole("button", { name: "Preview", exact: true }).first().waitFor();
  await workspace.getByRole("button", { name: "Preview", exact: true }).first().click();
  await workspace.getByRole("img", { name: "synthetic.jpg", exact: true }).waitFor();
  await workspace.getByRole("button", { name: "Close preview", exact: true }).click();
  const ownerDownloadEvent = page.waitForEvent("download");
  await workspace.getByRole("button", { name: "Download", exact: true }).first().click();
  const ownerDownload = await ownerDownloadEvent;
  assert.equal(ownerDownload.suggestedFilename(), "synthetic.jpg");
  await ownerDownload.saveAs(resolve(out, "owner-private-download.jpg"));
  await workspace
    .locator("label")
    .filter({ hasText: "synthetic.jpg" })
    .first()
    .locator('input[type="checkbox"]')
    .check();
  await workspace.getByRole("button", { name: "Collections", exact: true }).click();
  const groups = workspace.getByRole("region", { name: "Approved event collections" });
  for (const name of ["Synthetic approved group A", "Synthetic approved group B"]) {
    await groups.getByLabel("Collection name", { exact: true }).fill(name);
    await groups.getByRole("button", { name: "Create collection", exact: true }).click();
    await groups.getByText("No photographs associated yet.", { exact: true }).waitFor();
    await groups.getByLabel("I approve these manual association changes.", { exact: true }).check();
    const add = groups.getByRole("button", { name: /Add selected event photographs/ });
    assert.match(await add.textContent(), /\(1\)/);
    await add.click();
    await groups.getByText("1 associations updated.", { exact: true }).waitFor();
  }
  await role(f.db, "postgres");
  assert.equal(
    (
      await f.db.query(
        "select count(*)::int as n from public.event_collection_assets where event_id=$1",
        [event.id],
      )
    ).rows[0].n,
    2,
  );
  assert.equal(
    (
      await f.db.query(
        "select count(*)::int as n from public.event_media_assets where event_id=$1",
        [event.id],
      )
    ).rows[0].n,
    27,
  );
  await groups
    .getByRole("button", { name: "Find collections for selected photograph", exact: true })
    .click();
  await groups.getByRole("list").getByText("Synthetic approved group A", { exact: true }).waitFor();
  await groups.getByRole("list").getByText("Synthetic approved group B", { exact: true }).waitFor();
  await groups.getByLabel("Remove association for synthetic.jpg", { exact: true }).check();
  await groups.getByLabel("I approve these manual association changes.", { exact: true }).check();
  await groups.getByRole("button", { name: "Remove selected associations", exact: true }).click();
  await groups.getByText("No photographs associated yet.", { exact: true }).waitFor();
  report.push(
    "Owner preview/download and approved many-to-many collection add/reverse/remove work through existing admin controls, preserving all27 originals",
  );
  await workspace.getByRole("button", { name: "Processing", exact: true }).click();
  const pairEvent = page.waitForEvent("download");
  await workspace.getByRole("button", { name: "Connect local worker", exact: true }).click();
  const paired = await pairEvent;
  const pairConfig = JSON.parse(
    await (await import("node:fs/promises")).readFile(await paired.path(), "utf8"),
  );
  assert.equal(pairConfig.mode, "quality-only");
  assert.equal(pairConfig.biometrics, false);
  assert.equal(pairConfig.eventId, event.id);
  await workspace.getByRole("button", { name: "Revoke worker access", exact: true }).click();
  await workspace.getByText("Worker access revoked.", { exact: true }).waitFor();
  report.push(
    "Local worker pairing downloads scoped quality-only config and revocation works through admin UI",
  );
  await f.publish(event.id, assets, true);
  const invite = "c".repeat(64);
  await f.ownerRpc("event_issue_invitation_v2", {
    p_event: event.id,
    p_assets: assets,
    p_invite_hash: await hashSecret(invite),
    p_expires: new Date(Date.now() + 3600000).toISOString(),
  });
  await guestPage.reload();
  await guestPage.getByLabel("Organizer invitation code").fill(invite);
  await guestPage.getByRole("button", { name: "Open my photographs" }).click();
  await guestPage.locator(".photo").first().waitFor();
  await guestPage
    .locator(".photo img")
    .first()
    .evaluate((image) => image.decode());
  assert.equal(await guestPage.locator(".photo").count(), 24);
  assert.equal(await guestPage.locator("img[loading=lazy]").count(), 24);
  assert.equal(
    fixture.requests.filter((r) => r.path.startsWith("/api/guest/") && r.path.endsWith("/download"))
      .length,
    0,
  );
  assert.equal(
    await guestPage.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
  );
  await guestPage.screenshot({ path: resolve(out, "mobile-preview-gallery.png"), fullPage: false });
  report.push(
    "390 px gallery uses paginated lazy previews and makes zero original download requests before user intent",
  );
  const downloadPromise = guestPage.waitForEvent("download");
  await guestPage.getByRole("link", { name: "Download", exact: true }).first().click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), "synthetic.jpg");
  await download.saveAs(resolve(out, "synthetic-download.jpg"));
  report.push("On-demand download returns attachment through the authorized backend");
  await guestPage.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: undefined });
  });
  await guestPage.getByRole("button", { name: "Share", exact: true }).first().click();
  await guestPage.getByText(/File sharing is unavailable/).waitFor();
  assert.equal(await guestPage.getByRole("link", { name: "Download", exact: true }).count(), 24);
  report.push("Unsupported Web Share keeps ordinary Download available");
  await guestPage.evaluate(() => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (value) => {
        window.__sharedFile = { name: value.files[0].name, size: value.files[0].size };
      },
    });
  });
  await guestPage.getByRole("button", { name: "Share", exact: true }).first().click();
  await guestPage.getByRole("button", { name: "Share file", exact: true }).click();
  assert.equal((await guestPage.evaluate(() => window.__sharedFile)).size, syntheticJpeg.length);
  report.push("Supported file sharing uses a fresh second tap and the authorized file");
  const selection = guestPage.locator('.photo input[type="checkbox"]');
  await selection.nth(0).check();
  await selection.nth(1).check();
  const zipResponse = guestPage.waitForResponse(
    (response) =>
      response.url().endsWith("/api/guest/downloads") &&
      response.request().headers()["content-type"]?.startsWith("multipart/form-data"),
  );
  const zipPromise = guestPage.waitForEvent("download").catch(() => null);
  await guestPage.getByRole("button", { name: "Download selected ZIP" }).click();
  const archiveResponse = await zipResponse;
  if (archiveResponse.status() !== 200)
    throw Error("ZIP response " + archiveResponse.status() + " " + (await archiveResponse.text()));
  const zip = await zipPromise;
  assert.ok(zip, "The selected archive must trigger a browser download");
  assert.match(zip.suggestedFilename(), /\.zip$/);
  await zip.saveAs(resolve(out, "synthetic-selection.zip"));
  report.push("Multi-select streams an authorized ZIP through a native form download");
  await guestPage.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await guestPage.waitForFunction(() => document.querySelectorAll(".photo").length === 27);
  assert.equal(await guestPage.locator("#more").isHidden(), true);
  report.push("Scrolling loads the second page automatically");

  const manualPage = await guestContext.newPage();
  await manualPage.addInitScript(() => {
    Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: true } });
  });
  await manualPage.goto(publicUrl);
  await manualPage.waitForFunction(() => document.querySelectorAll(".photo").length === 24);
  await manualPage.getByRole("button", { name: "Load more photographs" }).click();
  await manualPage.waitForFunction(() => document.querySelectorAll(".photo").length === 27);
  await manualPage.close();
  report.push("Second cursor page adds the final three authorized assets without duplicates");
  for (const width of [320, 768]) {
    await guestPage.setViewportSize({ width, height: 900 });
    assert.equal(
      await guestPage.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
  }
  report.push("Guest layout fits 320, 390 and 768 px");
  await f.ownerRpc("event_set_publication_v2", {
    p_event: event.id,
    p_version: (
      await f.db.query("select version from public.event_projects where id=$1", [event.id])
    ).rows[0].version,
    p_state: "paused",
  });
  await guestPage.reload();
  await guestPage.getByText(/paused this gallery/).waitFor();
  assert.equal(await guestPage.locator("img").count(), 0);
  report.push("Same QR shows paused state and denies media");
  await workspace.getByRole("button", { name: "Overview", exact: true }).click();
  await workspace.getByRole("button", { name: "Refresh event", exact: true }).click();
  await workspace.getByRole("button", { name: "Close & archive event", exact: true }).click();
  await workspace.getByText("Event archived. Guest access is paused.", { exact: true }).waitFor();
  await workspace.getByRole("button", { name: "Restore event", exact: true }).click();
  await workspace
    .getByText("Event restored. Review publication before sharing again.", { exact: true })
    .waitFor();
  await workspace.getByRole("button", { name: "Delivery & QR", exact: true }).click();
  assert.equal(await workspace.getByLabel("Permanent event URL").inputValue(), publicUrl);
  await role(f.db, "postgres");
  const restored = (
    await f.db.query("select publication_state from public.event_projects where id=$1", [event.id])
  ).rows[0];
  assert.equal(restored.publication_state, "paused");
  report.push("Archive/restore preserves QR and requires explicit republishing");

  await page.reload();
  await workspace.locator("dl div").filter({
    has: page.getByText("Google Drive", { exact: true }),
  }).getByText("Connected", { exact: true }).waitFor();
  await workspace.getByLabel("Event name", { exact: true }).fill("Automatic private Drive folder");
  await workspace.getByRole("button", { name: "Create event & permanent QR" }).click();
  await workspace
    .getByRole("status")
    .filter({ hasText: "Private Drive folder setup started." })
    .waitFor();
  const autoUrl = await workspace.getByLabel("Permanent event URL").inputValue();
  assert.notEqual(autoUrl, publicUrl);
  await workspace.getByRole("button", { name: "Overview", exact: true }).click();
  await workspace.getByRole("button", { name: "Refresh event", exact: true }).click();
  await workspace.getByText("Storage setup · ready", { exact: true }).waitFor();
  await role(f.db, "postgres");
  const autoRoot = (
    await f.db.query(
      `select r.event_id, r.provider_folder_id from public.event_storage_roots r
       join public.event_projects e on e.id=r.event_id
       where e.public_code=$1 and r.connection_id=$2`,
      [autoUrl.split("/").at(-1), connection],
    )
  ).rows[0];
  const folder = fixture.provider.files.get(autoRoot.provider_folder_id);
  assert.equal(folder.mimeType, "application/vnd.google-apps.folder");
  assert.deepEqual(folder.parents, ["private-root"]);
  assert.deepEqual(folder.permissions, [{ type: "user" }]);
  assert.equal(folder.appProperties.rajmotiEvent, autoRoot.event_id);
  report.push(
    "Creating an event with one connected Drive provisions its private folder and guest QR",
  );

  const linkedFolder = {
    id: "restricted-test-folder",
    mimeType: "application/vnd.google-apps.folder",
    trashed: false,
    capabilities: { canListChildren: true },
    permissions: [{ type: "anyone", role: "reader" }],
  };
  fixture.provider.files.set(linkedFolder.id, linkedFolder);
  await workspace.getByLabel("Event name", { exact: true }).fill("Existing Drive source event");
  await workspace.getByLabel("Google Drive folder", { exact: true }).selectOption("link");
  await workspace.getByLabel("Drive folder URL or ID", { exact: true }).fill(
    "https://drive.google.com/drive/folders/" + linkedFolder.id,
  );
  await workspace.getByRole("button", { name: "Create event & permanent QR" }).click();
  await workspace.getByRole("alert").filter({ hasText: "This Drive folder is publicly shared." }).waitFor();
  linkedFolder.permissions = [{ type: "user", role: "owner" }];
  await workspace.getByRole("button", { name: "Set private storage" }).click();
  await workspace.getByRole("button", { name: "Refresh event", exact: true }).click();
  await workspace.getByText("Drive source · linked restricted folder", { exact: true }).waitFor();
  await workspace.getByRole("button", { name: "Sync Photos from Drive", exact: true }).click();
  await workspace.getByText("0 queued, 0 already known, 0 changed, 0 unsupported.", { exact: true }).waitFor();
  await workspace.getByRole("button", { name: "Delivery & QR", exact: true }).click();
  const linkedUrl = await workspace.getByLabel("Permanent event URL").inputValue();
  assert.match(linkedUrl, new RegExp("^" + base + "/e/[a-f0-9]{32}$"));
  assert.notEqual(linkedUrl, autoUrl);
  report.push("Linking blocks a public folder, retries the same event, and enables owner-only manual sync");

  assert.deepEqual(errors, []);
  await writeFile(
    resolve(out, "report.json"),
    JSON.stringify({ classification: "MOCKED_EXTERNAL_SERVICES", report, errors }, null, 2),
  );
  console.log(JSON.stringify({ report, errors }, null, 2));
} catch (error) {
  console.error("BROWSER_FIXTURE_DIAGNOSTICS", JSON.stringify(f.diagnostics));
  console.error("BROWSER_PAGE_ERRORS", JSON.stringify(errors));
  throw error;
} finally {
  await browser.close();
  await fixture.close();
}
