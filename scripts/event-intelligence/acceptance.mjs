// Staging only. Run after manual upload, approval and publication. See ACCEPTANCE_LADDER.md.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const minutes = new Map([
  [50, 10],
  [500, 60],
  [2000, 240],
  [5000, 600],
]);
const check = (ok, reason) => {
  if (!ok) throw Error(reason);
};
const time = (value) => Date.parse(value);
const elapsed = (from, to) => Math.round((time(to) - time(from)) / 1000);
export function validate(proof, manifest, offSince) {
  const limit = minutes.get(manifest.length);
  check(
    limit && new Set(manifest).size === manifest.length,
    "Invalid rung or duplicate source files",
  );
  check(
    proof && proof.complete === manifest.length,
    "Missing verified originals, previews, publication grants or cloud analyses",
  );
  check(
    JSON.stringify(Object.values(proof.photos).sort()) === JSON.stringify(manifest),
    "Original hashes differ from the generated test folder",
  );
  if (offSince !== undefined) {
    check(
      manifest.length === 50 && time(offSince) <= time(proof.created),
      "PC-off test requires a fresh 50-photo event created after the recorded shutdown",
    );
  }
  const seconds = {
    upload: elapsed(proof.created, proof.uploaded),
    analysisAfterUpload: elapsed(proof.uploaded, proof.analysed),
    publicationAfterUpload: elapsed(proof.uploaded, proof.published),
  };
  check(
    seconds.upload >= 0 &&
      time(proof.analysed) >= time(proof.created) &&
      seconds.analysisAfterUpload <= limit * 60 &&
      seconds.publicationAfterUpload >= 0 &&
      seconds.publicationAfterUpload <= (limit + 30) * 60,
    "Timing missing or over threshold: " + JSON.stringify(seconds),
  );
  return seconds;
}

