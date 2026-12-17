import {sha,dbGet,dbPut} from './io.mjs';
// Config matches 18/25 tools. No font binaries are distributed in the application ZIP.
export const FONT_BASE='https://raw.githubusercontent.com/jimmywu-commits/shopee/main/fonts/';
export const FONT_FACES=[{weight:'400',name:'Regular'},{weight:'500',name:'Medium'},{weight:'700',name:'Bold'}].map(f=>({...f,local:`ShopeeNotoSans(content)-${f.name}.ttf`,remote:`ShopeeNotoSans(content)-${f.name}.woff2`}));
export const fontURL=f=>FONT_BASE+encodeURIComponent(f.remote);
export async function validRemote(blob){if(blob.size<48||blob.size>40*1024*1024)return false;const bytes=new Uint8Array(await blob.slice(0,4).arrayBuffer());return String.fromCharCode(...bytes)==='wOF2';}
export async function verifyFontRecord(f,blob,hashes){const spec=FONT_FACES.find(x=>x.weight===String(f.weight));if(!spec||!blob||await sha(blob)!==f.hash)return false;if(f.source==='remote')return f.url===fontURL(spec)&&f.name===spec.remote&&await validRemote(blob);return f.hash===hashes[spec.local];}
export async function prepareFontSet(records,db,hashes){
 if(records?.length!==3||new Set(records.map(f=>String(f.weight))).size!==3)throw Error('字型需要完整三種字重');
 const faces=[];for(const f of records){const b=await dbGet(db,'blobs',f.hash);if(!await verifyFontRecord(f,b,hashes))throw Error('字型快取缺失或驗證失敗');const face=new FontFace('ShopeeContent',await b.arrayBuffer(),{weight:String(f.weight)});await face.load();faces.push(face);}return faces;
}
export async function downloadFontSet(db,{fetcher=globalThis.fetch?.bind(globalThis),timeoutMs=20000}={}){
 if(!fetcher)throw Error('瀏覽器不支援網址字型載入');const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{const entries=await Promise.all(FONT_FACES.map(async spec=>{const url=fontURL(spec);const r=await fetcher(url,{signal:controller.signal,credentials:'omit',redirect:'error',cache:'force-cache'});if(!r.ok)throw Error(`字型網址 HTTP ${r.status}`);const blob=await r.blob();if(!await validRemote(blob))throw Error('網址內容不是有效 WOFF2');const hash=await sha(blob);return {blob,record:{name:spec.remote,weight:spec.weight,hash,source:'remote',url}};}));
  for(const {blob,record} of entries)await dbPut(db,'blobs',record.hash,blob);return entries.map(x=>x.record);
 }catch(e){controller.abort();throw e;}finally{clearTimeout(timer);}
}
