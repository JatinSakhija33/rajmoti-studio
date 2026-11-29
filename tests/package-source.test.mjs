import { test } from "node:test";
import assert from "node:assert/strict";
import { resolvePackageCatalogue } from "../src/lib/package-source.mjs";

const reference = [{ slug: "baby", name: "Baby", price: 3500 }];
const live = [{ slug: "baby", name: "Baby", price: 2500 }];
const resolve = (patch = {}) => resolvePackageCatalogue({
  connected: true, pending: false, error: false, live, reference, ...patch,
});

test("does not flash old price while the live catalogue loads", () => {
  assert.deepEqual(resolve({pending:true}), {status:"loading",packages:[]});
});
test("uses live prices once authoritative server data arrives", () => {
  assert.equal(resolve().packages[0].price,2500);
  assert.equal(resolve().status,"live");
});
test("hides potentially stale prices if the live service fails", () => {
  assert.deepEqual(resolve({error:true}),{status:"unavailable",packages:[]});
  assert.deepEqual(resolve({live:[]}),{status:"unavailable",packages:[]});
});
test("offline reference content does not publish unsupported prices", () => {
  assert.equal(resolve({connected:false}).packages[0].price,null);
  assert.equal(reference[0].price,3500);
});
test("duplicate slugs cannot create duplicate offer cards", () => {
  assert.equal(resolve({live:[...live,...live]}).packages.length,1);
});
