import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as O from '../src/offline.mjs';
import * as I from '../src/io.mjs';
import * as R from '../src/render.mjs';
const root=new URL('../',import.meta.url);
const read=p=>fs.readFileSync(new URL(p,root));
const bootContext={};vm.runInNewContext(read('offline-data/boot.js').toString(),bootContext);globalThis.PMAX_BOOT=bootContext.PMAX_BOOT;
const catalog=JSON.parse(read('catalog.json'));
test('no work order is embedded; catalog and all four templates exactly match original',async()=>{
  assert.equal(PMAX_BOOT.workbook,undefined);assert.throws(()=>O.workbookBlob(),/工單資料缺失/);
  assert.deepEqual(JSON.parse(JSON.stringify(PMAX_BOOT.catalog)),catalog);
  for(const s of ['1200x1200','1200x628','960x1200','600x400'])assert.deepEqual(JSON.parse(JSON.stringify(PMAX_BOOT.templates[s])),JSON.parse(read(`templates/PMAX_${s}.json`)));
});
test('all 70 built-in asset references use byte-identical offline payloads; no stale payloads remain',()=>{
  for(const a of catalog){let received;vm.runInNewContext(read(`offline-data/blobs/${a.hash}.js`).toString(),{PMAXOfflineData:{receive(hash,b64){assert.equal(hash,a.hash);received=Buffer.from(b64,'base64');}}});assert.deepEqual(received,read(a.path.split('/').map(encodeURIComponent).join('/')),a.path);}
  assert.equal(catalog.length,70);assert.equal(fs.readdirSync(new URL('offline-data/blobs/',root)).length,new Set(catalog.map(a=>a.hash)).size+PMAX_BOOT.fonts.length+PMAX_BOOT.tutorial.length+(PMAX_BOOT.tutorialWorkbook?1:0));
});
test('classic entry, no runtime module imports; asset transport avoids fetch and all scripts present',()=>{
 const html=read('index.html').toString();assert(!/type=["']module/.test(html));for(const [,p] of html.matchAll(/<script src="([^"]+)"/g))assert(read(p).length>0);const bundle=read('app.bundle.js').toString();for(const f of ['src/offline.mjs','src/render.mjs','src/io.mjs','src/app.mjs'])assert(!/\bfetch\s*\(/.test(read(f).toString()),f);assert(!/^\s*(?:import|export)\s+/m.test(bundle));new vm.Script(bundle);
});
test('lazy script transport, concurrent requests, original hash and missing/corrupt rejection (simulated DOM)',async()=>{
 let loads=0;let corrupt=false;
 globalThis.document={createElement(){return {remove(){}};},head:{append(script){loads++;queueMicrotask(()=>{try{if(corrupt){PMAXOfflineData.receive(script.src.split('/').pop().slice(0,-3),btoa('wrong'));}else vm.runInThisContext(read(script.src).toString());script.onload();}catch{script.onerror();}});}}};
 const a=catalog[0],db={volatile:true,projects:new Map(),blobs:new Map()},repo=new R.AssetRepository(catalog,db);
 const [x,y]=await Promise.all([O.loadPack(a),O.loadPack(a)]);assert.equal(loads,1);assert.equal(await I.sha(x),a.hash);assert.equal(await I.sha(y),a.hash);
 assert.equal(await I.sha(await repo.blob(a)),a.hash);
 await assert.rejects(O.loadPack({...a,hash:'f'.repeat(64)}),/缺失/);
 corrupt=true;await assert.rejects(repo.blob(a),/容量不符/);
 delete globalThis.document;
});
test('volatile storage preserves revision and refuses stale commits without claiming disk persistence',async()=>{
 const db={volatile:true,projects:new Map(),blobs:new Map()};const state={schema:1,projectId:'P',revision:0,creatives:[]};await I.commitProject(db,state,0,{undo:[],redo:[]});state.revision=1;await I.commitProject(db,state,0,{undo:[],redo:[]});await assert.rejects(I.commitProject(db,{...state,revision:2},0),/版本衝突/);assert.equal((await I.dbGet(db,'projects','P')).revision,1);assert.equal((await I.dbProjects(db)).length,1);
});

test('packaged fallback fonts are the three original TTFs, byte-identical and hash-verified',()=>{
 const hashes=JSON.parse(read('font-hashes.json'));assert.equal(Array.from(PMAX_BOOT.fonts,f=>f.weight).sort().join(),'400,500,700');
 for(const f of PMAX_BOOT.fonts){assert.equal(hashes[f.name],f.hash);let got;vm.runInNewContext(read(`offline-data/blobs/${f.hash}.js`).toString(),{PMAXOfflineData:{receive(h,b64){assert.equal(h,f.hash);got=Buffer.from(b64,'base64');}}});assert.equal(got.length,f.bytes);assert.deepEqual(got,read('fonts/'+encodeURIComponent(f.name)));}
});

test('tutorial demo images: three small payloads, byte-identical, under 300 KB in total, not in the asset catalog',()=>{
 assert.equal(PMAX_BOOT.tutorial.length,3);let total=0;for(const t of PMAX_BOOT.tutorial){let got;vm.runInNewContext(read(`offline-data/blobs/${t.hash}.js`).toString(),{PMAXOfflineData:{receive(h,b64){assert.equal(h,t.hash);got=Buffer.from(b64,'base64');}}});assert.equal(got.length,t.bytes);assert.deepEqual(got,read('assets/'+encodeURIComponent('教學')+'/'+encodeURIComponent(t.name)));total+=t.bytes;assert(!catalog.some(a=>a.hash===t.hash));}assert(total<300*1024);
});
test('tutorial demo work order: one small payload, byte-identical, and its product names pair with the demo images',async()=>{
 const t=PMAX_BOOT.tutorialWorkbook;assert(t&&/\.xlsx$/.test(t.name));let got;vm.runInNewContext(read(`offline-data/blobs/${t.hash}.js`).toString(),{PMAXOfflineData:{receive(h,b64){assert.equal(h,t.hash);got=Buffer.from(b64,'base64');}}});assert.equal(got.length,t.bytes);assert(t.bytes<20*1024);assert.deepEqual(got,read('assets/'+encodeURIComponent('教學')+'/'+encodeURIComponent(t.name)));
 const C=await import('../src/core.mjs');for(const img of PMAX_BOOT.tutorial)assert(C.matchScore(img.name.replace(/\.\w+$/,''),img.name)>=.6);
});
