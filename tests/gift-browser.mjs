// Local end-to-end QA. Actual Pages handlers + SQLite + private image bytes;
// only external authentication/Turnstile boundaries are simulated. No live orders.
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {server,f,restore,root,out} from './helpers/security-server.mjs';
const browser=await chromium.launch({...(process.env.EDGE_PATH?{executablePath:process.env.EDGE_PATH}:{}),headless:true,args:['--enable-unsafe-swiftshader']});const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});context.setDefaultTimeout(15000);context.setDefaultNavigationTimeout(20000);const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));const report=[];
await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*',route=>route.fulfill({contentType:'text/javascript',body:'window.turnstile={render:function(el,options){setTimeout(()=>options.callback("qa-token"),0);return "qa-widget";},remove:function(){}};'}));
// Synthetic Auth and PostgREST replace external services only in this test browser.
await page.route('https://qa-auth.invalid/**', async route => {
 const url=new URL(route.request().url());
 const headers={'Access-Control-Allow-Origin':'http://127.0.0.1:8789','Access-Control-Allow-Headers':'*','Content-Type':'application/json'};
 if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
 let data=[];
 if(url.pathname==='/auth/v1/token')data={access_token:'qa-admin',token_type:'bearer',expires_in:3600,refresh_token:'synthetic-refresh',user:{id:'10000000-0000-4000-8000-000000000001',email:'rajmotistudio@gmail.com',email_confirmed_at:'2026-12-01T00:00:00Z',aud:'authenticated',role:'authenticated'}};
 else if(url.pathname==='/auth/v1/user')data={id:'10000000-0000-4000-8000-000000000001',email:'rajmotistudio@gmail.com',email_confirmed_at:'2026-12-01T00:00:00Z'};
 else if(url.pathname==='/rest/v1/rpc/has_role')data=true;
 else if(url.pathname.includes('/rpc/'))data=0;
 return route.fulfill({status:200,headers,body:JSON.stringify(data)});
});
const base='http://127.0.0.1:8789' ,photo=resolve(root,'public/products/mug-sample-couple.jpg');
async function visit(path){console.log('Browser check',path);await page.goto(base+path,{waitUntil:'domcontentloaded'});await page.locator('h1').first().waitFor();}
async function shot(name){await page.screenshot({path:resolve(out,name+'.png'),fullPage:false});}
try{
 await visit('/');assert.match(await page.title(),/Photo Studio in Jetpur \| Rajmoti Studio/);report.push('Original photography homepage renders');
 await visit('/portfolios');assert.match(await page.title(),/Photography Portfolios/);
 await page.getByRole('heading',{name:'Stories photographed without hurry.',level:1}).waitFor();
 await page.getByRole('tablist',{name:'Photography categories'}).waitFor();
 const storySearch=page.getByRole('textbox',{name:'Search portfolio stories'});
 await storySearch.fill('no-such-synthetic-story-qa');await page.getByRole('heading',{name:'No matching stories'}).waitFor();
 await page.getByRole('button',{name:'Clear search',exact:true}).last().click();
 await page.getByRole('heading',{name:'Real sessions, told frame by frame.'}).waitFor();
 await page.getByRole('button',{name:/Open photograph 1 of/}).first().click();
 await page.getByRole('button',{name:'Close photo viewer'}).waitFor();await page.getByRole('button',{name:'Close photo viewer'}).click();
 report.push('Photography portfolio renders, filters stories, clears search and opens/closes a photograph');
 await visit('/packages');
 const maternity=page.getByRole('article').filter({has:page.getByRole('heading',{name:'Maternity · Studio',exact:true})});
 await maternity.getByText('Gown charges extra',{exact:true}).waitFor();
 await maternity.getByText('₹4,000',{exact:true}).first().waitFor();
 await maternity.getByRole('checkbox',{name:/Add designer gown rental/}).check();
 await maternity.getByText('₹4,500',{exact:true}).waitFor();
 await maternity.getByRole('checkbox',{name:/Add designer gown rental/}).uncheck();
 await page.getByRole('button',{name:/Compare packages at a glance/}).click();
 await page.getByRole('row').filter({has:page.getByRole('rowheader',{name:'Maternity · Studio',exact:true})}).getByText('₹4,000',{exact:true}).waitFor();
 report.push('Maternity package base price, extra gown charge, live total and comparison are visible');
 await visit('/admin');await page.waitForURL('**/auth');assert.equal(await page.getByRole('link',{name:'Studio Workflow',exact:true}).count(),0);report.push('Anonymous admin navigation redirects to authentication');
 await visit('/gifts?product=MUG-002');const dialog=page.getByRole('dialog');await dialog.locator('canvas').waitFor();await dialog.locator('input[type=file]').setInputFiles(photo);await dialog.getByRole('slider',{name:'Mug photo zoom'}).fill('1.5');await page.waitForTimeout(700);await shot('mug-uploaded');
 await dialog.getByRole('button',{name:'Cold',exact:true}).click();await shot('mug-cold');await dialog.getByRole('button',{name:'Hot',exact:true}).click();
 await dialog.getByRole('button',{name:/Save design & add to cart/}).click();
 const cart=page.getByRole('button',{name:/Your cart/}).first();await cart.click();await page.getByRole('button',{name:/Continue to order/}).click();await page.getByLabel('Your name',{exact:true}).fill('Local Browser QA');await page.getByLabel('Mobile number',{exact:true}).fill('9876543210');
 const responsePromise=page.waitForResponse(r=>r.url().endsWith('/api/orders')&&r.request().method()==='POST');await page.getByRole('button',{name:'Create order & upload originals'}).click();const response=await responsePromise;assert.equal(response.status(),201);const receipt=await response.json();await page.getByText('1 original photograph(s) received.').waitFor();
 await page.getByLabel('Bank transaction reference / UTR').fill('BROWSER123456789');await page.getByRole('button',{name:'Submit reference for manual verification'}).click();await page.getByText('Awaiting manual bank verification.',{exact:false}).waitFor();await shot('order-pending');
 const row=f.sqlite.prepare('SELECT * FROM orders WHERE id=?').get(receipt.id);const saved=JSON.parse(row.items_json);assert.equal(saved[0].design.settings.crop.zoom,1.5);assert.equal(f.objects.size,1);assert.equal(row.verified_paid_paise,0);assert.equal(row.payment_status,'pending_verification');report.push('Photo upload → real mug texture → crop edit → save → cart → actual order handler → private original storage → UTR pending');
 await page.reload();await page.getByRole('button',{name:/Your cart/}).first().click();await page.getByText('Order '+receipt.reference+' saved',{exact:true}).waitFor();assert.equal(f.sqlite.prepare('SELECT COUNT(*) n FROM orders').get().n,1);report.push('Refresh restores receipt without duplicating order');
 await page.getByRole('link',{name:/View private order progress/}).click();await page.getByText(receipt.reference,{exact:true}).waitFor();await shot('tracking');report.push('Private tracking reads actual progress and payment ledger');
 // Admin is authenticated at the external-service boundary; all owner handlers remain real.
 await visit('/auth');await page.getByLabel('Email',{exact:true}).fill('owner@example.invalid');await page.getByLabel('Password',{exact:true}).fill('synthetic-password-for-local-test');await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL('**/admin');await visit('/admin/gift-orders');await page.getByRole('button',{name:new RegExp(receipt.reference)}).click();await page.getByRole('button',{name:/View private photo/}).click();await page.getByAltText('Private customer original').waitFor();
 await page.getByLabel('Bank-verified UTR',{exact:true}).fill('BROWSER123456789');await page.getByLabel('I checked the beneficiary, amount and UTR in the bank statement.').check();await page.getByRole('button',{name:'Record receipt'}).click();await page.getByText(/550\.00 total.*550\.00 verified.*0\.00 due/).waitFor();assert.equal(f.sqlite.prepare('SELECT verified_paid_paise n FROM orders WHERE id=?').get(receipt.id).n,55000);report.push('Existing admin shell opens private photo and records manually verified UPI receipt');
 await page.setExtraHTTPHeaders({});
 for(const [id,name] of [['LED-001','led'],['ACR-001','acrylic'],['ALB-001','album'],['KEY-001','keychain'],['TEC-001','phone']]){
  await visit('/gifts?product='+id);const d=page.getByRole('dialog');await d.locator('input[type=file]').first().waitFor({state:'attached'});await d.locator('input[type=file]').first().setInputFiles(photo);await page.waitForTimeout(350);
  if(name==='led'){await d.getByRole('button',{name:'Off',exact:true}).click();await shot('led-off');await d.getByRole('button',{name:'Light On',exact:true}).click();}
  if(name==='album'){await d.getByRole('button',{name:'Next Page',exact:true}).click();await page.waitForTimeout(800);await d.getByText('Page 2 of 12',{exact:true}).waitFor();await d.getByRole('button',{name:/Save design & add to cart/}).click();const line=await page.evaluate(()=>JSON.parse(localStorage.getItem('rajmoti:editorial:quote:v2')).at(-1));assert.equal(line.design.kind,'album');assert.equal(line.design.photoCount,1);assert.equal(line.design.photoSlots[0].source,'upload');await visit('/gifts?product='+id);}
  await shot(name+'-uploaded');report.push(name+' actual photo upload and interactive renderer');
 }
 for(const width of [320,390,768,1024,1440]){await page.setViewportSize({width,height:950});await visit('/gifts');const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false,'shopping page overflow at '+width);await visit('/gifts?product=MUG-002');await page.getByRole('dialog').locator('canvas').waitFor();assert.equal(await page.getByRole('dialog').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'mug modal overflow at '+width);await shot('mobile-'+width);}
 for(const id of ['LED-001','ACR-001','ALB-001','KEY-001','TEC-001']){await page.setViewportSize({width:390,height:950});await visit('/gifts?product='+id);const d=page.getByRole('dialog');await d.locator('input[type=file]').first().waitFor({state:'attached'});assert.equal(await d.evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'preview modal overflow '+id);}
 report.push('Shopping and real mug modal fit 320, 390, 768, 1024 and 1440 px');assert.deepEqual(errors,[]);writeFileSync(resolve(out,'report.json'),JSON.stringify({report,errors},null,2));console.log(JSON.stringify({report,errors},null,2));
}finally{await browser.close();server.close();restore();f.close();}
