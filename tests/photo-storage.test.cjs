const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const fs=require('node:fs');
const vm=require('node:vm');
function pipeline(options={}){
 const uploaded=[],removed=[];let n=0;
 const fetch=async(_url,init)=>{
  if(init.method==='DELETE'){removed.push(...JSON.parse(init.body).keys);return Response.json({})}
  if(options.unbound)return Response.json({setup:true},{status:503});
  if(options.failUpload===++n)return Response.json({error:'upload interrupted'},{status:500});
  const key=`photos/${n}.webp`;uploaded.push(key);return Response.json({key},{status:201})};
 const exports={};const source=ts.transpileModule(fs.readFileSync('src/lib/images.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(source,{exports,require:()=>({supabase:{auth:{getSession:async()=>({data:{session:{access_token:'t'}}})}}}),Blob,Headers,fetch,console,...options.canvas});return {api:exports,uploaded,removed};
}
const processed={variants:[{key:'thumbnail',blob:new Blob(['test']),width:400,height:300},{key:'original',blob:new Blob(['test']),width:800,height:600}]};
test('upload failure cleans only new objects already written',async()=>{const x=pipeline({failUpload:2});await assert.rejects(x.api.uploadVariants(processed),/upload interrupted/);assert.deepEqual(x.removed,['photos/1.webp'])});
test('missing MEDIA binding explains setup and removes nothing',async()=>{const x=pipeline({unbound:true});await assert.rejects(x.api.uploadVariants(processed),/variable name MEDIA/);assert.equal(x.removed.length,0)});
test('successful uploads return permanent links and delete nothing',async()=>{const x=pipeline();const result=await x.api.uploadVariants(processed);assert.equal(result.original.url,'/media/photos/2.webp');assert.equal(result.original.path,'r2://photos/2.webp');assert.equal(x.removed.length,0)});
test('unsupported files and oversized files are rejected',()=>{const {api}=pipeline();assert.throws(()=>api.validatePhoto({type:'image/svg+xml',size:10}),/JPG/);assert.throws(()=>api.validatePhoto({type:'image/png',size:26*1024*1024}),/25 MB/)});

test('large source uploads enforce the two browsing budgets and retain full-screen quality', async () => {
  let closed = false;
  const { api } = pipeline({
    canvas: {
      createImageBitmap: async () => ({
        width: 6000,
        height: 4000,
        close() { closed = true; },
      }),
      document: {
        createElement: () => ({
          getContext: () => ({
            drawImage() {},
            getImageData: () => ({ data: [232, 226, 212, 255] }),
          }),
          toBlob(callback, type, quality) {
            callback(new Blob([Buffer.alloc(Math.ceil(this.width * this.height * quality))], { type }));
          },
        }),
      },
    },
  });
  const source = new Blob([Buffer.alloc(8 * 1024 * 1024)], { type: 'image/jpeg' });
  const result = await api.processImage(source);
  const [thumbnail, medium, large, original] = result.variants;
  assert.ok(thumbnail.blob.size <= 50 * 1024);
  assert.ok(medium.blob.size <= 100 * 1024);
  assert.ok(medium.width < 800, 'detailed photos can resize again to meet the budget');
  assert.equal(large.blob.type, "image/webp");
  assert.equal(original.blob.type, "image/webp");
  assert.equal(large.blob.size, Math.ceil(large.width * large.height * 0.90));
  assert.equal(original.blob.size, Math.ceil(original.width * original.height * 0.92));
  assert.equal(large.width, 1600);
  assert.equal(original.width, 2560);
  assert.equal(original.blob.type, 'image/webp');
  assert.equal(source.size, 8 * 1024 * 1024);
  assert.equal(closed, true);
});


test('screen-copy WebP quality floors protect large previews and gallery encodes', () => {
  const {api} = pipeline();
  assert.equal(api.WEBP_QUALITY.large, 0.90);
  assert.equal(api.WEBP_QUALITY.original, 0.92);
  assert.ok(api.WEBP_QUALITY.medium >= 0.80);
});
