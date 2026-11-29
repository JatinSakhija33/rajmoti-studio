import content from "../src/lib/search-pages.json";
import { catalogueStore, readCatalogue } from "./_lib/catalogue-prices.js";

const site = "https://rajmotistudio.in";
const pages = [content.home, ...content.pages, ...content.services, ...content.products];
const byPath = new Map(pages.map((page) => [page.path, page]));
const indexPolicy = "index,follow,max-image-preview:large";
const noIndexPolicy = "noindex, nofollow";
const escapeHtml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

export function searchPage(request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "") || "/";
  return url.origin === site ? byPath.get(path) : undefined;
}

function relatedPages(page, records) {
  if (page.path === "/gifts") {
    const products = content.products.filter((item) => records[item.sku]?.published !== null)
      .map((item) => authoredProduct(item, records));
    return [...products, byPath.get("/contact")];
  }
  if (page.path.startsWith("/gifts/")) return [byPath.get("/gifts"), byPath.get("/contact")];
  if (page.path.startsWith("/studio-services/")) return [content.home, byPath.get("/contact")];
  return [byPath.get("/portfolios"), ...content.pages.filter((item) => item.path.startsWith("/portfolios/")),
    ...content.services, byPath.get("/gifts"), byPath.get("/contact")].filter((item) => item.path !== page.path);
}

function fallback(page, records) {
  const links = relatedPages(page, records).map((item) =>
    `<li><a href="${escapeHtml(item.path)}">${escapeHtml(item.heading)}</a></li>`).join("");
  const answer = page.question
    ? `<h2>${escapeHtml(page.question)}</h2><p>${escapeHtml(page.answer)}</p>` : "";
  return `<main class="container-page py-8"><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.description)}</p>${answer}<nav aria-label="Explore Rajmoti Studio"><ul>${links}</ul></nav></main>`;
}

function structuredData(page) {
  const entityId = site + "/#studio";
  if (page.path === "/" || page.path === "/contact") {
    return {
      "@context": "https://schema.org", "@type": "LocalBusiness", "@id": entityId,
      name: "Rajmoti Studio", url: site + "/", telephone: "+919429070317",
      email: "rajmotistudio@gmail.com", image: site + content.home.image,
      address: { "@type": "PostalAddress", addressLocality: "Jetpur", addressRegion: "Gujarat", addressCountry: "IN" },
      sameAs: ["https://www.instagram.com/rajmoti_studio/"],
    };
  }
  if (page.question || page.path.startsWith("/portfolios/")) {
    return {
      "@context": "https://schema.org", "@type": "Service", name: page.heading, description: page.description,
      url: site + page.path, areaServed: { "@type": "City", name: "Jetpur" },
      provider: { "@id": entityId, name: "Rajmoti Studio" },
    };
  }
  return null;
}

function authoredProduct(page, records) {
  const product = records[page.sku]?.published;
  if (!product) return page;
  return { ...page, heading: product.name, description: product.description,
    title: product.name + " in Jetpur | Rajmoti Studio", image: product.image };
}

export async function onRequest(context) {
  const { request } = context;
  const response = await context.next();
  const pathname = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/client-photo") {
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-store");
    headers.set("Referrer-Policy", "no-referrer");
    headers.set("X-Robots-Tag", "noindex, nofollow");
    return new Response(response.body, { status: response.status, headers });
  }
  const product = content.products.find((page) => pathname === page.path);
  let records = {};
  if (["GET", "HEAD"].includes(request.method) &&
    (product || pathname === "/gifts" || pathname === "/sitemap.xml") && catalogueStore(context.env ?? {})) {
    try {
      ({ records } = await readCatalogue(catalogueStore(context.env)));
    } catch {
      return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }

  if (pathname === "/sitemap.xml" && request.method === "GET" && response.ok) {
    const archived = new Set(content.products.filter((page) => records[page.sku]?.published === null)
      .map((page) => site + page.path));
    if (!archived.size) return response;
    const xml = (await response.text()).replace(/<url><loc>([^<]+)<\/loc><\/url>/g,
      (entry, url) => archived.has(url) ? "" : entry);
    const headers = new Headers(response.headers);
    headers.delete("Content-Length");
    headers.delete("ETag");
    return new Response(xml, { headers });
  }
  if (product && records[product.sku]?.published === null) {
    return new Response(request.method === "HEAD" ? null :
      '<!doctype html><html lang="en"><meta charset="utf-8"><title>Product unavailable</title><main><h1>Product unavailable</h1><p><a href="/gifts">Browse the current catalogue</a></p></main></html>',
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": noIndexPolicy, "Cache-Control": "no-store" } });
  }
  if (!["GET", "HEAD"].includes(request.method) || !response.headers.get("Content-Type")?.includes("text/html")) {
    return response;
  }

  const page = response.status === 200 ? searchPage(request) : undefined;
  const selected = page?.sku ? authoredProduct(page, records) : page;
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", page ? indexPolicy : noIndexPolicy);
  if (!page) return new Response(response.body, { status: response.status, headers });

  headers.delete("Content-Length");
  headers.delete("ETag");
  if (request.method === "HEAD") return new Response(null, { status: response.status, headers });
  const url = site + page.path;
  const json = JSON.stringify(structuredData(selected)).replaceAll("<", "\\u003c");
  const image = new URL(selected.image || content.home.image, site).href;
  const canonical = `<link rel="canonical" href="${escapeHtml(url)}" data-search-shell>
<meta name="description" content="${escapeHtml(selected.description)}" data-search-shell>
<meta property="og:title" content="${escapeHtml(selected.title)}" data-search-shell>
<meta property="og:description" content="${escapeHtml(selected.description)}" data-search-shell>
<meta property="og:url" content="${escapeHtml(url)}" data-search-shell>
<meta property="og:image" content="${escapeHtml(image)}" data-search-shell>
${json === "null" ? "" : `<script data-search-shell type="application/ld+json">${json}</script>`}`;
  return new HTMLRewriter()
    .on('meta[name="robots"]', { element(element) { element.setAttribute("content", indexPolicy); } })
    .on("title", { element(element) { element.setInnerContent(selected.title); } })
    .on("head", { element(element) { element.append(canonical, { html: true }); } })
    .on("#root", { element(element) { element.setInnerContent(fallback(selected, records), { html: true }); } })
    .transform(new Response(response.body, { status: response.status, headers }));
}
