import test from "node:test";
import assert from "node:assert/strict";
import { cleanProduct, readCatalogue, applyCatalogueChange, seedCatalogue } from "../functions/_lib/catalogue-products.js";
import { onRequestPost } from "../functions/api/catalogue-products.js";
import { cleanOrder } from "../functions/_lib/security.js";

const mug = seedCatalogue.find((p) => p.id === "MUG-002");
const empty = { products: {}, order: [] };
const order = (p, variantId = p.variants[0].id) => ({
  name: "Fixture customer", phone: "9876543210", type: "Photo gifting",
  quote: [{ productId: p.id, variantId, quantity: 1, personalisation: p.personalisation[0],
    packaging: p.packaging[0], orderType: p.orderTypes[0] }],
});

test("every built-in gift product can be published unchanged", () => {
  for (const p of seedCatalogue) if (p.id !== "DEVOTIONAL-FRAMES") assert.ok(cleanProduct(p), p.id);
});

test("bad products and orders are rejected", () => {
  for (const patch of [{ name: "" }, { category: "nope" }, { image: "javascript:alert(1)" },
    { image: "//evil.example/x.jpg" }, { variants: [] }, { description: "x".repeat(2001) },
    { variants: [{ ...mug.variants[0], price: -1 }] }, { id: "DEVOTIONAL-FRAMES" }]) {
    assert.equal(cleanProduct({ ...mug, ...patch }), null, JSON.stringify(patch).slice(0, 60));
  }
  const clash = { ...mug, id: "NEW-1" };
  assert.match(applyCatalogueChange(empty, { product: clash }).error, /already in use/);
  assert.match(applyCatalogueChange(empty, { order: ["MUG-002", "MUG-002"] }).error, /order/);
});

test("checkout follows the published catalogue and default-hidden products", async () => {
  const added = { ...mug, id: "NEW-1", variants: [{ ...mug.variants[0], id: "NEW-1-01", price: null }] };
  const hidden = { ...mug, visible: false };
  const { next } = applyCatalogueChange(applyCatalogueChange(empty, { product: added }).next, { product: hidden });
  const products = await readCatalogue({ get: async () => ({ httpEtag: '"1"', json: async () => next }) });
  assert.throws(() => cleanOrder(order(mug), {}, products), /unavailable/);
  assert.throws(() => cleanOrder(order(added), {}, products), /quotation/);
  assert.equal(cleanOrder(order(added), { "NEW-1-01": 25000 }, products).totalAmountPaise, 25000);
  const clock = seedCatalogue.find((p) => p.id === "SHP-012");
  assert.throws(() => cleanOrder(order(clock), { [clock.variants[0].id]: 40000 }), /unavailable/);
});

test("publishing requires the website origin and an owner", async () => {
  const send = (headers) => onRequestPost({ env: {}, request: new Request("https://rajmoti.example/api/catalogue-products",
    { method: "POST", headers, body: "{}" }) });
  assert.equal((await send({ Origin: "https://other.example" })).status, 403);
  assert.equal((await send({ Origin: "https://rajmoti.example" })).status, 403);
});
