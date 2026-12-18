import { createServer } from "node:http";
import { Readable } from "node:stream";
import { readFile, stat, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, extname, sep } from "node:path";
import { privateDeliveryFixture } from "./private-delivery-fixture.mjs";
import { privateDriveHttp } from "./private-drive-http.mjs";
import * as coreConnections from "../../functions/api/owner/connections.js";
import * as genesis from "../../functions/api/owner/genesis.js";
import * as ownerEvents from "../../functions/api/owner/events.js";
import * as connections from "../../functions/api/owner/storage-connections.js";
import * as assets from "../../functions/api/owner/events/[eventId]/assets.js";
import * as uploads from "../../functions/api/owner/events/[eventId]/uploads/[uploadId].js";
import * as activity from "../../functions/api/owner/events/[eventId]/activity.js";
import * as projects from "../../functions/api/owner/event-projects-v2.js";
import * as syncDrive from "../../functions/api/admin/events/[id]/sync-drive.js";
import * as storage from "../../functions/api/owner/events/[eventId]/storage.js";
import * as collections from "../../functions/api/owner/events/[eventId]/collections.js";
import * as collectionAssets from "../../functions/api/owner/events/[eventId]/collections/[collectionId]/assets.js";
import * as collectionPublication from "../../functions/api/owner/events/[eventId]/collections/[collectionId]/publication.js";
import * as collectionInvitations from "../../functions/api/owner/events/[eventId]/collections/[collectionId]/invitations.js";
import * as reverseCollections from "../../functions/api/owner/events/[eventId]/assets/[assetId]/collections.js";
import * as worker from "../../functions/api/owner/events/[eventId]/worker.js";
import * as studioWorker from "../../functions/api/studio/worker.js";
import * as analysis from "../../functions/api/owner/events/[eventId]/analysis.js";
import * as ownerPreview from "../../functions/api/owner/events/[eventId]/assets/[assetId]/preview.js";
import * as ownerDownload from "../../functions/api/owner/events/[eventId]/assets/[assetId]/download.js";
import { onRequest as middleware } from "../../functions/_middleware.js";
import * as publicEvent from "../../functions/e/[publicCode].js";
import * as matches from "../../functions/api/guest/matches.js";
import * as session from "../../functions/api/guest/session.js";
import * as preview from "../../functions/api/guest/assets/[assetId]/preview.js";
import * as downloads from "../../functions/api/guest/downloads.js";
import * as download from "../../functions/api/guest/assets/[assetId]/download.js";
const root = fileURLToPath(new URL("../../", import.meta.url));
export async function privateGalleryServer() {
  const f = await privateDeliveryFixture(),
    previous = globalThis.fetch,
    provider = privateDriveHttp(previous);
  globalThis.fetch = provider.fetcher;
  const dist = resolve(root, process.env.SECURITY_DIST_DIR || "security-results/browser-dist");
  const routes = [
    [/^\/api\/owner\/connections$/, coreConnections, []],
    [/^\/api\/owner\/genesis$/, genesis, []],
    [/^\/api\/studio\/worker$/, studioWorker, []],
    [/^\/api\/guest\/downloads$/, downloads, []],
    [/^\/api\/owner\/events$/, ownerEvents, []],
    [/^\/api\/owner\/event-projects-v2$/, projects, []],
    [/^\/api\/owner\/events\/([^/]+)\/storage$/, storage, ["eventId"]],
    [/^\/api\/admin\/events\/([^/]+)\/sync-drive$/, syncDrive, ["id"]],
    [/^\/api\/owner\/events\/([^/]+)\/worker$/, worker, ["eventId"]],
    [/^\/api\/owner\/events\/([^/]+)\/analysis$/, analysis, ["eventId"]],
    [/^\/api\/owner\/events\/([^/]+)\/collections$/, collections, ["eventId"]],
    [
      /^\/api\/owner\/events\/([^/]+)\/collections\/([^/]+)\/assets$/,
      collectionAssets,
      ["eventId", "collectionId"],
    ],
    [
      /^\/api\/owner\/events\/([^/]+)\/collections\/([^/]+)\/publication$/,
      collectionPublication,
      ["eventId", "collectionId"],
    ],
    [
      /^\/api\/owner\/events\/([^/]+)\/collections\/([^/]+)\/invitations$/,
      collectionInvitations,
      ["eventId", "collectionId"],
    ],
    [
      /^\/api\/owner\/events\/([^/]+)\/assets\/([^/]+)\/collections$/,
      reverseCollections,
      ["eventId", "assetId"],
    ],
    [
      /^\/api\/owner\/events\/([^/]+)\/assets\/([^/]+)\/preview$/,
      ownerPreview,
      ["eventId", "assetId"],
    ],
    [
      /^\/api\/owner\/events\/([^/]+)\/assets\/([^/]+)\/download$/,
      ownerDownload,
      ["eventId", "assetId"],
    ],
    [/^\/api\/owner\/storage-connections$/, connections, []],
    [/^\/api\/owner\/events\/([^/]+)\/assets$/, assets, ["eventId"]],
    [/^\/api\/owner\/events\/([^/]+)\/activity$/, activity, ["eventId"]],
    [/^\/api\/owner\/events\/([^/]+)\/uploads\/([^/]+)$/, uploads, ["eventId", "uploadId"]],
    [/^\/e\/([a-f0-9]+)$/, publicEvent, ["publicCode"]],
    [/^\/api\/guest\/matches$/, matches, []],
    [/^\/api\/guest\/session$/, session, []],
    [/^\/api\/guest\/assets\/([^/]+)\/preview$/, preview, ["assetId"]],
    [/^\/api\/guest\/assets\/([^/]+)\/download$/, download, ["assetId"]],
  ];
  const contentTypes = {
    ".js": "text/javascript",
    ".css": "text/css",
    ".html": "text/html",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".json": "application/json",
  };
  const requests = [];
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1:" + server.address().port);
      requests.push({ path: url.pathname, method: req.method });
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        ...(!["GET", "HEAD"].includes(req.method)
          ? { body: Readable.toWeb(req), duplex: "half" }
          : {}),
      });
      const route = routes.find(([pattern]) => pattern.test(url.pathname));
      let response;
      if (route) {
        const matched = route[0].exec(url.pathname),
          params = Object.fromEntries(route[2].map((name, index) => [name, matched[index + 1]]));
        const handler = route[1]["onRequest" + req.method[0] + req.method.slice(1).toLowerCase()];
        response = handler
          ? await handler({ request, params, env: f.env })
          : new Response("", { status: 405 });
      } else if (url.pathname.startsWith("/api/"))
        response = Response.json(
          { error: "This isolated fixture has no pilot R2 binding." },
          { status: 503 },
        );
      else {
        let path = resolve(dist, "." + decodeURIComponent(url.pathname));
        if (!path.startsWith(dist + sep) && path !== dist) throw Error("Invalid static path");
        const info = await stat(path).catch(() => null);
        if (!info?.isFile()) path = resolve(dist, "index.html");
        response = new Response(await readFile(path), {
          headers: { "Content-Type": contentTypes[extname(path)] || "application/octet-stream" },
        });
      }
      const original = response;
      response = await middleware({ request, next: async () => original });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body)
        Readable.fromWeb(response.body)
          .on("error", () => res.destroy())
          .pipe(res);
      else res.end();
    } catch (error) {
      if (!res.headersSent) res.writeHead(500);
      res.end(String(error));
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const out = resolve(root, "security-results/private-gallery");
  await mkdir(out, { recursive: true });
  return {
    f,
    provider,
    requests,
    base: "http://127.0.0.1:" + server.address().port,
    out,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      globalThis.fetch = previous;
      await f.close();
    },
  };
}
