import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet as readAdmin, onRequestPost as writeAdmin } from "../functions/api/owner/catalogue.js";
import { onRequestGet as readPublic } from "../functions/api/catalogue-prices.js";
import { catalogueProducts, publishedCatalogue, readCatalogue } from "../functions/_lib/catalogue-prices.js";
import { cleanOrder } from "../functions/_lib/security.js";

const endpoint = "https://rajmoti.example/api/owner/catalogue";
const base = catalogueProducts.find((item) => item.id === "FRM-001");
const request = (body, admin = true) => new Request(endpoint, {
  method: body ? "POST" : "GET",
  headers: { "Content-Type": "application/json", ...(admin ? { Authorization: "Bearer approved-manager" } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

function storage(existing) {
  let sequence = existing ? 1 : 0;
  let payload = existing;
  return {
    async get() { return payload && { httpEtag: '"' + sequence + '"', json: async () => structuredClone(payload) }; },
    async put(_path, body, { onlyIf }) {
      if (payload && (onlyIf.get("If-Match") !== '"' + sequence + '"')) return null;
      if (!payload && onlyIf.get("If-None-Match") !== "*") return null;
      sequence += 1;
      payload = JSON.parse(body);
      return { httpEtag: '"' + sequence + '"' };
    },
  };
}

test("owner creates and edits private drafts, and publishes the same options and prices the order server reads", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => url.includes("/auth/v1/user")
    ? Response.json({ id: "owner-1", email: "owner@example.test" })
    : Response.json([{ role: "admin" }]));
  const store = storage({ "FRM-001-02": 17900 });
  const env = { SUPABASE_URL: "https://studio.example", SUPABASE_PUBLISHABLE_KEY: "test-key", CATALOGUE_STORE: store };
  const admin = (body, allowed) => writeAdmin({ env, request: request(body, allowed) });
  const read = async () => (await readPublic({ env })).json();

  const product = { ...base, id: "P-NEW", name: "Fixture tabletop frame", description: "Preview a sample", image: "",
    availability: "Made to order", variants: [{ ...base.variants[0], id: "P-NEW-01", price: 190 }] };
  assert.equal((await readAdmin({ env, request: request(null, false) })).status, 403);
  assert.equal((await admin({ action: "draft", productId: product.id, revision: '"1"', product }, false)).status, 403);
  const drafted = await admin({ action: "draft", productId: product.id, revision: '"1"', product });
  assert.equal(drafted.status, 200);
  const privateDraft = await drafted.json();
  assert.equal(privateDraft.records[product.id].draft.name, product.name);
  assert.equal(privateDraft.records[product.id].updatedBy, "owner@example.test");
  assert.equal((await read()).products, undefined);
  assert.equal((await read()).prices["FRM-001-02"], 17900);
  assert.equal((await admin({ action: "publish", productId: product.id, revision: '"1"', product })).status, 409);
  const invalid = { ...product, image: "javascript:alert(0)" };
  assert.equal((await admin({ action: "publish", productId: product.id, revision: privateDraft.revision, product: invalid })).status, 400);

  const published = await admin({ action: "publish", productId: product.id, revision: privateDraft.revision, product });
  assert.equal(published.status, 200);
  const publicData = await read();
  assert.equal(publicData.products[0].variants[0].price, 190);
  assert.equal(publicData.records, undefined);
  const order = { name: "Fixture customer", phone: "9876543210", type: "Photo gifting",
    quote: [{ productId: product.id, variantId: "P-NEW-01", quantity: 2, personalisation: "Photo", packaging: "Standard", orderType: "Finished" }] };
  const placed = () => readCatalogue(store).then(({ records, prices }) => cleanOrder(order, prices, publishedCatalogue(records)));
  assert.equal((await placed()).totalAmountPaise, 38000);

  const draftEdit = { ...product, name: "Later public name", variants: [{ ...product.variants[0], price: null }] };
  const changed = await admin({ action: "draft", productId: product.id, revision: publicData.revision, product: draftEdit });
  assert.equal(changed.status, 200);
  assert.equal((await read()).products[0].name, product.name);
  assert.equal((await placed()).totalAmountPaise, 38000);
  const publishedEdit = await admin({ action: "publish", productId: product.id, revision: (await changed.json()).revision, product: draftEdit });
  assert.equal(publishedEdit.status, 200);
  await assert.rejects(placed(), /quotation|confirmed/);

  const archived = await admin({ action: "archive", productId: product.id, revision: (await publishedEdit.json()).revision });
  assert.equal(archived.status, 200);
  assert.deepEqual((await read()).archived, ["P-NEW"]);
  assert.equal((await read()).products, undefined);
  await assert.rejects(placed(), /unavailable/);
  assert.equal((await (await readAdmin({ env, request: request() })).json()).records["P-NEW"].draft.name, draftEdit.name);
});