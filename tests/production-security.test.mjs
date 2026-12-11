import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {imageInfo, photoExtension} from '../functions/_lib/image-validation.js';
import {prepareJpegPreview} from '../functions/_lib/image-preview.js';
import {fixture, giftBody, request, stubExternalServices} from './helpers/gift-fixture.mjs';
import {onRequestPost as createOrder} from '../functions/api/orders.js';
import {readLimitedText} from '../functions/_lib/security.js';
const photo = new Uint8Array(readFileSync(new URL('./helpers/synthetic-photo.jpg',import.meta.url)));

test('photographs require real bounded image headers and reject executable, SVG and truncated content', () => {
  assert.deepEqual(imageInfo(photo,'image/jpeg'), {width:1,height:1,extension:'.jpg'});
  for (const bytes of [new Uint8Array([255,216,255]),new TextEncoder().encode('<svg onload="alert(1)"/>'),photo.slice(0,-2)]) {
    assert.equal(photoExtension(bytes,'image/jpeg'), null);
  }
  assert.equal(photoExtension(photo,'image/svg+xml'), null);
  const bomb = photo.slice();
  for (let i=0;i<bomb.length-10;i++) if (bomb[i]===255 && bomb[i+1]===192) {
    bomb[i+5]=255; bomb[i+6]=255; bomb[i+7]=255; bomb[i+8]=255; break;
  }
  assert.equal(photoExtension(bomb,'image/jpeg'),null);
});
test('worker preview parser strips metadata and rejects invalid marker boundaries', async () => {
  // APP1 represents metadata that must never survive in the customer derivative.
  const metadata = new TextEncoder().encode('Exif\0\0GPS-SYNTHETIC-TEST');
  const segment = new Uint8Array([255,225,0,metadata.length+2,...metadata]);
  const input = new Uint8Array([...photo.slice(0,2),...segment,...photo.slice(2)]);
  const output = prepareJpegPreview(input);
  assert.equal(imageInfo(output,'image/jpeg').width,1);
  assert.equal(Buffer.from(output).includes(Buffer.from('GPS-SYNTHETIC-TEST')),false);
  const lateMetadata=new Uint8Array([...photo.slice(0,-2),...segment,...photo.slice(-2)]);
  assert.deepEqual(prepareJpegPreview(lateMetadata),photo);
  const corruptSegment=segment.slice();corruptSegment[2]=255;corruptSegment[3]=255;
  assert.throws(()=>prepareJpegPreview(new Uint8Array([...photo.slice(0,2),...corruptSegment,...photo.slice(2)])));
  assert.throws(()=>prepareJpegPreview(new Uint8Array([255,216,255])));
});
test('streamed text and invalid encoding cannot bypass guest form byte limits', async () => {
  await assert.rejects(readLimitedText(new Request('http://localhost',{method:'POST',body:'x'.repeat(2001)}),2000), e=>e.status===413);
  await assert.rejects(readLimitedText(new Request('http://localhost',{method:'POST',body:new Uint8Array([255])}),2000));
});
test('checkout revalidates the winning row after concurrent idempotency-key conflict', async () => {
  const f=fixture(), restore=stubExternalServices();
  try {
    const body=giftBody();
    const first=await createOrder({request:request('/api/orders',body),env:f.env});
    assert.equal(first.status,201);
    // Simulate an initially empty read, followed by another writer's committed row.
    const originalPrepare=f.db.prepare.bind(f.db);
    let hidden=false;
    f.db.prepare=sql=>{
      const statement=originalPrepare(sql);
      if(sql==='SELECT * FROM orders WHERE request_key=?' && !hidden) {
        hidden=true; statement.first=async()=>null;
      }
      return statement;
    };
    const raced=await createOrder({request:request('/api/orders',{...body,name:'Different synthetic customer'}),env:f.env});
    assert.equal(raced.status,409);
    const payload=await raced.json();
    assert.equal(payload.uploadToken,undefined);
    assert.equal(payload.trackingToken,undefined);
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM orders').get().n,1);
  } finally {restore();f.close();}
});

