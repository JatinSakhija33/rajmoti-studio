// Streaming ZIP32 (STORE method); no complete archive or original held in memory.
// Deliberately bounded for the existing Pages pilot.
export const ZIP_MAX_FILES=20, ZIP_MAX_BYTES=100*1024*1024;
const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0});
export function crcUpdate(crc,bytes){for(const b of bytes)crc=table[(crc^b)&255]^(crc>>>8);return crc>>>0;}
const make=(len)=>{const b=new Uint8Array(len),d=new DataView(b.buffer);return {b,u16:(o,n)=>d.setUint16(o,n,true),u32:(o,n)=>d.setUint32(o,n,true)};};
function safeName(name,index){
 const cleaned=String(name||"photo.jpg").replace(/[\\/\x00-\x1f\x7f:*?"<>|]/g,"_").replace(/^\.+/,"").slice(0,180)||"photo.jpg";
 return new TextEncoder().encode(String(index+1).padStart(3,"0")+"-"+cleaned);
}
export function validateZip(photos){
 if(!Array.isArray(photos)||!photos.length||photos.length>ZIP_MAX_FILES||photos.some(p=>!Number.isSafeInteger(p.bytes)||p.bytes<1)||photos.reduce((sum,p)=>sum+p.bytes,0)>ZIP_MAX_BYTES)throw Error("Choose up to 20 photographs, at most 100 MB total.");
 return photos;
}
export function zipStream(photos,open){
 validateZip(photos);
 async function* generate(){
  let offset=0;const central=[];
  for(const [i,p] of photos.entries()){
   const name=safeName(p.name,i),start=offset;
   const obj=await open(p);
   if(!obj||obj.size!==p.bytes||!obj.body?.getReader)throw Error("A photo is no longer available");
   const h=make(30);h.u32(0,0x04034b50);h.u16(4,20);h.u16(6,0x808);h.u16(12,33);h.u16(26,name.length);
   yield h.b;yield name;offset+=30+name.length;
   let count=0,crc=0xffffffff,complete=false;
   const reader=obj.body.getReader();
   try{
    while(true){const {done,value}=await reader.read();if(done){complete=true;break;}count+=value.byteLength;if(count>p.bytes)throw Error("Photo size changed");crc=crcUpdate(crc,value);yield value;offset+=value.byteLength;}
   }finally{if(!complete)await reader.cancel().catch(()=>{});reader.releaseLock();}
   if(count!==p.bytes)throw Error("Incomplete photo");crc=(crc^0xffffffff)>>>0;
   const dd=make(16);dd.u32(0,0x08074b50);dd.u32(4,crc);dd.u32(8,count);dd.u32(12,count);yield dd.b;offset+=16;
   const c=make(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x808);c.u16(14,33);c.u32(16,crc);c.u32(20,count);c.u32(24,count);c.u16(28,name.length);c.u32(42,start);central.push(c.b,name);
  }
  const start=offset;for(const part of central){yield part;offset+=part.byteLength;}
  const end=make(22);end.u32(0,0x06054b50);end.u16(8,photos.length);end.u16(10,photos.length);end.u32(12,offset-start);end.u32(16,start);yield end.b;
 }
 const it=generate();
 return new ReadableStream({async pull(controller){try{const v=await it.next();if(v.done)controller.close();else controller.enqueue(v.value);}catch(e){controller.error(e);}},async cancel(){await it.return?.();}});
}
