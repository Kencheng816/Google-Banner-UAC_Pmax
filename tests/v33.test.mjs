import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../src/core.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url));
const cells=JSON.parse(read('tests/workbook-cells.json')),catalog=JSON.parse(read('catalog.json')),categories=C.categoriesFromCatalog(catalog);
const sheet=(groups,extra={})=>{const c={D14:'尺寸/命名',H14:'商品品名(不會顯示在素材)'};for(let g=0;g<groups;g++){const r=15+g*4;['1200 X 1200','1200 X 628','960 x 1200','600*400'].forEach((s,k)=>{c['D'+(r+k)]=s;c['E'+(r+k)]=`PMAX_${g+1}_${s}`;});c['F'+r]='主標(8字): 測試主標\n副標(7字): 測試副標';c['H'+r]='商品 '+(g+1);}return {...c,...extra};};
test('22 background categories come from the catalog',()=>{assert.equal(categories.length,22);assert(categories.includes('FMCG/1_F&B'));assert(categories.includes('Lifestyle/H&L_Stationery'));});
test('scan finds work-order sheets by header and skips summary sheets',()=>{
 const found=C.scanSheets({'2026 Revised(2026.02)':{A1:'總表'},'TL 2026 Q4':{D14:'尺寸'},...cells});
 assert.deepEqual(found.map(s=>s.name),Object.keys(cells));assert(found.every(s=>s.groups===6));
 assert.deepEqual(C.scanSheets({empty:sheet(0)}),[]);
});
test('group count is not fixed: 1, 3 and 9 groups parse; sheet names are free',()=>{
 const sheets={'2027 Q1_EL_3C':sheet(1),'春季 Fashion Watches':sheet(3),'任意名稱':sheet(9)};
 const found=C.scanSheets(sheets);assert.deepEqual(found.map(s=>s.groups),[1,3,9]);
 const data=C.parseSheets(sheets,{'2027 Q1_EL_3C':'EL/3C','春季 Fashion Watches':'Fashion/Watches','任意名稱':'Lifestyle/Motors'});
 assert.equal(data.length,13);assert.equal(data.at(-1).id,'Lifestyle/Motors/PMAX_9');assert.equal(data[0].copy.main,'測試主標');assert.equal(new Set(data.map(c=>c.id)).size,13);
 assert.equal(new Set(data.flatMap(c=>C.SIZES.map(s=>C.safeFilename(c,s)))).size,52);
});
test('keyword match: example from the brief, longest name wins, whole tokens only',()=>{
 assert.equal(C.matchCategory('2026 Q4_FMCG_F&B',categories),'FMCG/1_F&B');
 assert.equal(C.matchCategory('2026 Q4_FMCG_TKB_Baby & Kids',categories),'FMCG/2_Baby & Kids');
 assert.equal(C.matchCategory('2026 Q4_FMCG_TKB',categories),'FMCG/3_TKB');
 assert.equal(C.matchCategory('2027_Lifestyle_H&L_Stationery',categories),'Lifestyle/H&L_Stationery');
 assert.equal(C.matchCategory('2027_Lifestyle_H&L',categories),'Lifestyle/H&L');
 assert.equal(C.matchCategory('2026 Q4_FMCG_Health',categories),'FMCG/5_Health');// not EL/HE
 assert.equal(C.matchCategory("Q1_Fashion_Women's Apparel",categories),"Fashion/Women's Apparel");// not Men's
 assert.equal(C.matchCategory('2026 Q4_EL_HE',categories),'EL/HE');
});
test('no match stays unmatched for the user to pick; auto map never reuses a category',()=>{
 assert.equal(C.matchCategory('新品類',categories),null);assert.equal(C.matchCategory('2026 Q4_FMCG',categories),null);
 const map=C.autoSheetMap([{name:'Q4_FMCG_Pets'},{name:'Q4_FMCG_Pets (2)'},{name:'打錯字'}],categories);
 assert.deepEqual(map,{'Q4_FMCG_Pets':'FMCG/6_Pets','Q4_FMCG_Pets (2)':null,'打錯字':null});
});
test('shipped workbook auto-maps to the six FMCG folders and equals the legacy result',()=>{
 const map=C.autoSheetMap(C.scanSheets(cells),categories);assert.deepEqual(map,C.SHEETS);
 assert.deepEqual(C.parseSheets(cells,map),C.parseSheets(cells));
});
test('mapping is validated: skipped sheets dropped, duplicates and bad rows rejected',()=>{
 assert.equal(C.parseSheets(cells,{'2026 Q4_FMCG_Pets':'FMCG/6_Pets','2026 Q4_FMCG_Health':null}).length,6);
 assert.throws(()=>C.parseSheets(cells,{'2026 Q4_FMCG_Pets':'FMCG/6_Pets','2026 Q4_FMCG_Health':'FMCG/6_Pets'}),/同一個背景分類/);
 assert.throws(()=>C.parseSheets(cells,{}),/沒有可匯入/);
 assert.throws(()=>C.parseSheets({x:sheet(2,{D20:'1200 X 1200'})},{x:'EL/3C'}),/尺寸不符/);
 assert.throws(()=>C.parseSheets({x:{A1:'no header'}},{x:'EL/3C'}),/表頭不符/);
});

// ── phase B: asset library and save file ──
const project=()=>{const st=C.initialState(C.parseSheets(cells),'p');const a={hash:'a'.repeat(64),path:'uploads/Q4/A/x.png',name:'x.png',custom:true,bytes:10},b={hash:'b'.repeat(64),path:'uploads/Q4/B/y.png',name:'y.png',custom:true,bytes:20},u={hash:'c'.repeat(64),path:'uploads/z.png',name:'z.png',custom:true,bytes:30};st.extraAssets=[a,b,u];const c=st.creatives[0];c.products[0].binding={hash:a.hash,path:a.path};c.products[1].binding={hash:b.hash,path:b.path};st.creatives[1].products[0].binding={hash:a.hash,path:a.path};c.variants['1200x1200'].transforms[c.products[0].id]={x:1,y:2,w:3,h:4,rotation:0,locks:{position:true}};return {st,a,b,u};};
test('catalog ships no product images: only backgrounds and LOGO',()=>{assert.equal(catalog.length,70);assert(catalog.every(a=>a.name==='KV_BG.png'||/\.svg$/.test(a.name)));});
test('usage lists every product that uses an asset',()=>{const {st,a,u}=project(),usage=C.assetUsage(st);assert.equal(usage.get(C.assetKey(a)).length,2);assert(!usage.has(C.assetKey(u)));assert.match(usage.get(C.assetKey(a))[0].label,/F&B PMAX_1 商品 A/);});
test('deleting an in-use asset unbinds only its products, keeps transforms, leaves source untouched',()=>{const {st,a,b}=project(),{next,affected}=C.removeAssets(st,[C.assetKey(a)]);assert.equal(affected.length,2);assert.equal(next.extraAssets.length,2);assert.equal(next.creatives[0].products[0].binding,null);assert.deepEqual(next.creatives[0].products[1].binding,{hash:b.hash,path:b.path});assert.deepEqual(next.creatives[0].variants['1200x1200'].transforms[next.creatives[0].products[0].id].locks,{position:true});assert.equal(st.extraAssets.length,3);assert(st.creatives[0].products[0].binding);});
test('save view keeps only used uploads',()=>{const {st,u}=project(),view=C.saveView(st);assert.deepEqual(view.extraAssets.map(a=>a.name),['x.png','y.png']);assert.equal(st.extraAssets.length,3);assert(!view.extraAssets.some(a=>a.hash===u.hash));});
test('old bindings to removed built-in images: adopted when bytes exist, unbound otherwise',()=>{
 const make=()=>{const {st}=project();st.creatives[2].products[0].binding={hash:'d'.repeat(64),path:'assets/共用素材/舊內建.png'};return st;};
 let st=make();assert.deepEqual(C.adoptBindings(st,catalog),{adopted:0,unbound:1});assert.equal(st.creatives[2].products[0].binding,null);assert(st.creatives[0].products[0].binding);
 st=make();const blobs=new Map([['a'.repeat(64),{size:10}],['b'.repeat(64),{size:20}],['d'.repeat(64),{size:99}]]);assert.deepEqual(C.adoptBindings(st,catalog,blobs),{adopted:1,unbound:0});assert.deepEqual(st.extraAssets.at(-1),{hash:'d'.repeat(64),path:'assets/共用素材/舊內建.png',name:'舊內建.png',custom:true,bytes:99});assert.equal(st.extraAssets.length,3);// unused upload without bytes dropped
});
test('folder hint narrows to an uploaded sub-folder of that name, else shows all',()=>{const {st}=project(),all=st.extraAssets;assert.deepEqual(C.folderCandidates('A',all).map(a=>a.name),['x.png']);assert.equal(C.folderCandidates('F',all).length,3);assert.equal(C.folderCandidates('https://drive.google.com/x',all).length,3);assert.equal(C.folderCandidates('',all).length,3);});