test('every active privileged API rejects anonymous and ordinary customer sessions', async () => {
  const routes = [
    ['../functions/api/catalogue-prices.js',['Post']],
    ['../functions/api/owner/connections.js',['Get']],
    ['../functions/api/owner/orders.js',['Get']],
    ['../functions/api/owner/orders/[id].js',['Get','Patch']],
    ['../functions/api/owner/orders/[id]/payments.js',['Get','Post']],
    ['../functions/api/owner/orders/[id]/photos/[photoId].js',['Get']],
    ['../functions/api/owner/studio-files.js',['Get','Post']],
    ['../functions/api/owner/event-galleries.js',['Get','Post']],
    ['../functions/api/owner/event-projects-v2.js',['Get','Post']],
    ['../functions/api/owner/event-vision.js',['Get','Post']],
  ];
  const f=fixture(), restore=stubExternalServices();
  f.env.EVENT_ENGINE_V2_ENABLED='true';
  try {
    for (const [modulePath,methods] of routes) {
      const handlers=await import(modulePath);
      for (const method of methods) for (const bearer of [null,'qa-customer']) {
        const req=request('/api/owner/synthetic',method==='Get'?null:{},false,method.toUpperCase());
        if (bearer) req.headers.set('Authorization','Bearer '+bearer);
        const result=await handlers['onRequest'+method]({request:req,env:f.env,params:{id:crypto.randomUUID(),photoId:crypto.randomUUID()}});
        assert.ok([401,403].includes(result.status), `${modulePath} ${method} ${bearer} returned ${result.status}`);
      }
    }
  } finally {restore();f.close();}
});

test('Cloudflare owner JWT requires trusted algorithm, issuer, audience, expiry and signature', async () => {
  const {requireOwner}=await import('../functions/_lib/security.js');
  const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
  const kid=crypto.randomUUID(), jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid};
  const env={CF_ACCESS_ISSUER:'https://synthetic-owner.cloudflareaccess.com',CF_ACCESS_AUD:'synthetic-audience',OWNER_EMAILS:'rajmotistudio@gmail.com',SUPABASE_URL:'https://synthetic-admin-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-server-only-key'};
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims={iss:env.CF_ACCESS_ISSUER,aud:['synthetic-audience'],email:'rajmotistudio@gmail.com',exp:Math.floor(Date.now()/1000)+90};
  async function token(payload=claims,alg='RS256') {
    const data=encode({alg,kid})+'.'+encode(payload);
    return data+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(data))).toString('base64url');
  }
  const previous=globalThis.fetch;
  let databaseAdmin=true;
  globalThis.fetch=async (url,init)=>{if(String(url)===env.CF_ACCESS_ISSUER+'/cdn-cgi/access/certs')return Response.json({keys:[jwk]});assert.equal(String(url),env.SUPABASE_URL+'/rest/v1/rpc/rajmoti_admin_email_allowed');assert.equal(JSON.parse(init.body)._email,'rajmotistudio@gmail.com');return Response.json(databaseAdmin);};
  const check=value=>requireOwner(new Request('http://localhost/api/owner/orders',{headers:{'Cf-Access-Jwt-Assertion':value}}),env);
  try {
    const valid=await token();
    assert.equal(await check(valid),'rajmotistudio@gmail.com');
    databaseAdmin=false;await assert.rejects(check(valid));databaseAdmin=true;
    env.OWNER_EMAILS+=',outsider@example.invalid';
    await assert.rejects(check(await token({...claims,email:'outsider@example.invalid'})));
    for (const bad of [await token(claims,'none'),await token(claims,'HS256'),await token({...claims,iss:'https://other.cloudflareaccess.com'}),await token({...claims,aud:['other']}),await token({...claims,exp:1}),await token({...claims,email:'outsider@example.invalid'}),valid.slice(0,valid.lastIndexOf('.')+1)+Buffer.alloc(256).toString('base64url')]) {
      await assert.rejects(check(bad));
    }
  } finally {globalThis.fetch=previous;}
});