export async function guests(base, proof, owner, count) {
  const post = async (path, body, admin = false) => {
    const response = await fetch(base + path, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      headers: {
        "Content-Type": "application/json",
        Origin: base,
        ...(admin ? { Authorization: "Bearer " + owner } : {}),
      },
      body: JSON.stringify(body),
    });
    check(response.ok, "Session preparation failed (HTTP " + response.status + ")");
    return response;
  };
  const cookies = new Set();
  for (let i = 0; i < count; i++) {
    const issued = await post(
      "/api/owner/events/" + proof.id + "/collections/" + proof.collection + "/invitations",
      { expiresAt: new Date(Date.now() + 900000).toISOString() },
      true,
    );
    const { invitation } = await issued.json();
    const session = await post("/api/guest/session", { event: proof.code, invitation });
    const cookie = session.headers.get("set-cookie")?.split(";")[0];
    check(/^__Host-rajmoti_guest=[a-f0-9]{64}$/.test(cookie), "Guest cookie missing");
    cookies.add(cookie);
    await session.arrayBuffer();
  }
  check(cookies.size === count, "Duplicate guest session");
  async function get(path, cookie) {
    const response = await fetch(base + path, {
      headers: { Cookie: cookie },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    check(
      response.status === 200 && /no-store/.test(response.headers.get("cache-control")),
      "Private request failed (HTTP " + response.status + ")",
    );
    return response;
  }
  const matches = "/api/guest/matches?event=" + proof.code;
  const results = await Promise.allSettled(
    [...cookies].map(async (cookie, index) => {
      const start = performance.now();
      const page = await (await get(matches, cookie)).json();
      const item = page.items[index % 24];
      check(
        page.event.publicCode === proof.code &&
          page.items.length === 24 &&
          page.items.every((row) => Object.hasOwn(proof.photos, row.assetId)),
        "Wrong guest page",
      );
      const endpoint = "/api/guest/assets/" + item.assetId;
      check(
        item.previewUrl === endpoint + "/preview" && item.downloadUrl === endpoint + "/download",
        "Unexpected media URL",
      );
      const preview = await get(item.previewUrl, cookie);
      const bytes = await preview.arrayBuffer();
      check(
        /^image\/(jpeg|webp)/.test(preview.headers.get("content-type")) &&
          bytes.byteLength > 0 &&
          bytes.byteLength <= 307200,
        "Invalid preview",
      );
      return { ms: Math.ceil(performance.now() - start), page, item, cookie };
    }),
  );
  const rejected = results.filter((r) => r.status === "rejected");
  check(!rejected.length, rejected.length + " guest failures. " + rejected[0]?.reason?.message);
  const times = results.map((r) => r.value.ms).sort((a, b) => a - b);
  const p95 = times[Math.ceil(count * 0.95) - 1];
  check(
    p95 <= 8000 && times.at(-1) <= 15000,
    "First-preview latency over budget: " + p95 + " ms p95, " + times.at(-1) + " ms max",
  );
  const { cookie, item } = results[0].value;
  let { page } = results[0].value;
  const seen = new Set();
  do {
    check(page.event.publicCode === proof.code && page.items.length > 0, "Invalid gallery page");
    for (const row of page.items) {
      check(
        Object.hasOwn(proof.photos, row.assetId) && !seen.has(row.assetId),
        "Duplicate or unexpected grant",
      );
      seen.add(row.assetId);
    }
    page = page.cursor
      ? await (await get(matches + "&cursor=" + encodeURIComponent(page.cursor), cookie)).json()
      : null;
  } while (page);
  check(seen.size === Object.keys(proof.photos).length, "Published photographs missing");
  const download = await get(item.downloadUrl, cookie);
  check(
    /^attachment/.test(download.headers.get("content-disposition")) &&
      createHash("sha256")
        .update(new Uint8Array(await download.arrayBuffer()))
        .digest("hex") === proof.photos[item.assetId],
    "Original download differs from uploaded bytes",
  );
  return {
    sessions: count,
    firstPreviewP95Ms: p95,
    firstPreviewMaxMs: times.at(-1),
    listed: seen.size,
  };
}

async function run() {
  const { values } = parseArgs({
    options: {
      event: { type: "string" },
      manifest: { type: "string" },
      staging: { type: "string" },
      "pc-off-since": { type: "string" },
      "fifty-guests": { type: "boolean" },
    },
  });
  const base = values.staging;
  check(
    base === "https://staging.rajmotistudio.in",
    "Use a dedicated staging Pages preview origin",
  );
  const token = process.env.LADDER_OWNER_TOKEN;
  check(
    token && process.env.PGHOST && process.env.PGDATABASE,
    "Set staging PGHOST, PGDATABASE and LADDER_OWNER_TOKEN",
  );
  const manifest = JSON.parse(await readFile(values.manifest, "utf8"));
  const sql = await readFile(new URL("./acceptance.sql", import.meta.url), "utf8");
  const output = execFileSync(
    "psql",
    ["-XqAt", "-v", "ON_ERROR_STOP=1", "-v", "event=" + values.event],
    {
      input: "begin read only;\n" + sql.replaceAll("$1", ":'event'::uuid") + "\nrollback;",
      encoding: "utf8",
      timeout: 60000,
      maxBuffer: 2000000,
    },
  );
  check(output.trim(), "Expected a published GENESIS TEST event with downloads enabled");
  const proof = JSON.parse(output);
  const seconds = validate(proof, manifest, values["pc-off-since"]);
  const count = values["fifty-guests"] ? 50 : 1;
  check(
    count === 1 || manifest.length === 50,
    "Use the 50-photo rung for the concurrent guest test",
  );
  const delivery = await guests(base, proof, token, count);
  console.log(
    JSON.stringify({
      passed: true,
      photos: manifest.length,
      seconds,
      delivery,
      pcOffAttestedSince: values["pc-off-since"],
    }),
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch((error) => {
    console.error("FAIL", error.message);
    process.exitCode = 1;
  });