// ── phase C: revised work order and manual groups ──
const revised=()=>{const w=structuredClone(cells),h=w['2026 Q4_FMCG_Health'],f=w['2026 Q4_FMCG_F&B'],p=w['2026 Q4_FMCG_Pets'],b=w['2026 Q4_FMCG_Beauty'];h.H15='新版燕窩酸';h.F19=h.F19.replace('保健旗艦安心選購','保健旗艦放心選');h.I16=h.I16+'?v=2';delete b.H17;for(const k of Object.keys(p))if(Number(k.slice(1))>=35)delete p[k];for(const col of 'ABCDEFGHIJK')for(let r=35;r<=38;r++)if(f[col+r]!==undefined)f[col+(r+4)]=f[col+r];return w;};
const worked=()=>{const st=C.initialState(C.parseSheets(cells),'p'),c=st.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1');c.products.forEach((p,i)=>{p.binding={hash:String(i).repeat(64),path:'uploads/'+i+'.png'};for(const s of C.SIZES.slice(0,3))c.variants[s].transforms[p.id]={x:i,y:1,w:10,h:10,rotation:0,locks:{position:true}};});c.variants['1200x628'].text['主標']={font:40};st.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_3').copy.main='工具內手改';return st;};
test('revised work order: only changed products are flagged; everything else is kept',()=>{
 const st=worked(),{next,report}=C.diffReimport(st,C.parseSheets(revised()));
 const h1=next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1'),[a,b,c]=h1.products;
 assert.equal(a.name,'新版燕窩酸');assert.equal(a.needsReview,true);assert.deepEqual(a.binding,st.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1').products[0].binding);
 assert.equal(b.needsReview,true);assert.equal(c.needsReview,undefined);// B: link changed, C untouched
 assert.deepEqual(h1.variants['1200x1200'].transforms[a.id].locks,{position:true});assert.deepEqual(h1.variants['1200x628'].text['主標'],{font:40});
 assert.deepEqual(report.productChanged.map(x=>[x.id,x.slot,x.linkOnly,x.bound]),[['FMCG/5_Health/PMAX_1','A',false,true],['FMCG/5_Health/PMAX_1','B',true,true]]);
 assert.deepEqual(report.copyChanged.map(x=>[x.id,x.to.main]),[['FMCG/5_Health/PMAX_2','保健旗艦放心選']]);
 assert.equal(next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_3').copy.main,'工具內手改');// work order unchanged → tool edit kept
 assert.deepEqual(report.added.map(x=>x.id),['FMCG/1_F&B/PMAX_7']);assert.deepEqual(report.removed.map(x=>x.id),['FMCG/6_Pets/PMAX_6']);
 assert.equal(next.creatives.find(x=>x.id==='FMCG/6_Pets/PMAX_6').orphan,true);assert.equal(next.creatives.length,37);
 assert.deepEqual(report.productRemoved.map(x=>[x.id,x.slot]),[['FMCG/4_Beauty/PMAX_1','C']]);assert.equal(next.creatives.find(x=>x.id==='FMCG/4_Beauty/PMAX_1').products.length,2);
 assert.equal(report.unchanged,32);// 36 in the new work order − 1 new − 3 touchedassert.equal(st.creatives.length,36);
});
test('work order copy wins over a tool edit when the work order changed; a product without image is not flagged',()=>{
 const st=worked();st.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_2').copy.main='工具內手改';const w=revised();w['2026 Q4_FMCG_Pets']=structuredClone(cells['2026 Q4_FMCG_Pets']);w['2026 Q4_FMCG_Pets'].H15='新貓砂';
 const {next,report}=C.diffReimport(st,C.parseSheets(w));assert.equal(next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_2').copy.main,'保健旗艦放心選');
 const p=next.creatives.find(x=>x.id==='FMCG/6_Pets/PMAX_1').products[0];assert.equal(p.name,'新貓砂');assert.equal(p.needsReview,undefined);assert.equal(report.productChanged.find(x=>x.id==='FMCG/6_Pets/PMAX_1').bound,false);
});
test('re-importing the same work order changes nothing; orphan returns to normal when the group comes back',()=>{
 const st=worked(),same=C.diffReimport(st,C.parseSheets(cells));assert.deepEqual(same.next.creatives,st.creatives);assert.equal(same.report.unchanged,36);
 const once=C.diffReimport(st,C.parseSheets(revised())).next,again=C.diffReimport(once,C.parseSheets(revised()));assert.equal(again.report.removed.length,0);assert.equal(again.next.creatives.length,37);
 const back=C.diffReimport(once,C.parseSheets(cells));assert.equal(back.next.creatives.find(x=>x.id==='FMCG/6_Pets/PMAX_6').orphan,undefined);assert.equal(back.next.creatives.length,37);// F&B PMAX_7 now orphan
 assert.equal(back.next.creatives.find(x=>x.id==='FMCG/1_F&B/PMAX_7').orphan,true);
});
test('manual groups: M-numbering never collides, survive re-import, duplicate carries images and layout',()=>{
 let st=worked(),r=C.addCreative(st,'EL/3C');assert.equal(r.id,'EL/3C/PMAX_M1');let m=r.next.creatives.at(-1);assert.equal(m.manual,true);assert.deepEqual(m.products.map(p=>p.slot),['A','B','C']);assert.equal(Object.keys(m.variants).length,4);
 r=C.addCreative(r.next,'FMCG/5_Health','FMCG/5_Health/PMAX_1');assert.equal(r.id,'FMCG/5_Health/PMAX_M1');const src=r.next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1'),dup=r.next.creatives[r.next.creatives.indexOf(src)+1];
 assert.equal(dup.id,r.id);assert.deepEqual(dup.products.map(p=>p.binding),src.products.map(p=>p.binding));assert.deepEqual(Object.keys(dup.variants['1200x1200'].transforms),dup.products.map(p=>p.id));assert.notEqual(dup.products[0].id,src.products[0].id);assert.deepEqual(dup.variants['1200x628'].text,src.variants['1200x628'].text);
 assert.equal(C.addCreative(r.next,'FMCG/5_Health').id,'FMCG/5_Health/PMAX_M2');
 const after=C.diffReimport(r.next,C.parseSheets(revised()));assert.equal(after.next.creatives.filter(c=>c.manual).length,2);assert.equal(after.report.removed.length,1);
 assert.equal(new Set(after.next.creatives.flatMap(c=>C.SIZES.map(s=>C.safeFilename(c,s)))).size,after.next.creatives.length*4);
});
test('manual slots, delete group and acknowledge',()=>{
 let {next,id}=C.addCreative(worked(),'EL/3C');next=C.setManualSlot(next,id,'B',false);assert.deepEqual(next.creatives.at(-1).products.map(p=>p.slot),['A','C']);next=C.setManualSlot(next,id,'B',true);assert.deepEqual(next.creatives.at(-1).products.map(p=>p.slot),['A','B','C']);
 assert.throws(()=>C.setManualSlot(next,'FMCG/5_Health/PMAX_1','A',false),/手動新增/);next=C.setManualSlot(C.setManualSlot(next,id,'A',false),id,'B',false);assert.throws(()=>C.setManualSlot(next,id,'C',false),/至少/);
 const less=C.removeCreative(next,'FMCG/5_Health/PMAX_1');assert.equal(less.creatives.length,36);assert.throws(()=>C.removeCreative(less,'nope'),/找不到/);assert.throws(()=>C.removeCreative({creatives:[{id:'x'}]},'x'),/至少/);
 const flagged=C.diffReimport(worked(),C.parseSheets(revised())).next,ok=C.acknowledgeProduct(flagged,'FMCG/5_Health/PMAX_1',flagged.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1').products[0].id);assert.equal(ok.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1').products[0].needsReview,undefined);assert.equal(ok.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1').products[1].needsReview,true);
});

// ── phase E ──
const templates=Object.fromEntries(C.SIZES.map(s=>[s,JSON.parse(read(`templates/PMAX_${s}.json`))]));
const shift=(w,sheet,at,insert)=>{const c=w[sheet],out={};for(const [k,v] of Object.entries(c)){const col=k[0],r=Number(k.slice(1));if(r<at)out[k]=v;else if(insert)out[col+(r+4)]=v;else if(r>=at+4)out[col+(r-4)]=v;}if(insert){['1200 X 1200','1200 X 628','960 x 1200','600*400'].forEach((s,i)=>{out['D'+(at+i)]=s;out['E'+(at+i)]='NEW';});out['F'+at]='主標(8字): 全新插入組\n副標(7字): 新副標';out['H'+at]='全新商品甲';out['H'+(at+1)]='全新商品乙';}w[sheet]=out;return w;};
test('a group inserted in the middle: later groups keep images and layout under their new numbers',()=>{
 const st=worked(),H='2026 Q4_FMCG_Health',w=shift(structuredClone(cells),H,15,true),{next,report}=C.diffReimport(st,C.parseSheets(w));
 assert.deepEqual(report.added.map(x=>x.id),['FMCG/5_Health/PMAX_1']);assert.equal(report.moved.length,6);assert.deepEqual(report.moved[0],{from:'FMCG/5_Health/PMAX_1',to:'FMCG/5_Health/PMAX_2',main:'年末保健享好康'});
 assert.equal(report.productChanged.length,0);assert.equal(report.removed.length,0);assert.equal(next.creatives.length,37);
 const was=st.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1'),now=next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_2');
 assert.deepEqual(now.products.map(p=>p.binding),was.products.map(p=>p.binding));assert(now.products.every(p=>!p.needsReview));assert.equal(now.index,2);assert.equal(now.products[0].id,'FMCG/5_Health/PMAX_2/H19');
 assert.deepEqual(Object.keys(now.variants['1200x1200'].transforms),now.products.map(p=>p.id));assert.deepEqual(now.variants['1200x628'].text,was.variants['1200x628'].text);
 assert.equal(next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1').copy.main,'全新插入組');assert.equal(new Set(next.creatives.map(c=>c.id)).size,37);
});
test('a group deleted in the middle: followers move up, the deleted one is kept as an orphan with an M-number',()=>{
 const st=worked(),H='2026 Q4_FMCG_Health',w=shift(structuredClone(cells),H,19,false),{next,report}=C.diffReimport(st,C.parseSheets(w));
 assert.equal(report.moved.length,4);assert.deepEqual(report.removed.map(x=>x.id),['FMCG/5_Health/PMAX_2']);assert.equal(report.added.length,0);assert.equal(report.productChanged.length,0);
 const orphan=next.creatives.find(x=>x.orphan);assert.equal(orphan.id,'FMCG/5_Health/PMAX_M1');assert.equal(orphan.copy.main,'保健旗艦安心選購');assert.equal(next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_2').copy.main,'工具內手改');assert.match(next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_2').sourceCopy,/熱門保健一站購足/);// old PMAX_3 moved up with its tool edit
 assert.equal(next.creatives.length,36);assert.equal(new Set(next.creatives.map(c=>c.id)).size,36);assert.deepEqual(next.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1').products.map(p=>p.binding),st.creatives.find(x=>x.id==='FMCG/5_Health/PMAX_1').products.map(p=>p.binding));
 assert.equal(new Set(next.creatives.flatMap(c=>C.SIZES.map(s=>C.safeFilename(c,s)))).size,144);
});
test('copy length counts characters without spaces; over-limit only warns',()=>{
 assert.equal(C.copyLength('吃貨會員強力募集'),8);assert.equal(C.copyLength(' 母嬰天天 超便宜 '),7);assert.equal(C.copyLength('入會領券折$50'),6.5);assert.equal(C.copyLength('低溫配送$799免運'),8);assert.deepEqual(C.copyWarnings({main:'低溫配送$799免運',sub:'月月領$50加菜金'}),[]);assert.equal(C.copyLength(null),0);
 assert.deepEqual(C.copyWarnings({main:'吃貨會員強力募集',sub:'下單登記賺蝦幣'}),[]);assert.deepEqual(C.copyWarnings({main:'保健囤貨就趁現在啦',sub:'消費再享蝦幣回饋'}),['主標超過 8 字（目前 9 字）','副標超過 7 字（目前 8 字）']);
 const over=C.parseSheets(cells).filter(c=>C.copyWarnings(c.copy).length);assert(over.length>0);// the shipped work order already contains over-limit copy
});
test('apply across sizes: shadow of one product, LOGO, layer + rotation; position and size untouched',()=>{
 const st=worked(),id='FMCG/5_Health/PMAX_1',c=st.creatives.find(x=>x.id===id),[a,b]=c.products;
 for(const s of C.SIZES.slice(0,3)){const p=templates[s].layers['P_範圍'];c.products.forEach((q,i)=>{c.variants[s].transforms[q.id]={x:p.centerX,y:p.centerY,w:100,h:100,rotation:0,z:i,shadow:{mode:'smart',lengthPercent:40},locks:{}};});}
 c.variants['1200x1200'].transforms[a.id].shadow={mode:'ground',lengthPercent:60,enabled:true};
 let r=C.applyAcross(st,id,'1200x1200','shadow',templates,a.id);assert.deepEqual(r.applied,['1200x628','960x1200']);const v=r.next.creatives.find(x=>x.id===id).variants;
 assert.deepEqual(v['1200x628'].transforms[a.id].shadow,{mode:'ground',lengthPercent:60,enabled:true});assert.equal(v['1200x628'].transforms[a.id].locks.shadow,true);assert.deepEqual(v['1200x628'].transforms[b.id].shadow,{mode:'smart',lengthPercent:40});assert.equal(v['1200x628'].transforms[a.id].x,templates['1200x628'].layers['P_範圍'].centerX);
 c.variants['960x1200'].logo='白';r=C.applyAcross(st,id,'960x1200','logo',templates);assert.deepEqual(r.applied,['1200x1200','1200x628','600x400']);assert(Object.values(r.next.creatives.find(x=>x.id===id).variants).every(x=>x.logo==='白'));
 Object.assign(c.variants['1200x1200'].transforms[a.id],{z:5,rotation:20});r=C.applyAcross(st,id,'1200x1200','layer',templates);const t=r.next.creatives.find(x=>x.id===id).variants['960x1200'].transforms[a.id];assert.equal(t.z,5);assert.equal(t.rotation,20);assert.equal(t.locks.z,true);assert.equal(t.w,100);assert.deepEqual(r.skipped,[]);
 // rotation that would leave P is skipped, layer still applied
 const p=templates['1200x628'].layers['P_範圍'];Object.assign(c.variants['1200x628'].transforms[a.id],{w:p.width-2,h:p.height-2});r=C.applyAcross(st,id,'1200x1200','layer',templates);const t2=r.next.creatives.find(x=>x.id===id).variants['1200x628'].transforms[a.id];assert.equal(t2.rotation,0);assert.equal(t2.z,5);assert.equal(r.skipped.length,1);assert.match(r.skipped[0],/1200x628 H15 旋轉後會超出/);
 assert.throws(()=>C.applyAcross(st,id,'600x400','shadow',templates,a.id),/600×400/);assert.equal(st.creatives.find(x=>x.id===id).variants['1200x628'].logo,'auto');
});

// ── F2 white-background cut-out ──
const picture=(w,h,paint)=>{const d=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const [r,g,b,a=255]=paint(x,y),i=(y*w+x)*4;d[i]=r;d[i+1]=g;d[i+2]=b;d[i+3]=a;}return d;};
const boxOnWhite=picture(40,30,(x,y)=>x>=10&&x<30&&y>=8&&y<24?(x>=18&&x<22&&y>=14&&y<18?[255,255,255]:[30,90,160]):[250,251,249]);
test('white backdrop is detected; cut-outs, coloured backdrops and full-bleed photos are not',()=>{
 assert.equal(C.detectWhiteBackground(boxOnWhite,40,30),true);
 assert.equal(C.detectWhiteBackground(picture(40,30,()=>[255,214,89]),40,30),false);
 assert.equal(C.detectWhiteBackground(picture(40,30,(x,y)=>x>=10&&x<30?[30,90,160]:[0,0,0,0]),40,30),false);
 assert.equal(C.detectWhiteBackground(picture(40,30,(x)=>x<20?[255,255,255]:[40,40,40]),40,30),false);
});
test('cut-out removes only the backdrop connected to the border, keeps enclosed white, reports tight bounds',()=>{
 const r=C.removeWhiteBackground(boxOnWhite,40,30),a=(x,y)=>r.data[(y*40+x)*4+3];
 assert.equal(a(0,0),0);assert.equal(a(39,29),0);assert.equal(a(9,15),0);assert.equal(a(15,10),255);assert.equal(a(19,15),255);// white label inside the product stays
 assert.deepEqual(r.bounds,{x:10,y:8,width:20,height:16});assert(Math.abs(r.removed-(1200-320)/1200)<1e-9);assert.equal(boxOnWhite[3],255);// source untouched
 assert.equal(C.removeWhiteBackground(picture(10,10,()=>[255,255,255]),10,10).bounds,null);
});
test('light halo pixels next to the removed backdrop are faded; a pale but coloured product is kept',()=>{
 const halo=picture(20,20,(x,y)=>x>=6&&x<14&&y>=6&&y<14?((x===6||x===13||y===6||y===13)?[240,240,240]:[20,20,20]):[255,255,255]),r=C.removeWhiteBackground(halo,20,20);
 const a=(x,y)=>r.data[(y*20+x)*4+3];assert(a(6,10)>0&&a(6,10)<255);assert.equal(a(10,10),255);
 const pale=picture(20,20,(x,y)=>x>=4&&x<16&&y>=4&&y<16?[250,235,200]:[255,255,255]);assert.deepEqual(C.removeWhiteBackground(pale,20,20).bounds,{x:4,y:4,width:12,height:12});
 // an off-white product (246) on a pure white backdrop keeps its body; only the exact backdrop colour is removed
 const bottle=picture(30,30,(x,y)=>x>=8&&x<22&&y>=5&&y<27?[246,246,247]:[255,255,254]),rb=C.removeWhiteBackground(bottle,30,30);assert.deepEqual(rb.bounds,{x:8,y:5,width:14,height:22});assert.equal(rb.data[(15*30+15)*4+3],255);assert.equal(C.detectWhiteBackground(bottle,30,30),true);
});
test('setting or restoring a cut-out resets untouched shadows only for products that use the image',()=>{
 const {st,a,b}=project(),c=st.creatives[0],[pa,pb]=c.products;for(const s of C.SIZES.slice(0,3)){c.variants[s].transforms[pa.id]={x:1,y:1,w:5,h:5,rotation:0,shadow:{enabled:false},locks:{}};c.variants[s].transforms[pb.id]={x:1,y:1,w:5,h:5,rotation:0,shadow:{enabled:false},locks:{shadow:true}};}
 let r=C.setCutouts(st,new Map([[C.assetKey(a),{hash:'e'.repeat(64),bytes:9}],[C.assetKey(b),{hash:'f'.repeat(64),bytes:8}]]));assert.deepEqual(r.creatives,[st.creatives[0].id,st.creatives[1].id]);
 const n=r.next.creatives[0];assert.equal(n.variants['1200x628'].transforms[pa.id].shadow,undefined);assert.deepEqual(n.variants['1200x628'].transforms[pb.id].shadow,{enabled:false});// hand-set shadow kept
 const na=r.next.extraAssets.find(x=>x.hash===a.hash);assert.deepEqual(na.cutout,{hash:'e'.repeat(64),bytes:9});assert.equal(C.imageHash(na),'e'.repeat(64));assert.equal(C.imageHash(a),a.hash);assert.equal(st.extraAssets[0].cutout,undefined);
 r=C.setCutouts(r.next,new Map([[C.assetKey(a),null]]));assert.equal(r.next.extraAssets.find(x=>x.hash===a.hash).cutout,undefined);assert(r.next.extraAssets.find(x=>x.hash===b.hash).cutout);
 assert.deepEqual(C.saveView(r.next).extraAssets.map(x=>!!x.cutout),[false,true]);
});

// ── F3 simple-mode edits ──
const laid=()=>{const st=worked(),id='FMCG/5_Health/PMAX_1',c=st.creatives.find(x=>x.id===id);for(const s of C.SIZES.slice(0,3))c.products.forEach((q,i)=>{c.variants[s].transforms[q.id]={x:10*i,y:5,w:100,h:100,rotation:i,z:i,shadow:{enabled:true,mode:'smart',lightAngle:0,lengthPercent:40},locks:{position:true,scale:true,rotation:true}};});return {st,id,c};};
test('swap place: the two products trade standing places and return to automatic positions; sizes kept',()=>{
 const {st,id,c}=laid(),[a,b,cc]=c.products,next=C.swapPlace(st,id,a.id,'B'),n=next.creatives.find(x=>x.id===id);
 assert.deepEqual(n.products.map(C.placeOf),['B','A','C']);for(const s of C.SIZES.slice(0,3)){assert.equal(n.variants[s].transforms[a.id].locks.position,false);assert.equal(n.variants[s].transforms[b.id].locks.position,false);assert.equal(n.variants[s].transforms[cc.id].locks.position,true);assert.equal(n.variants[s].transforms[a.id].locks.scale,true);assert.equal(n.variants[s].transforms[a.id].z,undefined);}
 assert.deepEqual(c.products.map(C.placeOf),['A','B','C']);assert.deepEqual(C.swapPlace(next,id,a.id,'B'),next);assert.throws(()=>C.swapPlace(st,id,a.id,'Z'),/站位/);
 // identity for the work order is still the slot, so a revised work order keeps following slots, not places
 assert.deepEqual(n.products.map(p=>p.slot),['A','B','C']);assert.deepEqual(C.diffReimport(next,C.parseSheets(cells)).next.creatives.find(x=>x.id===id).products.map(C.placeOf),['B','A','C']);
});
test('grade from the card: manual + confirmed, size override released; null returns to automatic',()=>{
 const {st,id,c}=laid(),a=c.products[0];let n=C.setGrade(st,id,a.id,'large'),p=n.creatives.find(x=>x.id===id).products[0];assert.equal(p.manualGrade,'large');assert.equal(p.gradeConfirmed,true);assert.equal(n.creatives.find(x=>x.id===id).variants['1200x628'].transforms[a.id].locks.scale,false);assert.equal(n.creatives.find(x=>x.id===id).variants['1200x628'].transforms[a.id].locks.position,true);
 n=C.setGrade(n,id,a.id,null);p=n.creatives.find(x=>x.id===id).products[0];assert.equal(p.manualGrade,null);assert.equal(p.gradeConfirmed,undefined);assert.throws(()=>C.setGrade(st,id,a.id,'huge'),/等級/);
 assert.equal(C.confirmGrade(st,id,a.id).creatives.find(x=>x.id===id).products[0].gradeConfirmed,true);assert.equal(a.gradeConfirmed,undefined);
});
test('bind a new image: place and position stay, size and untouched shadow follow the new image, review flag cleared',()=>{
 const {st,id,c}=laid(),[a,b]=c.products;a.needsReview=true;a.manualGrade='small';c.variants['1200x628'].transforms[b.id].locks.shadow=true;
 let n=C.bindAsset(st,id,a.id,{hash:'9'.repeat(64),path:'uploads/new.png',name:'new.png'}),p=n.creatives.find(x=>x.id===id).products[0],t=n.creatives.find(x=>x.id===id).variants['1200x628'].transforms;
 assert.deepEqual(p.binding,{hash:'9'.repeat(64),path:'uploads/new.png'});assert.equal(p.needsReview,undefined);assert.equal(p.manualGrade,null);assert.equal(t[a.id].locks.scale,false);assert.equal(t[a.id].locks.position,true);assert.equal(t[a.id].shadow,undefined);
 n=C.bindAsset(st,id,b.id,{hash:'8'.repeat(64),path:'uploads/b.png'});assert(n.creatives.find(x=>x.id===id).variants['1200x628'].transforms[b.id].shadow);// hand-set shadow kept
 n=C.bindAsset(st,id,a.id,null);assert.equal(n.creatives.find(x=>x.id===id).products[0].binding,null);assert(n.creatives.find(x=>x.id===id).variants['1200x628'].transforms[a.id]);
});
test('scene light/length/style apply to every product in the three sizes; mixed values read as null',()=>{
 const {st,id,c}=laid();assert.deepEqual(C.sceneShadow(c,'1200x628'),{light:-135,length:40,style:'smart'});// untouched shadows read as the default: upper right
 for(const s of C.SIZES.slice(0,3))for(const t of Object.values(c.variants[s].transforms))t.locks.shadow=true;assert.deepEqual(C.sceneShadow(c,'1200x628'),{light:0,length:40,style:'smart'});
 let r=C.applyScene(st,id,{lightAngle:-120});assert.equal(r.count,9);let n=r.next.creatives.find(x=>x.id===id);for(const s of C.SIZES.slice(0,3))for(const t of Object.values(n.variants[s].transforms)){assert.equal(t.shadow.lightAngle,-120);assert.equal(t.shadow.lengthPercent,40);assert.equal(t.locks.shadow,true);}
 n=C.applyScene(r.next,id,{enabled:false}).next.creatives.find(x=>x.id===id);assert.equal(C.sceneShadow(n,'960x1200').style,'off');n=C.applyScene(r.next,id,{enabled:true,mode:'ground'}).next.creatives.find(x=>x.id===id);assert.equal(C.sceneShadow(n,'960x1200').style,'ground');
 c.variants['1200x628'].transforms[c.products[0].id].shadow.lengthPercent=60;assert.equal(C.sceneShadow(c,'1200x628').length,null);assert.equal(C.sceneShadow(c,'600x400'),null);assert.equal(C.applyScene(st,'FMCG/5_Health/PMAX_2',{lightAngle:0}).count,0);
});
test('reset layout drops position/size/rotation overrides but keeps hand-set shadows',()=>{
 const {st,id,c}=laid();c.variants['1200x1200'].transforms[c.products[0].id].locks.shadow=true;const n=C.resetLayout(st,id).creatives.find(x=>x.id===id);assert.deepEqual(n.variants['1200x1200'].transforms[c.products[0].id].locks,{shadow:true});assert.deepEqual(n.variants['960x1200'].transforms[c.products[1].id].locks,{shadow:undefined});assert.equal(n.variants['960x1200'].transforms[c.products[1].id].z,undefined);assert.equal(c.variants['960x1200'].transforms[c.products[1].id].locks.position,true);
});

// ── F5 import confirmation ──
const up=(path)=>({hash:String(Math.abs([...path].reduce((h,c)=>(h*31+c.charCodeAt(0))|0,7))).padStart(64,'0'),path:'uploads/'+path,name:path.split('/').pop(),custom:true,bytes:1});
const healthPool=()=>['A/亞尼活力螯合鋅_頁面RWD.webp','A/大醫生技圓酵母穀胱甘肽膠囊.png','A/燕窩酸.jpg','B/【白蘭氏】保捷三合一EX膠原膠囊.webp','B/大研生醫 葉黃素.png','B/達摩本草 專利山苦瓜胜肽.png','C/x1.png','C/x2.png','散圖.png'].map(p=>up('Q4 FMCG Banner-PMAX/'+p));
test('name score: how much of the file name appears in the product title',()=>{
 assert.equal(C.matchScore('【好好生醫】燕窩酸益生菌 白晝光 3盒組','燕窩酸.jpg'),1);assert.equal(C.matchScore('大醫生技圓酵母穀胱甘肽膠囊[3入囤貨組]另添神經醯胺','大醫生技圓酵母穀胱甘肽膠囊.png'),1);
 const zinc=C.matchScore('專利95%高吸收【亞尼活力甘胺酸螯合鋅錠】(90粒/瓶)','亞尼活力螯合鋅_頁面RWD.webp');assert(zinc>.3&&zinc<.7);assert.equal(C.matchScore('pidan貓砂 三合一活性碳','燕窩酸.jpg'),0);assert.equal(C.matchScore('','a.png'),0);
});
test('suggestions: real Health A/B names pair correctly inside the hinted folder; nothing is bound',()=>{
 const st=C.initialState(C.parseSheets(cells),'p'),pool=healthPool(),h1=st.creatives.find(c=>c.id==='FMCG/5_Health/PMAX_1'),r=C.suggestBindings(h1,pool);
 assert.equal(r.narrowed,true);assert.equal(r.candidates.length,3);const names=h1.products.map(p=>r.suggestions.get(p.id).asset.name);assert.deepEqual(names,['燕窩酸.jpg','亞尼活力螯合鋅_頁面RWD.webp','大醫生技圓酵母穀胱甘肽膠囊.png']);
 assert.deepEqual(h1.products.map(p=>r.suggestions.get(p.id).confidence),['high','low','high']);assert(h1.products.every(p=>!p.binding));
 const h2=C.suggestBindings(st.creatives.find(c=>c.id==='FMCG/5_Health/PMAX_2'),pool);assert.deepEqual([...h2.suggestions.values()].map(x=>x.asset.name),['大研生醫 葉黃素.png','達摩本草 專利山苦瓜胜肽.png','【白蘭氏】保捷三合一EX膠原膠囊.webp']);
});
test('suggestions: unrelated names in a matching-size folder are paired by elimination and marked low; otherwise left open',()=>{
 const st=C.initialState(C.parseSheets(cells),'p'),pool=healthPool(),h3=st.creatives.find(c=>c.id==='FMCG/5_Health/PMAX_3'),r=C.suggestBindings(h3,pool);
 assert.deepEqual([...r.suggestions.values()].map(x=>x.asset),[null,null,null]);// folder C has 2 images for 3 products → no guess
 const pool3=[...pool,up('Q4 FMCG Banner-PMAX/C/x3.png')],r3=C.suggestBindings(h3,pool3);assert.deepEqual([...r3.suggestions.values()].map(x=>[x.asset.name,x.confidence]),[['x1.png','low'],['x2.png','low'],['x3.png','low']]);
 // no folder hint (URL in column J): only strong name matches are suggested
 const fb=st.creatives.find(c=>c.id==='FMCG/1_F&B/PMAX_1'),rf=C.suggestBindings(fb,pool);assert.equal(rf.narrowed,false);assert([...rf.suggestions.values()].every(x=>x.asset===null));
 const already=C.clone(h3);already.products[0].binding={hash:'x',path:'y'};assert.equal(C.suggestBindings(already,pool3).suggestions.size,2);
});
test('bindMany / confirmGrades / setCopies apply the confirmed choices in one state',()=>{
 const st=C.initialState(C.parseSheets(cells),'p'),pool=healthPool();st.extraAssets=pool;const h1=st.creatives.find(c=>c.id==='FMCG/5_Health/PMAX_1'),sg=C.suggestBindings(h1,pool).suggestions;
 const {next,creatives}=C.bindMany(st,new Map([[h1.products[0].id,sg.get(h1.products[0].id).asset],[h1.products[1].id,null]]));assert.deepEqual(creatives,[h1.id]);const n1=next.creatives.find(c=>c.id===h1.id);assert.equal(n1.products[0].binding.path,'uploads/Q4 FMCG Banner-PMAX/A/燕窩酸.jpg');assert.equal(n1.products[1].binding,null);assert.equal(h1.products[0].binding,null);
 const g=C.confirmGrades(next,new Map([[h1.products[0].id,{grade:'small',auto:'medium'}],[h1.products[1].id,{grade:'medium',auto:'medium'}]]));const n2=g.next.creatives.find(c=>c.id===h1.id);assert.equal(n2.products[0].manualGrade,'small');assert.equal(n2.products[0].gradeConfirmed,true);assert.equal(n2.products[1].manualGrade,null);assert.equal(n2.products[1].gradeConfirmed,true);assert.equal(n2.products[2].gradeConfirmed,undefined);assert.deepEqual(g.creatives,[h1.id]);
 const c=C.setCopies(st,new Map([[h1.id,{main:'短主標',sub:'短副標'}]]));assert.deepEqual(c.creatives.find(x=>x.id===h1.id).copy,{main:'短主標',sub:'短副標'});assert.equal(h1.copy.main,'年末保健享好康');
});

// ── built-in palette table (2026-12-15) ──
test('every background category has a complete palette; new projects start with all 22 confirmed',()=>{
 assert.deepEqual(Object.keys(C.PALETTES).sort(),[...categories].sort());for(const v of Object.values(C.PALETTES))for(const k of ['main','sub','date','bg'])assert.match(v[k],/^#[0-9a-f]{6}$/);assert.deepEqual(Object.entries(C.PALETTES).filter(([,v])=>v.text600==='sub').map(([k])=>k).sort(),['EL/M&G','FMCG/1_F&B','FMCG/2_Baby & Kids','FMCG/3_TKB','Lifestyle/Books & Magazine','Lifestyle/Life & Entertainment','Lifestyle/Motors']);assert(Object.values(C.PALETTES).every(v=>v.text600==='main'||v.text600==='sub'));
 assert.deepEqual(C.PALETTES['FMCG/5_Health'],{main:'#e64284',sub:'#2673dd',date:'#ffffff',bg:'#ffd659',text600:'main'});assert.deepEqual(C.PALETTES["Fashion/Men's Apparel"],{main:'#002b5e',sub:'#fbf097',date:'#ffffff',bg:'#1794f3',text600:'main'});assert.equal(C.PALETTES['Lifestyle/Life & Entertainment'].bg,'#beaf9b');
 const st=C.initialState(C.parseSheets(cells),'p');assert.equal(Object.keys(st.palettes).length,22);st.palettes['EL/3C'].main='#000000';assert.equal(C.PALETTES['EL/3C'].main,'#516379');
});
test('older projects receive missing categories; colours the user set are never overwritten',()=>{
 const st={palettes:{'Fashion/Watches':{main:'#1f69c3',sub:'#ffffff',bg:'#aabdd5'},'EL/3C':{main:'#123456',sub:'#654321'}}};assert.equal(C.fillPalettes(st),20);
 assert.deepEqual(st.palettes['Fashion/Watches'],{main:'#1f69c3',sub:'#ffffff',bg:'#aabdd5',date:'#ffffff',text600:'main'});assert.deepEqual(st.palettes['EL/3C'],{main:'#123456',sub:'#654321'});assert.equal(st.palettes['FMCG/1_F&B'].main,'#ffe7a6');assert.equal(C.fillPalettes(st),0);
});

// ── depth order and cross-size linking ──
test('draw order follows the ground line automatically; a hand-set order wins once any product is stepped',()=>{
 const tr={a:{x:0,y:100,w:10,h:100,z:2,locks:{}},b:{x:0,y:40,w:10,h:100,z:0,locks:{}},c:{x:0,y:80,w:10,h:100,z:1,locks:{}}};assert.deepEqual(C.depthOrder(tr),['b','c','a']);
 tr.b.y=400;assert.deepEqual(C.depthOrder(tr),['c','a','b']);// dragged to the front → drawn last, whatever z says
 const st={creatives:[{id:'g',variants:{'1200x628':{transforms:tr}}}]},n=C.stepDepth(st,'g','1200x628','b',-1),v=n.creatives[0].variants['1200x628'].transforms;assert.deepEqual(C.depthOrder(v),['c','b','a']);assert(Object.values(v).every(t=>t.locks.z));
 v.b.y=0;assert.deepEqual(C.depthOrder(v),['c','b','a']);// manual order no longer follows position
 assert.deepEqual(C.depthOrder(C.stepDepth(n,'g','1200x628','c',-1).creatives[0].variants['1200x628'].transforms),['c','b','a']);assert.equal(tr.b.locks.z,undefined);
});
test('solver output is drawn back to front by distance in every size',()=>{for(const s of C.SIZES.slice(0,3)){const r=C.solve(templates[s],['A','B','C'].map((k,i)=>({id:'p'+i,slot:k,grade:'medium',meta:{width:100,height:120}})),C.DEFAULT_PROFILE);assert.equal(C.depthOrder(r.transforms)[0],'p1');}});
test('linking carries relative position, the same proportional size change and rotation; each size stays inside its own P',()=>{
 const st=worked(),id='FMCG/5_Health/PMAX_1',c=st.creatives.find(x=>x.id===id),info={aspect:.8,grade:'medium'},ps=c.products.map(p=>({...p,grade:'medium',meta:{width:80,height:100}}));
 for(const s of C.SIZES.slice(0,3))c.variants[s].transforms=C.solve(templates[s],ps,st.profiles[s],{},c.category).transforms;const pid=c.products[0].id,before=C.clone(c.variants),src0=C.clone(c.variants['1200x1200'].transforms[pid]);
 // in the square: move to 60% across / 85% down, shrink to 70%, rotate 12°
 const sq=C.sceneOf(templates['1200x1200'],st.profiles['1200x1200']),g={x:sq.p.x+sq.p.width*.6,y:sq.p.y+sq.p.height*.85},core=C.placeAt(sq,info.aspect,g,Math.sqrt(src0.w*src0.h)*.7,12);
 Object.assign(c.variants['1200x1200'].transforms[pid],{x:core.x,y:core.y,w:core.w,h:core.h,rotation:12,locks:{position:true,scale:true,rotation:true}});
 assert.deepEqual(C.linkTransform(st,id,'1200x1200',pid,templates,info,src0),['1200x628','960x1200']);
 for(const s of ['1200x628','960x1200']){const sc=C.sceneOf(templates[s],st.profiles[s]),t=c.variants[s].transforms[pid],gg=C.groundOf(t),was=before[s].transforms[pid];assert(Math.abs((gg.x-sc.p.x)/sc.p.width-.6)<.03,s);assert(Math.abs((gg.y-sc.p.y)/sc.p.height-.85)<.05,s);assert.equal(t.rotation,12);assert(C.within(t,sc.p,1e-3));assert(Math.abs(t.w/t.h-.8)<1e-9);assert.deepEqual(t.locks,{position:true,scale:true,rotation:true});
  assert(Math.abs(t.w/was.w-.7)<1e-6,s);// shrinks by the same proportion as the source did, from its own size
  assert.deepEqual(c.variants[s].transforms[c.products[1].id],before[s].transforms[c.products[1].id]);}
 assert.deepEqual(c.variants['600x400'],before['600x400']);assert.deepEqual(C.linkTransform(st,id,'600x400',pid,templates,info,src0),[]);
 // without a "before", the destination keeps its current size and only moves
 const w0=c.variants['960x1200'].transforms[pid].w;C.linkTransform(st,id,'1200x1200',pid,templates,info);assert(Math.abs(c.variants['960x1200'].transforms[pid].w-w0)<1e-6);
});

// ── 5% area rule on real outlines, and 相片框 ──
const grid=(n,fn)=>{const m=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)m[y*n+x]=fn((x+.5)/n,(y+.5)/n)?1:0;return m;};
test('overlap share is measured on the outlines: boxes vs. shapes with empty corners',()=>{
 const a={x:50,y:50,w:100,h:100},b={x:140,y:50,w:100,h:100};assert(Math.abs(C.overlapShare(a,b)-.10)<.01);assert.equal(C.overlapShare(a,{...b,x:200}),0);assert(Math.abs(C.overlapShare(a,{...b,w:50,h:50,x:110})-.3)<.02);// share of the SMALLER product
 const disc=grid(32,(u,v)=>(u-.5)**2+(v-.5)**2<.25),da={...a,mask:disc,n:32},db={...b,mask:disc,n:32};assert(C.overlapShare(da,db)<C.overlapShare(a,b)*.5);// two round products can stand closer than two boxes
 const hollow=grid(32,()=>false);hollow[0]=1;assert(C.overlapShare({...a,mask:hollow,n:32},b)<=1);
});
test('group layout keeps every pair within 5%, and round products end up closer (and larger) than boxes',()=>{
 const t=templates['1200x1200'],disc=Array.from(grid(32,(u,v)=>(u-.5)**2+(v-.5)**2<.25)),mk=mask=>['A','B','C'].map((k,i)=>({id:'p'+i,slot:k,grade:'medium',meta:{width:150,height:100,mask}}));
 const box=C.solve(t,mk(null),C.DEFAULT_PROFILE),round=C.solve(t,mk(disc),C.DEFAULT_PROFILE);assert(box.ok&&round.ok);assert(box.overlapShare<=.05+1e-9&&round.overlapShare<=.05+1e-9);assert(round.overlap>box.overlap);assert(round.factor>box.factor);
 for(const r of [box,round]){const ids=Object.keys(r.transforms);for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){const m=r===round?{mask:disc,n:32}:{};assert(C.overlapShare({...r.transforms[ids[i]],...m},{...r.transforms[ids[j]],...m})<=.05+1e-6);}}
});
test('相片框 default: un-cut-out photos in people categories only; product.frame overrides either way',()=>{
 const photo={hasAlpha:false,whiteBg:false},cut={hasAlpha:true,whiteBg:false},white={hasAlpha:false,whiteBg:true};
 assert.equal(C.isFramed({},'Fashion/Bags',photo),true);assert.equal(C.isFramed({},"Fashion/Women's Apparel",photo),true);assert.equal(C.isFramed({},'FMCG/2_Baby & Kids',photo),true);
 assert.equal(C.isFramed({},'Fashion/Bags',cut),false);assert.equal(C.isFramed({},'Fashion/Bags',white),true);/* a white-backdrop photo left un-cut is a photo card too */assert.equal(C.isFramed({},'FMCG/5_Health',photo),false);assert.equal(C.isFramed({},'EL/3C',photo),false);
 assert.equal(C.isFramed({frame:true},'EL/3C',cut),true);assert.equal(C.isFramed({frame:false},'Fashion/Bags',photo),false);
});
test('framed photos are tilted by default, count as full rectangles for the 5% rule, and the toggle releases a hand-set angle',()=>{
 const t=templates['1200x1200'],ps=['A','B','C'].map((k,i)=>({id:'p'+i,slot:k,grade:'medium',meta:{width:100,height:120,hasAlpha:false,whiteBg:false}}));
 const r=C.solve(t,ps,C.DEFAULT_PROFILE,{},'Fashion/Bags');assert(r.ok);assert.deepEqual(Object.values(r.transforms).map(x=>x.rotation),C.FRAME.tilt);assert(Object.values(r.transforms).every(x=>C.within(x,t.layers['P_範圍'],1e-3)));
 assert.deepEqual(Object.values(C.solve(t,ps,C.DEFAULT_PROFILE,{},'EL/3C').transforms).map(x=>x.rotation),[0,0,0]);
 const off=C.solve(t,ps.map(p=>({...p,frame:false})),C.DEFAULT_PROFILE,{},'Fashion/Bags');assert.deepEqual(Object.values(off.transforms).map(x=>x.rotation),[0,0,0]);
 const {st,id,c}=laid(),a=c.products[0],n=C.setFrame(st,id,a.id,true),p=n.creatives.find(x=>x.id===id);assert.equal(p.products[0].frame,true);assert.equal(p.variants['1200x628'].transforms[a.id].locks.rotation,false);assert.equal(p.variants['1200x628'].transforms[a.id].locks.position,true);assert.equal(a.frame,undefined);
});

// ── keep 10 px clear of the LOGO and the copy ──
test('keep-clear zones: LOGO and copy boxes grown by 10 px; date only when shown; overrides respected',()=>{
 const t=templates['1200x628'],z=C.keepOut(t),logo=z.find(x=>x.label==='LOGO'),L=t.layers['蝦皮購物_LOGO_直式_白'];assert.deepEqual([logo.x,logo.y,logo.width,logo.height],[L.x-10,L.y-10,L.width+20,L.height+20]);assert.deepEqual(z.map(x=>x.label).sort(),['LOGO','主標','副標','日期'].sort());
 assert(!C.keepOut(t,{},false).some(x=>x.label==='日期'));const moved=C.keepOut(t,{'主標':{x:500,y:100,w:100,h:40}}).find(x=>x.label==='主標');assert.deepEqual([moved.x,moved.y,moved.width,moved.height],[440,70,120,60]);
 assert.equal(C.zoneHit({x:L.centerX,y:L.centerY,w:20,h:20,rotation:0},z),'LOGO');assert.equal(C.zoneHit({x:L.x-30,y:L.centerY,w:38,h:20,rotation:0},z),null);assert.equal(C.zoneHit({x:L.x-30,y:L.centerY,w:42,h:20,rotation:0},z),'LOGO');// 9 px away is too close
 assert.equal(C.zoneHit({x:L.x-36,y:L.centerY,w:40,h:40,rotation:0},z),null);assert.equal(C.zoneHit({x:L.x-36,y:L.centerY,w:40,h:40,rotation:45},z),'LOGO');// rotated corners count
});
test('automatic layout never touches a zone: only the product under the LOGO is lowered, the others keep their size',()=>{
 for(const s of C.SIZES.slice(0,3)){const t=templates[s],zones=C.keepOut(t);for(const shape of [[.5,.5,.45],[.6,1.4,.4],[1,1,1],[.35,.35,.35]])for(const cat of ['FMCG/6_Pets','EL/3C',null]){const ps=['A','B','C'].map((k,i)=>({id:'p'+i,slot:k,grade:'medium',meta:{width:100*shape[i],height:100}})),r=C.solve(t,ps,C.DEFAULT_PROFILE,{},cat);assert(r.ok);for(const tr of Object.values(r.transforms))assert.equal(C.zoneHit(tr,zones),null,`${s} ${shape} ${cat}`);}}
 // 1200×628: P contains the LOGO corner, so a tall right-hand product is capped while the left one is not
 const t=templates['1200x628'],tall=['A','B','C'].map((k,i)=>({id:'p'+i,slot:k,grade:'medium',meta:{width:45,height:100}})),r=C.solve(t,tall,C.DEFAULT_PROFILE,{},'FMCG/6_Pets').transforms,logo=C.keepOut(t).find(z=>z.label==='LOGO');
 assert(r.p2.y-r.p2.h/2>=logo.y+logo.height-1e-6);assert(r.p0.h>r.p2.h*1.03);assert(r.p0.y-r.p0.h/2<logo.y+logo.height);// the left product may rise above the LOGO's lower edge because it is nowhere near it
});
test('profile.backLift (tutorial demo only) raises the back product; without it the layout is unchanged',async()=>{
 const C=await import('../src/core.mjs');const fs=await import('node:fs');const tpl=JSON.parse(fs.readFileSync(new URL('../templates/PMAX_1200x1200.json',import.meta.url)));
 const products=['A','B','C'].map(s=>({id:s,slot:s,grade:'medium',framed:false,meta:{width:500,height:400}}));
 const base=C.solve(tpl,products,C.DEFAULT_PROFILE,{},'EL/3C'),same=C.solve(tpl,products,{...C.DEFAULT_PROFILE},{},'EL/3C'),high=C.solve(tpl,products,{...C.DEFAULT_PROFILE,backLift:.5},{},'EL/3C');
 assert(base.ok&&high.ok);assert.deepEqual(base.transforms,same.transforms);const foot=t=>t.y+t.h/2;
 assert(foot(high.transforms.B)<foot(base.transforms.B)-100);assert(Math.abs(foot(high.transforms.A)-foot(base.transforms.A))<1);assert(high.overlapShare<=C.CLUSTER.overlapLimit+1e-6);
});
test('pairing is by product name first; the hinted folder and a 去背 folder only break ties',()=>{
 const A=(path)=>({hash:path,path,name:path.split('/').pop(),custom:true});
 const pool=[A('素材/switch 2_主機.png'),A('素材/switch 2_手把.png'),A('素材/Insta360 X6.png'),A('素材/去背_PNG/switch 2_主機.png'),A('素材/去背_PNG/switch 2_手把.png'),A('素材/去背_PNG/Insta360 X6.png'),A('素材/Q4/C/DHC 維他命C+B2.webp'),A('素材/Q4/C/穀胱甘肽.webp'),A('素材/Q4/C/超孅飲.jpg')];
 const c={hint:'C',products:[['A','switch 2_主機'],['B','switch 2_手把'],['C','Insta360 X6']].map(([slot,name])=>({id:slot,slot,name,binding:null}))};
 const r=C.suggestBindings(c,pool);for(const p of c.products){const sg=r.suggestions.get(p.id);assert.equal(sg.asset.path,'素材/去背_PNG/'+p.name+'.png');assert.equal(sg.confidence,'high');}
 /* same name inside the hinted folder wins over the 去背 copy */
 const pool2=[...pool,A('素材/Q4/C/Insta360 X6.png')];assert.equal(C.suggestBindings(c,pool2).suggestions.get('C').asset.path,'素材/Q4/C/Insta360 X6.png');
 /* nothing matches by name anywhere → the folder's three images are paired in order, low confidence */
 const d={hint:'C',products:[['A','甲乙丙丁'],['B','戊己庚辛'],['C','壬癸子丑']].map(([slot,name])=>({id:slot,slot,name,binding:null}))};const rd=C.suggestBindings(d,pool);for(const p of d.products){assert(rd.suggestions.get(p.id).asset.path.startsWith('素材/Q4/C/'));assert.equal(rd.suggestions.get(p.id).confidence,'low');}
});
test('pairing prefers the image whose whole name equals the product name over one that is only part of it',()=>{
 const A=(path)=>({hash:path,path,name:path.split('/').pop(),custom:true}),pool=[A('a/C/超孅飲.png'),A('z/飲后 超孅飲.png')];
 const c={hint:'',products:[{id:'A',slot:'A',name:'飲后 超孅飲',binding:null}]};assert.equal(C.suggestBindings(c,pool).suggestions.get('A').asset.path,'z/飲后 超孅飲.png');
});
