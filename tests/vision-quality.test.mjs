import test from "node:test";
import assert from "node:assert/strict";
import {validateAnalysis,suggestions,hamming,validateDecision} from "../functions/_lib/vision-quality.js";
const id=crypto.randomUUID(),sha256="a".repeat(64);
const metrics={dhash:"0".repeat(16),laplacian:10,regional:15,tenengrad:20,texture:30,shadow:.1,highlight:.2,median:120,contrast:80};
test("analysis is bound to archived content and strips arbitrary fields",()=>{
 const asset={id,sha256,status:"ready"};
 assert.deepEqual(validateAnalysis({id,sha256,metrics:{...metrics,path:"private"}},asset),{id,sha256,metrics});
 assert.throws(()=>validateAnalysis({id,sha256:"b".repeat(64),metrics},asset));
 assert.throws(()=>validateAnalysis({id,sha256,metrics:{...metrics,shadow:NaN}},asset));
 assert.throws(()=>validateAnalysis({id,sha256,metrics},{...asset,status:"pending"}));
});
test("exact hashes and perceptual similarity are distinguished",()=>{
 const rows=[{id,sha256,metrics},{id:"second",sha256,metrics},{id:"third",sha256:"b".repeat(64),metrics:{...metrics,dhash:"0000000000000001"}}];
 const s=suggestions(rows);
 assert.deepEqual(s[0].exactDuplicates,["second"]);
 assert.deepEqual(s[0].similarCandidates,["third"]);
 assert.ok(s[0].flags.some(x=>x.includes("blur")));
 assert.equal(hamming("0000000000000000","ffffffffffffffff"),64);
});

test("manual decisions are explicit and bounded",()=>{
 assert.equal(validateDecision("pick"),"pick");assert.equal(validateDecision("reject"),"reject");assert.throws(()=>validateDecision("delete"));
 const asset={id,sha256,status:"ready"};
 assert.equal(validateAnalysis({id,sha256,metrics:{...metrics,laplacian:1000000}},asset).metrics.laplacian,1000000);
});
