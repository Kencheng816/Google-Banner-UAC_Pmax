import {defaultShadow,shadowSettings,effectiveShadow} from './shadow-adapter.mjs';
export const SIZES=['1200x1200','1200x628','960x1200','600x400'];
// Legacy default mapping (v3.2 and earlier projects that stored no sheetMap).
export const SHEETS={'2026 Q4_FMCG_F&B':'FMCG/1_F&B','2026 Q4_FMCG_TKB_Baby & Kids':'FMCG/2_Baby & Kids','2026 Q4_FMCG_TKB':'FMCG/3_TKB','2026 Q4_FMCG_Beauty':'FMCG/4_Beauty','2026 Q4_FMCG_Health':'FMCG/5_Health','2026 Q4_FMCG_Pets':'FMCG/6_Pets'};
// 曝品 scene per size, as fractions of P_範圍 (ported from the SP HBN demo: horizon 74 / front 322 inside P 30–330).
// scale multiplies every product; intensity is how strongly far products shrink. Legacy fields (medium…gap) are ignored.
export const DEFAULT_PROFILE={scale:1,horizon:.147,front:.973,intensity:.76,inset:3,version:1};
export const GRADE_EXTENT={large:1.30,medium:1.03,small:.79};
export const profileOf=p=>({...DEFAULT_PROFILE,...p});
export const DEFAULT_RULES=[{keyword:'冰箱',grade:'large'},{keyword:'除濕機',grade:'medium'},{keyword:'烤箱',grade:'small'}];
// Category colours supplied by the designer on 2026-12-15: main title, subtitle, date text, the flat 600×400 background, and which of main/sub the 600×400 copy uses (text600).
export const PALETTES={'Lifestyle/Books & Magazine':{main:'#b98d6b',sub:'#e9863c',date:'#ffffff',bg:'#fff6ef',text600:'sub'},'Lifestyle/H&L':{main:'#fada79',sub:'#ffffff',date:'#ffffff',bg:'#a1a1a1',text600:'main'},'Lifestyle/H&L_Stationery':{main:'#ffffff',sub:'#faedd5',date:'#ffffff',bg:'#c6b69f',text600:'main'},'Lifestyle/Life & Entertainment':{main:'#ffffff',sub:'#faedd5',date:'#ffffff',bg:'#beaf9b',text600:'sub'},'Lifestyle/Motors':{main:'#ffffff',sub:'#91dcf7',date:'#ffffff',bg:'#6d8ba8',text600:'sub'},'Lifestyle/Sports & Outdoors':{main:'#a8c0fa',sub:'#ffffff',date:'#ffffff',bg:'#445bb6',text600:'main'},'Fashion/Accessories':{main:'#ce6917',sub:'#b07700',date:'#ffffff',bg:'#f2dc8d',text600:'main'},'Fashion/Bags':{main:'#531e0c',sub:'#d02d02',date:'#ffffff',bg:'#ffc6a6',text600:'main'},'Fashion/Men\'s Apparel':{main:'#002b5e',sub:'#fbf097',date:'#ffffff',bg:'#1794f3',text600:'main'},'Fashion/Shoes':{main:'#7b6545',sub:'#61422e',date:'#ffffff',bg:'#efdac3',text600:'main'},'Fashion/Watches':{main:'#1f69c3',sub:'#ffffff',date:'#ffffff',bg:'#aabdd5',text600:'main'},'Fashion/Women\'s Apparel':{main:'#b84a54',sub:'#ff3c4d',date:'#ffffff',bg:'#ffc8bf',text600:'main'},'EL/3C':{main:'#516379',sub:'#366093',date:'#ffffff',bg:'#c7d2df',text600:'main'},'EL/Game':{main:'#90feff',sub:'#fbff96',date:'#ffffff',bg:'#081857',text600:'main'},'EL/HE':{main:'#3c1f31',sub:'#85563d',date:'#ffffff',bg:'#ccc6c9',text600:'main'},'EL/M&G':{main:'#4f88f0',sub:'#2540b5',date:'#ffffff',bg:'#c0d7f2',text600:'sub'},'FMCG/1_F&B':{main:'#ffe7a6',sub:'#dc593b',date:'#ffffff',bg:'#ffb156',text600:'sub'},'FMCG/2_Baby & Kids':{main:'#ffffff',sub:'#f9752a',date:'#ffffff',bg:'#fdb9b5',text600:'sub'},'FMCG/3_TKB':{main:'#e56850',sub:'#d0011b',date:'#ffffff',bg:'#f9c1b6',text600:'sub'},'FMCG/4_Beauty':{main:'#007564',sub:'#2673dd',date:'#ffffff',bg:'#bae6ee',text600:'main'},'FMCG/5_Health':{main:'#e64284',sub:'#2673dd',date:'#ffffff',bg:'#ffd659',text600:'main'},'FMCG/6_Pets':{main:'#007564',sub:'#fffd43',date:'#ffffff',bg:'#93d186',text600:'main'}};
// Projects made before the table existed get the missing categories and fields; colours a user already set are kept.
export function fillPalettes(state){state.palettes??={};let added=0;for(const [k,v] of Object.entries(PALETTES)){const cur=state.palettes[k];if(!cur){state.palettes[k]={...v};added++;}else for(const f of ['date','bg','text600'])if(!cur[f]&&cur.main?.toLowerCase()===v.main&&cur.sub?.toLowerCase()===v.sub){cur[f]=v[f];}}return added;}
export const clone=x=>structuredClone(x);
export const normalize=x=>String(x??'').normalize('NFKC').trim().toLowerCase();
export const baseName=x=>String(x).split(/[\\/]/).pop();
export const gradeLabel={large:'大',medium:'中',small:'小'};
export function classify(filename,rules=DEFAULT_RULES,manual=null){const name=normalize(baseName(filename)).replace(/\.(png|jpe?g|webp|avif|gif)$/i,'');const matches=rules.filter(r=>normalize(r.keyword)&&name.includes(normalize(r.keyword)));const rank={small:1,medium:2,large:3};const auto=matches.length?matches.reduce((a,b)=>rank[b.grade]>rank[a.grade]?b:a).grade:'medium';return {auto,effective:manual??auto,matches:matches.map(r=>r.keyword)};}
export function parseCopy(text){const out={main:'',sub:''};for(const line of String(text??'').split(/\r?\n/)){const m=line.match(/^\s*(主標|副標)\s*(?:[（(][^）)]*[）)])?\s*[:：]\s*(.*?)\s*$/);if(m)out[m[1]==='主標'?'main':'sub']=m[2];}return out;}
// Work-order layout (shared by every sheet): header on row 14, one creative per 4 rows from row 15.
const HEADER_ROW=14,FIRST_ROW=15,MAX_GROUPS=250;
const sheetCell=(cells,col,row)=>String(cells?.[col+row]??'').trim();
const sizeKey=x=>String(x??'').toLowerCase().replace(/\s/g,'').replace(/[×*]/g,'x');
export const isWorkOrderSheet=cells=>!!cells&&sheetCell(cells,'D',HEADER_ROW).includes('尺寸')&&sheetCell(cells,'H',HEADER_ROW).includes('商品品名');
export function countGroups(cells){let g=0;while(g<MAX_GROUPS&&sizeKey(sheetCell(cells,'D',FIRST_ROW+g*4))===SIZES[0])g++;return g;}
// Every sheet whose header matches is a work-order sheet; summary sheets are skipped by header, not by name.
export function scanSheets(sheets){return Object.entries(sheets).filter(([,cells])=>isWorkOrderSheet(cells)).map(([name,cells])=>({name,groups:countGroups(cells)})).filter(s=>s.groups>0);}
export const categoriesFromCatalog=catalog=>[...new Set(catalog.filter(a=>a.name==='KV_BG.png'&&a.path.startsWith('assets/')).map(a=>a.path.split('/PMAX_')[0].slice(7)))];
const keyText=x=>normalize(x).replace(/[_\s]+/g,' ').trim();
const hasToken=(text,key)=>{if(!key)return false;let from=0;while(true){const i=text.indexOf(key,from);if(i<0)return false;const before=text[i-1],after=text[i+key.length];if(!/[a-z0-9]/.test(before??' ')&&!/[a-z0-9]/.test(after??' '))return true;from=i+1;}};
// Sheet name → assets/<group>/<category>. Whole-token keyword match; the group (FMCG/EL/…) narrows first,
// then the longest category name wins ("TKB_Baby & Kids" → Baby & Kids, not TKB). A tie is left unmatched.
export function matchCategory(sheetName,categories){const text=keyText(sheetName);let hits=categories.map(category=>{const [group,...rest]=category.split('/');return {category,group:keyText(group),key:keyText(rest.join('/').replace(/^\d+_/,''))};}).filter(c=>hasToken(text,c.key));const grouped=hits.filter(c=>hasToken(text,c.group));if(grouped.length)hits=grouped;if(!hits.length)return null;const longest=Math.max(...hits.map(c=>c.key.length)),top=hits.filter(c=>c.key.length===longest);return top.length===1?top[0].category:null;}
export function autoSheetMap(found,categories){const map={},used=new Set();for(const s of found){const c=matchCategory(s.name,categories);map[s.name]=c&&!used.has(c)?c:null;if(map[s.name])used.add(c);}return map;}
// mapping: {sheet name: category}. One category per sheet keeps creative ids and export paths unique.
export function parseSheets(sheets,mapping=SHEETS){const entries=Object.entries(mapping).filter(([,category])=>category);if(!entries.length)throw Error('沒有可匯入的工單分頁');if(new Set(entries.map(([,c])=>c)).size!==entries.length)throw Error('不同分頁不可對應同一個背景分類');const creatives=[];for(const [sheet,category] of entries){const cells=sheets[sheet];if(!cells)throw Error('缺少工單分頁：'+sheet);const get=(col,row)=>sheetCell(cells,col,row);if(!isWorkOrderSheet(cells))throw Error('表頭不符：'+sheet);const groups=countGroups(cells);if(!groups)throw Error('分頁沒有任何製作物：'+sheet);for(let g=0;g<groups;g++){const row=FIRST_ROW+g*4,id=category+'/PMAX_'+(g+1);const variants={};for(let k=0;k<4;k++){const s=sizeKey(get('D',row+k));if(s!==SIZES[k])throw Error(`${sheet} D${row+k}: 尺寸不符 ${s}`);variants[s]={originalName:get('E',row+k),dateText:'',note:'',dateRequired:false,transforms:{},text:{},logo:'auto',appliedVersion:0,calibrationStatus:'pending'};}const products=[];for(let k=0;k<3;k++){const name=get('H',row+k);if(name)products.push({id:id+'/H'+(row+k),cell:'H'+(row+k),name,url:get('I',row+k),hint:get('J',row+k)||get('J',row),slot:'ABC'[k],binding:null,manualGrade:null});}const copy=parseCopy(get('F',row));creatives.push({id,sheet,category,index:g+1,row,hint:get('J',row),copy,sourceCopy:get('F',row),products,variants});}}return creatives;}
export function initialState(creatives,uuid=globalThis.crypto.randomUUID()){return {schema:1,projectId:uuid,revision:0,creatives:clone(creatives),profiles:Object.fromEntries(SIZES.slice(0,3).map(s=>[s,{...DEFAULT_PROFILE}])),profileHistory:Object.fromEntries(SIZES.slice(0,3).map(s=>[s,[{...DEFAULT_PROFILE}]])),rules:clone(DEFAULT_RULES),dictionaryVersion:1,palettes:clone(PALETTES),extraAssets:[],name:'未命名專案',created:new Date().toISOString()};}
export function validProfile(raw){const p=profileOf(raw);return [p.scale,p.horizon,p.front,p.intensity,p.inset].every(Number.isFinite)&&p.scale>=.3&&p.scale<=2.5&&p.horizon>=0&&p.horizon<=.6&&p.front>=.6&&p.front<=1&&p.front-p.horizon>=.2&&p.intensity>=.1&&p.intensity<=1&&p.inset>=0&&p.inset<=150;}
export function aabb(t){const a=t.rotation*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));return {w:t.w*c+t.h*s,h:t.w*s+t.h*c};}
export function within(t,p,eps=1e-6){const b=aabb(t);return [t.x,t.y,t.w,t.h,t.rotation].every(Number.isFinite)&&t.w>0&&t.h>0&&t.x-b.w/2>=p.x-eps&&t.y-b.h/2>=p.y-eps&&t.x+b.w/2<=p.x+p.width+eps&&t.y+b.h/2<=p.y+p.height+eps;}
export function overlap(a,b){const x=aabb(a),y=aabb(b);return Math.max(0,Math.min(a.x+x.w/2,b.x+y.w/2)-Math.max(a.x-x.w/2,b.x-y.w/2))*Math.max(0,Math.min(a.y+x.h/2,b.y+y.h/2)-Math.max(a.y-x.h/2,b.y-y.h/2));}
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
// ── 曝品 composition. Geometry ported from the SP HBN demo (assets/engine.js): every product stands on a ground
// point; size = unit × grade extent × perspective(depth), where depth runs from the horizon (far, small) to the front
// edge (near, large). A product is shrunk, never cropped, until its rotated bounding box fits P_範圍.
export function sceneOf(template,profile){const p=template.layers['P_範圍'],q=profileOf(profile),inset=Math.min(q.inset,p.width/4,p.height/4);return {p,safe:{left:p.x+inset,top:p.y+inset,right:p.x+p.width-inset,bottom:p.y+p.height-inset},horizon:p.y+p.height*q.horizon,front:p.y+p.height*q.front,intensity:q.intensity,unit:148*Math.min(p.height/300,p.width/500)*q.scale,marginX:20*p.width/500,marginTop:43*p.height/300};}
export const depthAt=(scene,groundY)=>clamp((groundY-scene.horizon)/Math.max(1,scene.front-scene.horizon),0,1);
export const perspectiveAt=(depth,intensity)=>{const t=clamp(intensity,.1,1);return 1-.45*t+.53*t*clamp(depth,0,1);};
export const naturalArea=(scene,grade,groundY)=>scene.unit*(GRADE_EXTENT[grade]??GRADE_EXTENT.medium)*perspectiveAt(depthAt(scene,groundY),scene.intensity);
// ground = {x, y}: bottom-centre of the unrotated image. Returns a centre-based transform core {x,y,w,h,rotation,area}.
// Fitting prefers MOVING the product inward over shrinking it: near an edge, or when rotated, it slides until its
// (rotated) bounding box is inside P. It is only made smaller when P itself is too small, or when an upright
// product standing far back would poke out of the top (it must stay on its ground line).
export function placeAt(scene,aspect,ground,requestedArea,rotation=0){const s=scene.safe,W=s.right-s.left,H=s.bottom-s.top,ratio=Math.sqrt(clamp(aspect||.74,.24,4.4)),rad=rotation*Math.PI/180,co=Math.abs(Math.cos(rad)),si=Math.abs(Math.sin(rad)),perW=ratio*co+si/ratio,perH=ratio*si+co/ratio;
 let area=Math.max(0,Math.min(Number.isFinite(requestedArea)?Math.max(0,requestedArea):0,W/perW,H/perH));const gy=clamp(ground.y,s.top+scene.marginTop,s.bottom);
 // bottom edge of the bounding box: the ground line for an upright product; a tilted one is lifted so its lowest corner stays inside P
 area=Math.min(area,2*(gy-s.top)/(perH+1/ratio));let bottom;
 const w=area*ratio,h=area/ratio,bw=area*perW,bh=area*perH,x=bw>=W?(s.left+s.right)/2:clamp(ground.x,s.left+bw/2,s.right-bw/2);bottom=Math.min(s.bottom,gy+(bh-h)/2);return {x,y:bottom-bh/2,w,h,rotation,area};}
export const groundOf=t=>({x:t.x,y:t.y+t.h/2});
// Template anchors: bottom-centre of the 商品_A/B/C layer boxes (B stands at the back). With fewer than three
// products and no explicit place, they stand side by side at the front instead of leaving a hole.
export function anchorsFor(template,products){const l=template.layers,p=l['P_範圍'],at=k=>({x:l['商品_'+k].centerX,y:l['商品_'+k].y+l['商品_'+k].height}),all={A:at('A'),B:at('B'),C:at('C')},frontY=Math.max(all.A.y,all.C.y);
 if(products.length>=3||products.some(q=>q.place))return products.map(q=>all[q.place??q.slot]??all.B);if(products.length===2)return [{x:p.x+p.width*.3,y:frontY},{x:p.x+p.width*.7,y:frontY}];return [{x:p.x+p.width/2,y:frontY}];}
// Where designers put the product group, measured from 570 finished reference banners (2026-12-16): for every
// category and size the median [left, right, top, bottom] of the group as fractions of P_範圍. The group fills almost
// all of P, products overlap, and the front row stands on `bottom`.
// Products must neither cover nor be covered by the LOGO or the copy (主標／副標／日期): keep 10 px clear.
export const KEEP_CLEAR=10;
export function keepOut(template,overrides={},dateVisible=true){const l=template.layers,zones=[],seen=new Set(),add=(label,layer,o={})=>{if(!layer)return;const w=o.w??layer.width,h=o.h??layer.height,x=(o.x??layer.centerX??(layer.x+w/2))-w/2,y=(o.y??layer.centerY??(layer.y+h/2))-h/2,key=[label,x,y,w,h].join();if(seen.has(key))return;seen.add(key);zones.push({label,x:x-KEEP_CLEAR,y:y-KEEP_CLEAR,width:w+2*KEEP_CLEAR,height:h+2*KEEP_CLEAR});};for(const k of Object.keys(l))if(k.includes('_LOGO_'))add('LOGO',l[k]);add('主標',l['主標'],overrides['主標']);add('副標',l['副標'],overrides['副標']);if(dateVisible)add('日期',l['日期'],overrides['日期']);return zones;}
const boxHits=(b,z)=>b.x-b.w/2<z.x+z.width&&b.x+b.w/2>z.x&&b.y-b.h/2<z.y+z.height&&b.y+b.h/2>z.y;
// label of the first zone the (rotated) product box touches, or null
export function zoneHit(t,zones){const a=aabb(t),b={x:t.x,y:t.y,w:a.w,h:a.h};return zones.find(z=>boxHits(b,z))?.label??null;}
export const LAYOUT_STATS={"default":{"1200x1200":[0.03,0.98,0.0,1.0],"1200x628":[0.0,0.99,0.0,0.95],"960x1200":[0.01,0.99,0.03,0.87]},"by":{"EL/3C":{"1200x1200":[0.04,0.93,0.05,0.97],"1200x628":[0.04,0.98,0.0,0.87],"960x1200":[0.0,0.92,0.08,0.79]},"EL/Game":{"1200x1200":[0.0,1.0,0.01,1.0],"1200x628":[0.0,1.0,0.0,0.95],"960x1200":[0.0,1.0,0.05,0.85]},"EL/HE":{"1200x1200":[0.0,1.0,0.08,1.0],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.07,1.0]},"EL/M&G":{"1200x1200":[0.03,0.93,0.0,1.0],"1200x628":[0.01,0.98,0.0,0.89],"960x1200":[0.04,0.95,0.07,0.84]},"FMCG/1_F&B":{"1200x1200":[0.05,0.95,0.0,1.0],"1200x628":[0.02,0.98,0.0,0.97],"960x1200":[0.05,0.96,0.07,0.91]},"FMCG/2_Baby & Kids":{"1200x1200":[0.11,0.89,0.01,0.98],"1200x628":[0.0,0.98,0.0,0.92],"960x1200":[0.07,0.97,0.01,0.83]},"FMCG/3_TKB":{"1200x1200":[0.05,0.95,0.0,1.0],"1200x628":[0.0,1.0,0.0,0.95],"960x1200":[0.0,0.96,0.0,0.85]},"FMCG/4_Beauty":{"1200x1200":[0.0,1.0,0.0,0.99],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.01,1.0,0.01,0.99]},"FMCG/5_Health":{"1200x1200":[0.04,0.98,0.0,0.91],"1200x628":[0.0,0.99,0.0,0.86],"960x1200":[0.06,0.98,0.0,0.79]},"FMCG/6_Pets":{"1200x1200":[0.0,0.98,0.0,0.95],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.01,0.83]},"Fashion/Accessories":{"1200x1200":[0.06,0.95,0.01,0.99],"1200x628":[0.0,0.98,0.0,0.94],"960x1200":[0.04,0.97,0.06,0.89]},"Fashion/Bags":{"1200x1200":[0.01,0.98,0.01,1.0],"1200x628":[0.0,1.0,0.0,0.88],"960x1200":[0.0,0.99,0.05,0.9]},"Fashion/Men's Apparel":{"1200x1200":[0.11,1.0,0.0,1.0],"1200x628":[0.0,0.98,0.0,1.0],"960x1200":[0.07,1.0,0.0,1.0]},"Fashion/Shoes":{"1200x1200":[0.04,0.95,0.0,1.0],"1200x628":[0.0,0.98,0.0,0.95],"960x1200":[0.03,0.96,0.06,0.9]},"Fashion/Watches":{"1200x1200":[0.11,0.93,0.0,0.97],"1200x628":[0.01,0.98,0.0,0.91],"960x1200":[0.08,0.96,0.05,0.85]},"Fashion/Women's Apparel":{"1200x1200":[0.0,1.0,0.0,1.0],"1200x628":[0.0,0.99,0.0,1.0],"960x1200":[0.0,0.95,0.0,1.0]},"Lifestyle/Books & Magazine":{"1200x1200":[0.04,0.98,0.04,0.82],"1200x628":[0.03,0.98,0.0,0.76],"960x1200":[0.01,0.99,0.05,0.67]},"Lifestyle/H&L":{"1200x1200":[0.0,1.0,0.02,0.91],"1200x628":[0.0,1.0,0.0,0.86],"960x1200":[0.0,1.0,0.02,0.8]},"Lifestyle/H&L_Stationery":{"1200x1200":[0.0,1.0,0.01,1.0],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.02,1.0]},"Lifestyle/Life & Entertainment":{"1200x1200":[0.0,1.0,0.01,1.0],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.04,1.0]},"Lifestyle/Motors":{"1200x1200":[0.02,1.0,0.0,1.0],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.04,0.9]},"Lifestyle/Sports & Outdoors":{"1200x1200":[0.05,0.95,0.0,0.97],"1200x628":[0.0,0.98,0.0,0.89],"960x1200":[0.03,0.98,0.02,0.83]}}};
// Ken's rule (2026-12-16): one arrangement only (left / middle / right, the middle one behind) and any two products may
// overlap by at most 5% of the smaller one's AREA, measured on the real outlines (alpha masks), not the boxes.
export const CLUSTER={overlapLimit:.05,widthOverlapMax:.6,backLift:.15,inset:.02};
// 相片框: white border, slight tilt, soft shadow — the look of the Fashion reference banners. By default only for
// photos that are not cut out, and only in categories that usually show people. product.frame (true/false) overrides.
export const FRAME={border:.036,tilt:[-6,5,-4],auto:category=>/^Fashion\//.test(category??'')||category==='FMCG/2_Baby & Kids'};
export const frameApplies=meta=>!!meta&&!meta.hasAlpha;// any photo that is not cut out, white backdrop included
export function isFramed(product,category,meta){if(product.frame===true)return true;if(product.frame===false)return false;return FRAME.auto(category)&&frameApplies(meta);}
export function setFrame(state,creativeId,productId,on){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId),p=c?.products.find(q=>q.id===productId);if(!p)throw Error('找不到商品');p.frame=!!on;for(const s of SIZES){const t=c.variants[s].transforms[p.id];if(t)t.locks={...t.locks,rotation:false};}return next;}
// Share of the smaller product's outline that the two placed products have in common (0–1). mask: n×n grid of 0/1
// over the image (row-major); without a mask, or for a framed photo, the whole rectangle counts.
const maskHit=(it,x,y)=>{const u=(x-(it.x-it.w/2))/it.w,v=(y-(it.y-it.h/2))/it.h;if(u<0||u>=1||v<0||v>=1)return false;if(!it.mask)return true;return it.mask[Math.floor(v*it.n)*it.n+Math.floor(u*it.n)]>0;};
const maskShare=it=>{if(!it.mask)return 1;let c=0;for(const v of it.mask)if(v)c++;return Math.max(c/it.mask.length,.02);};
export function overlapShare(a,b){const x0=Math.max(a.x-a.w/2,b.x-b.w/2),x1=Math.min(a.x+a.w/2,b.x+b.w/2),y0=Math.max(a.y-a.h/2,b.y-b.h/2),y1=Math.min(a.y+a.h/2,b.y+b.h/2);if(x1<=x0||y1<=y0)return 0;const N=36,dx=(x1-x0)/N,dy=(y1-y0)/N;let hit=0;for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=x0+(i+.5)*dx,y=y0+(j+.5)*dy;if(maskHit(a,x,y)&&maskHit(b,x,y))hit++;}return hit/(N*N)*(x1-x0)*(y1-y0)/Math.min(a.w*a.h*maskShare(a),b.w*b.h*maskShare(b));}
export function clusterBox(template,category,scene){const size=`${template.canvas.width}x${template.canvas.height}`,st=LAYOUT_STATS.by[category]?.[size]??LAYOUT_STATS.default[size]??[0,1,0,1],p=scene.p,s=scene.safe,l=Math.min(st[0]+CLUSTER.inset,.3),r=Math.max(st[1]-CLUSTER.inset,.7),t=Math.min(st[2],.25),b=Math.max(st[3],.7);return {left:Math.max(s.left,p.x+p.width*l),right:Math.min(s.right,p.x+p.width*r),top:Math.max(s.top,p.y+p.height*t),bottom:Math.min(s.bottom,p.y+p.height*b)};}
const placeRank=a=>'ABC'.indexOf(a.place??a.slot);
// Deterministic group layout learned from the reference banners: products stand left→right by place, the middle one of
// three stands a little further back, and one common scale makes the group as large as the measured box allows.
// Neighbours are pushed together only as far as needed to fill the width AND never beyond the 5% area rule.
// Grades and perspective still set the relative sizes. Locks are honoured: position, scale, rotation.
export function solve(template,products,profile,old={},category=null){const p=template.layers['P_範圍'];if(!p)return {ok:true,transforms:{},warnings:[]};if(!validProfile(profile))return {ok:false,reason:'校準參數超出範圍'};const ordered=[...products].sort((a,b)=>placeRank(a)-placeRank(b)||a.slot.localeCompare(b.slot));if(ordered.some(a=>!a.meta||!(a.meta.width>0&&a.meta.height>0)))return {ok:false,reason:'素材尚未確認或無法解碼'};
 const scene=sceneOf(template,profile),q=profileOf(profile),box=clusterBox(template,category,scene),n=ordered.length,boxH=box.bottom-box.top,boxW=box.right-box.left;
 const items=ordered.map((a,i)=>{const back=n>=3&&i>0&&i<n-1,ground=box.bottom-(back?(Number.isFinite(q.backLift)?clamp(q.backLift,0,.6):CLUSTER.backLift)*boxH:0),aspect=a.meta.width/a.meta.height,ratio=Math.sqrt(clamp(aspect,.24,4.4)),rel=(GRADE_EXTENT[a.grade]??GRADE_EXTENT.medium)*perspectiveAt(depthAt(scene,ground),scene.intensity),framed=a.framed??isFramed(a,category,a.meta),mask=!framed&&a.meta.mask?.length?a.meta.mask:null;return {a,aspect,ratio,rel,ground,framed,mask,n:mask?Math.round(Math.sqrt(mask.length)):0,unitW:rel*ratio,unitH:rel/ratio};});
 const zones=keepOut(template),kH=Math.min(...items.map(it=>(it.ground-box.top)/it.unitH)),S=items.reduce((t,it)=>t+it.unitW,0);let M=0;for(let i=0;i<n-1;i++)M+=Math.min(items[i].unitW,items[i+1].unitW);for(const it of items)it.ceil=box.top;
 // width overlap o (share of the narrower neighbour) → common scale and the automatic boxes
 const arrange=o=>{const k=Math.min(kH,boxW/(S-o*M))*q.scale,ks=items.map(it=>Math.min(k,(it.ground-it.ceil)/it.unitH)),widths=items.map((it,i)=>ks[i]*it.unitW);let total=widths.reduce((t,w)=>t+w,0);for(let i=0;i<n-1;i++)total-=o*Math.min(widths[i],widths[i+1]);let cursor=(box.left+box.right)/2-total/2;const rects=items.map((it,i)=>{const w=widths[i],h=ks[i]*it.unitH,r={x:cursor+w/2,y:it.ground-h/2,w,h,k:ks[i],mask:it.mask,n:it.n};cursor+=w-(i<n-1?o*Math.min(w,widths[i+1]):0);return r;});let worst=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)worst=Math.max(worst,overlapShare(rects[i],rects[j]));return {k,rects,worst};};
 const need=M>0?clamp((S-boxW/kH)/M,0,CLUSTER.widthOverlapMax):0;let best,overlap;
 // a product whose box would touch the LOGO/copy zone gets its own ceiling just below that zone and is laid out again
 for(let pass=0;pass<4;pass++){let lo=0;best=arrange(need);overlap=need;if(best.worst>CLUSTER.overlapLimit){let hi=need;best=arrange(0);overlap=0;for(let i=0;i<14;i++){const mid=(lo+hi)/2,r=arrange(mid);if(r.worst<=CLUSTER.overlapLimit){lo=mid;best=r;overlap=mid;}else hi=mid;}}let lowered=false;best.rects.forEach((r,i)=>{for(const z of zones){const under=z.y+z.height;if(boxHits(r,z)&&under<items[i].ground-12&&under>items[i].ceil){items[i].ceil=under;lowered=true;}}});if(!lowered)break;}
 const made=items.map((it,i)=>{const a=it.a,o=old[a.id]??{},locks={...o.locks},rotation=locks.rotation&&Number.isFinite(o.rotation)?o.rotation:(it.framed?FRAME.tilt[i%FRAME.tilt.length]:0),held=locks.position&&Number.isFinite(o.x)&&o.h>0,sized=locks.scale&&o.w>0,r=best.rects[i],auto={x:r.x,y:it.ground};let core;
  if(held&&sized)core={x:o.x,y:o.y,w:o.w,h:o.w/it.aspect,rotation};else core=placeAt(scene,it.aspect,held?groundOf(o):auto,sized?o.w/it.ratio:r.k*it.rel,rotation);
  return {id:a.id,t:{x:core.x,y:core.y,w:core.w,h:core.h,rotation,shadow:clone(o.shadow??defaultShadow()),z:o.z,locks}};});
 // z is informational (drawing uses depthOrder); keep it consistent with distance for anything that reads it
 [...made].sort((a,b)=>groundOf(a.t).y-groundOf(b.t).y).forEach((m,rank)=>{if(!Number.isFinite(m.t.z))m.t.z=rank;});
 if(made.some(m=>!(m.t.w>1&&m.t.h>1)))return {ok:false,reason:'P_範圍放不下商品'};if(!made.every(m=>within(m.t,p,1e-3)))return {ok:false,reason:'P_範圍與手動鎖定衝突'};return {ok:true,transforms:Object.fromEntries(made.map(m=>[m.id,m.t])),factor:best.k,overlap,overlapShare:best.worst,warnings:[]};}
export function safeFilename(c,size){return `${c.category.replace(/[<>:"\\|?*]/g,'_')}/PMAX_${c.index}/PMAX_${c.index}_${size}.jpg`;}
export function datePolicy(v){if(!v.dateRequired)return {visible:false,ok:true,text:''};return {visible:!!v.dateText.trim(),ok:!!v.dateText.trim(),text:v.dateText.trim()};}
// Revised work order → current project. Identity = creative id (category + group number) + product slot A/B/C.
// Unchanged products keep everything. A product whose name or link changed keeps its image and layout but is
// flagged needsReview (blocks export until confirmed). Copy follows the work order whenever the work order changed.
// Manual groups always stay; groups that vanished from the work order stay too, flagged orphan.
const signature=c=>c.products.map(p=>normalize(p.name)).join('\u0001');
const uniqueBy=(list,key)=>{const seen=new Map();for(const x of list){const k=key(x);if(!k)continue;seen.set(k,seen.has(k)?null:x);}return seen;};
// Pairing: within a category, a group whose product names appear exactly once in both the old project and the new
// work order is the same group even if its number moved (rows inserted/removed). Everything else pairs by number.
function pairCreatives(old,fresh){const pairs=new Map(),claimed=new Set(),olds=old.creatives.filter(c=>!c.manual);for(const category of new Set(fresh.map(c=>c.category))){const a=uniqueBy(olds.filter(c=>c.category===category),signature),b=uniqueBy(fresh.filter(c=>c.category===category),signature);for(const [k,c] of b){const prev=c&&a.get(k);if(prev){pairs.set(c.id,prev);claimed.add(prev.id);}}}
 for(const c of fresh){if(pairs.has(c.id))continue;const prev=olds.find(x=>x.id===c.id);if(prev&&!claimed.has(prev.id)){pairs.set(c.id,prev);claimed.add(prev.id);}}return {pairs,claimed};}
function rekeyManual(c,category,index){const id=`${category}/PMAX_${index}`,ids=new Map(c.products.map(p=>[p.id,`${id}/M${p.slot}`]));c.id=id;c.index=index;for(const p of c.products)p.id=ids.get(p.id);for(const s of SIZES){const v=c.variants[s];v.transforms=Object.fromEntries(Object.entries(v.transforms).map(([k,t])=>[ids.get(k)??k,t]));}return c;}
export function diffReimport(old,fresh){const next=clone(old),report={added:[],removed:[],moved:[],copyChanged:[],productChanged:[],productAdded:[],productRemoved:[],unchanged:0};const {pairs,claimed}=pairCreatives(old,fresh),freshIds=new Set(fresh.map(c=>c.id));
 const merged=fresh.map(c=>{const prev=pairs.get(c.id);if(!prev){report.added.push({id:c.id,main:c.copy.main});return clone(c);}let touched=false;const out=clone(prev);delete out.orphan;if(prev.id!==c.id){report.moved.push({from:prev.id,to:c.id,main:c.copy.main});touched=true;}Object.assign(out,{id:c.id,sheet:c.sheet,row:c.row,hint:c.hint,sourceCopy:c.sourceCopy,index:c.index});
  if(c.sourceCopy!==prev.sourceCopy){out.copy=clone(c.copy);if(c.copy.main!==prev.copy.main||c.copy.sub!==prev.copy.sub){report.copyChanged.push({id:c.id,from:prev.copy,to:c.copy});touched=true;}}
  out.products=c.products.map(fp=>{const pp=prev.products.find(q=>q.slot===fp.slot);if(!pp){report.productAdded.push({id:c.id,slot:fp.slot,name:fp.name});touched=true;return clone(fp);}const kept={...clone(pp),id:fp.id,cell:fp.cell,hint:fp.hint,name:fp.name,url:fp.url};if(pp.name!==fp.name||pp.url!==fp.url){report.productChanged.push({id:c.id,slot:fp.slot,from:pp.name,to:fp.name,linkOnly:pp.name===fp.name,bound:!!pp.binding});touched=true;if(pp.binding)kept.needsReview=true;}if(pp.id!==fp.id)for(const s of SIZES){const t=out.variants[s].transforms;if(t[pp.id]){t[fp.id]=t[pp.id];delete t[pp.id];}}return kept;});
  for(const pp of prev.products)if(!c.products.some(fp=>fp.slot===pp.slot)){report.productRemoved.push({id:c.id,slot:pp.slot,name:pp.name});touched=true;for(const s of SIZES)delete out.variants[s].transforms[pp.id];}
  for(const s of SIZES)out.variants[s].originalName=c.variants[s].originalName;if(!touched)report.unchanged++;return out;});
 next.creatives=merged;
 // Groups no longer in the work order stay, flagged. If their number is now used by another group they take an M-number.
 for(const c of old.creatives){if(c.manual){next.creatives.push(clone(c));continue;}if(claimed.has(c.id))continue;const out=clone(c);if(!c.orphan)report.removed.push({id:c.id,main:c.copy.main});out.orphan=true;if(freshIds.has(c.id))rekeyManual(out,out.category,nextManualIndex(next,out.category));next.creatives.push(out);}
 return {next,report};}
export const mergeReimport=(old,fresh)=>diffReimport(old,fresh).next;
// ── manual groups ──
const blankVariants=index=>Object.fromEntries(SIZES.map(s=>[s,{originalName:`PMAX_${index}_${s}`,dateText:'',note:'',dateRequired:false,transforms:{},text:{},logo:'auto',appliedVersion:0,calibrationStatus:'pending'}]));
const manualProduct=(id,slot)=>({id:`${id}/M${slot}`,cell:'商品 '+slot,name:'手動商品 '+slot,url:'',hint:'',slot,binding:null,manualGrade:null});
function nextManualIndex(state,category){let n=1;while(state.creatives.some(c=>c.category===category&&c.index==='M'+n))n++;return 'M'+n;}
// Manual groups use PMAX_M1, PMAX_M2… so they can never collide with a group number from a work order.
export function addCreative(state,category,sourceId=null){const next=clone(state),index=nextManualIndex(next,category),id=`${category}/PMAX_${index}`;let c;const src=sourceId&&next.creatives.find(x=>x.id===sourceId);
 if(src){c=clone(src);const ids=new Map(src.products.map(p=>[p.id,`${id}/M${p.slot}`]));Object.assign(c,{id,index,category,manual:true,sheet:'',row:0,sourceCopy:''});delete c.orphan;c.products=c.products.map(p=>({...p,id:ids.get(p.id),cell:'商品 '+p.slot,needsReview:undefined}));c.products.forEach(p=>delete p.needsReview);for(const s of SIZES){const v=c.variants[s];v.originalName=`PMAX_${index}_${s}`;v.transforms=Object.fromEntries(Object.entries(v.transforms).filter(([k])=>ids.has(k)).map(([k,t])=>[ids.get(k),t]));}}
 else c={id,sheet:'',category,index,row:0,hint:'',manual:true,copy:{main:'',sub:''},sourceCopy:'',products:['A','B','C'].map(slot=>manualProduct(id,slot)),variants:blankVariants(index)};
 const at=src?next.creatives.indexOf(src)+1:next.creatives.length;next.creatives.splice(at,0,c);return {next,id};}
export function removeCreative(state,id){if(state.creatives.length<=1)throw Error('專案至少需保留一組製作物');const next=clone(state);next.creatives=next.creatives.filter(c=>c.id!==id);if(next.creatives.length===state.creatives.length)throw Error('找不到這組製作物');return next;}
// Only manual groups may change their product slots; work-order groups follow the work order.
export function setManualSlot(state,id,slot,present){const next=clone(state),c=next.creatives.find(x=>x.id===id);if(!c?.manual)throw Error('只有手動新增的組別可以增減商品');const has=c.products.find(p=>p.slot===slot);if(present&&!has){c.products.push(manualProduct(id,slot));c.products.sort((a,b)=>a.slot.localeCompare(b.slot));}if(!present&&has){if(c.products.length<=1)throw Error('至少需保留一個商品');c.products=c.products.filter(p=>p!==has);for(const s of SIZES)delete c.variants[s].transforms[has.id];}return next;}
export function acknowledgeProduct(state,id,productId){const next=clone(state),p=next.creatives.find(x=>x.id===id)?.products.find(q=>q.id===productId);if(p)delete p.needsReview;return next;}


// Exact source evidence only. A folder hint or approximate product title is not evidence.
export function resolveStrict(product,assets){const hint=String(product.hint??'').trim();if(!/\.(png|jpe?g|webp|avif|gif)$/i.test(hint))return {status:'MISSING',candidates:[]};const normalized=normalize(hint.replace(/\\/g,'/'));const matching=assets.filter(a=>{const path=normalize(a.path.replace(/\\/g,'/'));return normalized.includes('/')?path===normalized||path.endsWith('/'+normalized):normalize(a.name)===normalized;});return {status:matching.length===1?'MATCHED':matching.length?'AMBIGUOUS':'MISSING',candidates:matching};}

// ── v3.3 asset library and save file (pure state transforms; no I/O) ──
export const assetKey=a=>a.hash+'|'+a.path;
export function assetUsage(state){const usage=new Map();for(const c of state.creatives)for(const p of c.products)if(p.binding){const k=assetKey(p.binding);if(!usage.has(k))usage.set(k,[]);usage.get(k).push({creative:c.id,product:p.id,label:`${c.category.split('/').pop().replace(/^\d+_/,'')} PMAX_${c.index} 商品 ${p.slot}`});}return usage;}
// Deleting an asset unbinds the products that use it. Transforms (position/size overrides) are kept for the next image.
export function removeAssets(state,keys){const drop=new Set(keys),next=clone(state),affected=[];next.extraAssets=next.extraAssets.filter(a=>!drop.has(assetKey(a)));for(const c of next.creatives)for(const p of c.products)if(p.binding&&drop.has(assetKey(p.binding))){affected.push({creative:c.id,product:p.id});p.binding=null;}return {next,affected};}
// The save file carries only uploaded images that a product actually uses.
export function saveView(state){const used=assetUsage(state),view=clone(state);view.extraAssets=view.extraAssets.filter(a=>used.has(assetKey(a)));return view;}
// Bindings that point at images no longer shipped with the tool: adopt them as uploads when the bytes are available
// (blobs: Map hash→{size}), otherwise unbind. With blobs given, uploads whose bytes are missing are dropped too.
export function adoptBindings(state,builtin,blobs=null){let adopted=0,unbound=0;state.extraAssets??=[];if(blobs)state.extraAssets=state.extraAssets.filter(a=>blobs.has(a.hash));const known=new Set([...builtin,...state.extraAssets].map(assetKey));for(const c of state.creatives)for(const p of c.products){if(!p.binding||known.has(assetKey(p.binding)))continue;const blob=blobs?.get(p.binding.hash);if(blob){state.extraAssets.push({hash:p.binding.hash,path:p.binding.path,name:baseName(p.binding.path),custom:true,bytes:blob.size});known.add(assetKey(p.binding));adopted++;}else{p.binding=null;unbound++;}}return {adopted,unbound};}
// A short J-column hint ("A", "用品") narrows candidates to an uploaded sub-folder of the same name; otherwise show all.
export function folderMatch(hint,assets){const h=normalize(hint);if(!h||/[\\/:]/.test(h))return {list:assets,matched:false};const inFolder=assets.filter(a=>a.path.split('/').slice(0,-1).some(seg=>normalize(seg)===h));return inFolder.length?{list:inFolder,matched:true}:{list:assets,matched:false};}
export const folderCandidates=(hint,assets)=>folderMatch(hint,assets).list;

// ── v3.3 phase E ──
export const COPY_LIMITS={main:8,sub:7};
// Full-width characters count 1, half-width (ASCII letters, digits, $ %) count 0.5 — the usual copy convention, and the one the
// work orders follow ("低溫配送$799免運" is given as 8 字). Over the limit means the whole-number part exceeds it.
export const copyLength=text=>{let n=0;for(const ch of String(text??'').replace(/\s/g,''))n+=ch.codePointAt(0)<0x7f?.5:1;return n;};
export function copyWarnings(copy){const out=[];for(const [key,label] of [['main','主標'],['sub','副標']]){const n=copyLength(copy?.[key]);if(Math.floor(n)>COPY_LIMITS[key])out.push(`${label}超過 ${COPY_LIMITS[key]} 字（目前 ${n} 字）`);}return out;}
// Copy one kind of setting from one size to the group's other sizes. Position and size are never copied.
// what: 'shadow' (one product), 'logo' (all four sizes), 'layer' (z-order + rotation of every product).
export function applyAcross(state,creativeId,fromSize,what,templates,productId=null){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId);if(!c)throw Error('找不到這組製作物');const from=c.variants[fromSize],applied=[],skipped=[];
 if(what==='logo'){for(const s of SIZES)if(s!==fromSize){c.variants[s].logo=from.logo;applied.push(s);}return {next,applied,skipped};}
 if(fromSize==='600x400')throw Error('600×400 沒有商品，無法套用');
 for(const s of SIZES.slice(0,3)){if(s===fromSize)continue;const to=c.variants[s].transforms;let done=false;
  if(what==='shadow'){const src=from.transforms[productId];if(!src)throw Error('請先選擇已完成構圖的商品');if(to[productId]){to[productId].shadow=clone(src.shadow);to[productId].locks={...to[productId].locks,shadow:true};done=true;}}
  else if(what==='layer'){const p=templates[s].layers['P_範圍'];for(const [id,src] of Object.entries(from.transforms)){const t=to[id];if(!t)continue;t.z=src.z;t.locks={...t.locks,z:true};done=true;const rotated={...t,rotation:src.rotation};if(within(rotated,p)){t.rotation=src.rotation;t.locks.rotation=true;}else skipped.push(`${s} ${c.products.find(q=>q.id===id)?.cell??''} 旋轉後會超出 P_範圍，僅套用層級`);}}
  else throw Error('未知的套用項目');
  if(done)applied.push(s);}
 return {next,applied,skipped};}

// ── F2 white-background cut-out (pure pixel maths; rgba = Uint8ClampedArray, row-major) ──
// The backdrop colour is measured from the border (median). Only pixels within `tolerance` of that exact colour are
// backdrop, so an off-white product (240–250, with shading) on a 255 backdrop is kept; `halo` fades the soft edge.
export const CUTOUT={white:236,chroma:20,tolerance:5,halo:26};
function borderColor(d,w,h){const r=[],g=[],b=[];const take=(x,y)=>{const i=(y*w+x)*4;if(d[i+3]>=250){r.push(d[i]);g.push(d[i+1]);b.push(d[i+2]);}};for(let x=0;x<w;x++){take(x,0);take(x,h-1);}for(let y=1;y<h-1;y++){take(0,y);take(w-1,y);}if(!r.length)return null;const mid=a=>a.sort((p,q)=>p-q)[a.length>>1];return [mid(r),mid(g),mid(b)];}
const offBy=(d,i,c)=>Math.max(Math.abs(d[i]-c[0]),Math.abs(d[i+1]-c[1]),Math.abs(d[i+2]-c[2]));
// A photo on a plain white backdrop: no real transparency, a near-white neutral border colour, and (almost) the whole border has it.
export function detectWhiteBackground(d,w,h,options={}){const o={...CUTOUT,...options};if(w<8||h<8)return false;let transparent=0;for(let i=3;i<d.length;i+=4)if(d[i]<250)transparent++;if(transparent/(w*h)>.01)return false;const c=borderColor(d,w,h);if(!c||Math.min(...c)<o.white||Math.max(...c)-Math.min(...c)>o.chroma)return false;let border=0,same=0;const test=(x,y)=>{border++;if(offBy(d,(y*w+x)*4,c)<=o.tolerance*2)same++;};for(let x=0;x<w;x++){test(x,0);test(x,h-1);}for(let y=1;y<h-1;y++){test(0,y);test(w-1,y);}return same/border>=.92;}
// Flood from the border through backdrop-coloured pixels only, so white areas enclosed by the product are kept.
// Returns the new pixels, the tight bounds of what is left, and how much was removed.
export function removeWhiteBackground(src,w,h,options={}){const o={...CUTOUT,...options},d=new Uint8ClampedArray(src),n=w*h,c=borderColor(d,w,h)??[255,255,255],mark=new Uint8Array(n),stack=new Int32Array(n);let top=0;const push=p=>{if(!mark[p]&&(d[p*4+3]<8||offBy(d,p*4,c)<=o.tolerance)){mark[p]=1;stack[top++]=p;}};
 for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
 while(top){const p=stack[--top],x=p%w,y=(p-x)/w;if(x>0)push(p-1);if(x<w-1)push(p+1);if(y>0)push(p-w);if(y<h-1)push(p+w);}
 let removed=0,x0=w,y0=h,x1=-1,y1=-1;for(let p=0;p<n;p++){if(mark[p]){d[p*4+3]=0;removed++;continue;}const x=p%w,y=(p-x)/w;
  // one-pixel fringe: a pixel touching the removed area that is still close to the backdrop colour is its anti-aliased halo → fade it
  if((x>0&&mark[p-1])||(x<w-1&&mark[p+1])||(y>0&&mark[p-w])||(y<h-1&&mark[p+w])){const off=offBy(d,p*4,c);if(off<o.halo)d[p*4+3]=Math.round(d[p*4+3]*Math.max(.2,off/o.halo));}
  if(d[p*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
 return {data:d,removed:removed/n,bounds:x1<0?null:{x:x0,y:y0,width:x1-x0+1,height:y1-y0+1}};}
// Asset pixels actually drawn: the cut-out when one is set, otherwise the original upload.
export const imageHash=a=>a?.cutout?.hash??a?.hash;
// Turning a cut-out on or off changes the outline and proportions, so shadows that were never touched by hand
// go back to their default for the new image (caller then re-solves the layout).
export function setCutouts(state,changes){const next=clone(state),touched=new Set();for(const a of next.extraAssets){const k=assetKey(a);if(!changes.has(k))continue;const c=changes.get(k);if(c)a.cutout={hash:c.hash,bytes:c.bytes};else delete a.cutout;touched.add(k);}const creatives=[];for(const c of next.creatives){let hit=false;for(const p of c.products)if(p.binding&&touched.has(assetKey(p.binding))){hit=true;for(const s of SIZES){const t=c.variants[s].transforms[p.id];if(t&&!t.locks?.shadow)delete t.shadow;}}if(hit)creatives.push(c.id);}return {next,creatives};}

// ── F3 simple-mode edits ──
export const PLACES=[['A','A 左前'],['B','B 後方'],['C','C 右前']];
export const placeOf=p=>p.place??p.slot;
// Give a product a standing place; whoever stood there takes the place it left. Both go back to the automatic
// position of their new place (size overrides are kept).
export function swapPlace(state,creativeId,productId,place){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId),p=c?.products.find(q=>q.id===productId);if(!p||!PLACES.some(([k])=>k===place))throw Error('站位不合法');const from=placeOf(p);if(from===place)return next;const other=c.products.find(q=>q!==p&&placeOf(q)===place);for(const q of c.products)q.place=placeOf(q);p.place=place;if(other)other.place=from;for(const q of [p,other])if(q)for(const s of SIZES){const t=c.variants[s].transforms[q.id];if(t){t.locks={...t.locks,position:false};delete t.z;}}return next;}
// Grade from the card: a chosen grade is a manual, confirmed grade; null returns to the automatic estimate.
export function setGrade(state,creativeId,productId,grade){const next=clone(state),p=next.creatives.find(x=>x.id===creativeId)?.products.find(q=>q.id===productId);if(!p)throw Error('找不到商品');if(grade===null){p.manualGrade=null;delete p.gradeConfirmed;}else{if(!GRADE_EXTENT[grade])throw Error('等級不合法');p.manualGrade=grade;p.gradeConfirmed=true;}for(const s of SIZES){const t=next.creatives.find(x=>x.id===creativeId).variants[s].transforms[p.id];if(t)t.locks={...t.locks,scale:false};}return next;}
export function confirmGrade(state,creativeId,productId){const next=clone(state),p=next.creatives.find(x=>x.id===creativeId)?.products.find(q=>q.id===productId);if(p)p.gradeConfirmed=true;return next;}
// A new image for a product slot: the place stays, size and untouched shadow follow the new image.
export function bindAsset(state,creativeId,productId,asset){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId),p=c?.products.find(q=>q.id===productId);if(!p)throw Error('找不到商品');p.binding=asset?{hash:asset.hash,path:asset.path}:null;delete p.needsReview;p.manualGrade=null;delete p.gradeConfirmed;for(const s of SIZES){const t=c.variants[s].transforms[p.id];if(!t)continue;if(!asset){continue;}t.locks={...t.locks,scale:false};if(!t.locks.shadow)delete t.shadow;}return next;}
// Light, length and style are set for the whole group (all products, three sizes), as in the HBN demo.
export function applyScene(state,creativeId,patch){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId);if(!c)throw Error('找不到這組製作物');let count=0;for(const s of SIZES.slice(0,3))for(const t of Object.values(c.variants[s].transforms)){t.shadow={...effectiveShadow(t),...patch};t.locks={...t.locks,shadow:true};count++;}return {next,count};}
export function sceneShadow(creative,size){const list=Object.values(creative.variants[size]?.transforms??{}).map(t=>effectiveShadow(t));if(!list.length)return null;const same=k=>list.every(x=>x[k]===list[0][k])?list[0][k]:null,enabled=same('enabled'),mode=same('mode');return {light:same('lightAngle'),length:same('lengthPercent'),style:enabled===false?'off':enabled&&(mode==='smart'||mode==='ground')?mode:null};}
// Back to the automatic 曝品 layout for the whole group: position, size and rotation overrides are dropped.
export function resetLayout(state,creativeId){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId);if(!c)throw Error('找不到這組製作物');for(const s of SIZES.slice(0,3))for(const t of Object.values(c.variants[s].transforms)){t.locks={shadow:t.locks?.shadow};delete t.z;}return next;}

// ── F5 import confirmation: suggestions only, nothing is bound until the user confirms ──
const plain=x=>normalize(x).replace(/\.(png|jpe?g|webp|avif|gif)$/gi,'').replace(/[\s_\-—·・,，.。:：;；!！?？'"“”‘’()（）\[\]【】《》〈〉<>{}|｜/\\+＋*＊%％&＆~～#＃@＠^$]/g,'');
const bigrams=x=>{const out=new Set();for(let i=0;i<x.length-1;i++)out.add(x.slice(i,i+2));return out;};
// How much of the file name is found in the work-order product name (0–1). File names are short, product titles long.
export function matchScore(productName,assetName){const a=plain(baseName(assetName)),p=plain(productName);if(a.length<2||p.length<2)return 0;const ga=bigrams(a),gp=bigrams(p);let hit=0;for(const g of ga)if(gp.has(g))hit++;return hit<2?0:hit/ga.size;}// one shared pair of characters ("x2") is coincidence, not a match
// Per group: candidates are the hinted folder (or everything). Best name matches are paired first; when the folder
// holds exactly as many images as there are products left, the remainder is paired by elimination and marked low.
export function suggestBindings(creative,pool){const open=creative.products.filter(p=>!p.binding),{list:candidates,matched:narrowed}=folderMatch(creative.hint,pool),out=new Map(open.map(p=>[p.id,{asset:null,score:0,confidence:'none'}])),pairs=[];
 /* Name first, folder second: every image is compared by product name. The hinted folder (column J) and a 去背 folder only decide between images whose names match equally well. */
 const inHint=new Set(narrowed?candidates.map(assetKey):[]),rank=a=>(inHint.has(assetKey(a))?0:2)+(/去背|cutout/i.test(a.path)?0:1);
 for(const p of open)for(const a of pool){const score=matchScore(p.name,a.name);if(score>0)pairs.push({p,a,score,back:matchScore(a.name.replace(/\.\w+$/,''),p.name.replace(/[\\/]/g,' '))});}pairs.sort((x,y)=>y.score-x.score||y.back-x.back||rank(x.a)-rank(y.a)||x.p.slot.localeCompare(y.p.slot)||x.a.path.localeCompare(y.a.path));
 const usedP=new Set(),usedA=new Set();for(const {p,a,score} of pairs){if(score<(inHint.has(assetKey(a))?.25:.5)||usedP.has(p.id)||usedA.has(assetKey(a)))continue;usedP.add(p.id);usedA.add(assetKey(a));out.set(p.id,{asset:a,score,confidence:score>=.6?'high':'low'});}
 /* only when no name matched at all inside or outside the folder: a hinted folder holding exactly one image per product is paired in order, to be confirmed */
 const restP=open.filter(p=>!usedP.has(p.id)),restA=candidates.filter(a=>!usedA.has(assetKey(a)));if(narrowed&&restP.length&&restP.length===restA.length&&candidates.length===open.length){const order=[...restA].sort((x,y)=>x.path.localeCompare(y.path));restP.forEach((p,i)=>out.set(p.id,{asset:order[i],score:0,confidence:'low'}));}
 return {candidates,narrowed,suggestions:out};}
// choices: Map productId → asset|null. Applies every pairing in one state.
export function bindMany(state,choices){let next=state;const creatives=new Set();for(const c of state.creatives)for(const p of c.products){if(!choices.has(p.id))continue;const a=choices.get(p.id);if(!a)continue;next=bindAsset(next,c.id,p.id,a);creatives.add(c.id);}return {next:next===state?clone(state):next,creatives:[...creatives]};}
// grades: Map productId → {grade, auto}. Everything listed becomes confirmed; a grade that differs from the estimate is stored as manual.
export function confirmGrades(state,grades){const next=clone(state),changed=new Set();for(const c of next.creatives)for(const p of c.products){const g=grades.get(p.id);if(!g)continue;p.gradeConfirmed=true;if(g.grade!==g.auto){if(!GRADE_EXTENT[g.grade])throw Error('等級不合法');p.manualGrade=g.grade;changed.add(c.id);for(const s of SIZES){const t=c.variants[s].transforms[p.id];if(t)t.locks={...t.locks,scale:false};}}}return {next,creatives:[...changed]};}
export function setCopies(state,copies){const next=clone(state);for(const c of next.creatives){const v=copies.get(c.id);if(v)c.copy={main:String(v.main??c.copy.main),sub:String(v.sub??c.copy.sub)};}return next;}

// ── depth order and cross-size linking ──
// Draw order, back → front. Automatic: the product standing farther back (higher ground line) is drawn first, so
// dragging a product forward also brings it in front. Only when the user set an order by hand (locks.z) is z used.
export function depthOrder(transforms){const list=Object.entries(transforms).filter(([,t])=>t&&t.w>0),manual=list.some(([,t])=>t.locks?.z);return list.sort(manual?((a,b)=>(a[1].z??0)-(b[1].z??0)||groundOf(a[1]).y-groundOf(b[1]).y||a[0].localeCompare(b[0])):((a,b)=>groundOf(a[1]).y-groundOf(b[1]).y||a[0].localeCompare(b[0]))).map(([id])=>id);}
// Manual step forward/back: freezes the current automatic order into z first, then swaps with the neighbour.
export function stepDepth(state,creativeId,size,productId,delta){const next=clone(state),v=next.creatives.find(c=>c.id===creativeId)?.variants[size];if(!v?.transforms[productId])throw Error('找不到商品');const order=depthOrder(v.transforms),i=order.indexOf(productId),j=Math.max(0,Math.min(order.length-1,i+Math.sign(delta)));order.splice(i,1);order.splice(j,0,productId);order.forEach((id,z)=>{const t=v.transforms[id];t.z=z;t.locks={...t.locks,z:true};});return next;}
// Carries one product's adjustment in `fromSize` to the other product sizes of the same group (MUTATES state).
// The three P areas differ in shape, so what is carried is relative: where the product stands inside P (fractions),
// how large it is compared with its automatic size there, and its rotation. Each size still fits it inside its own P.
export function linkTransform(state,creativeId,fromSize,productId,templates,info,before=null){const c=state.creatives.find(x=>x.id===creativeId),src=c?.variants[fromSize]?.transforms[productId];if(!src||fromSize==='600x400')return [];const from=sceneOf(templates[fromSize],state.profiles[fromSize]),g=groundOf(src),u=(g.x-from.p.x)/from.p.width,v=(g.y-from.p.y)/from.p.height,grow=before&&before.w>0?Math.sqrt(src.w*src.h)/Math.sqrt(before.w*before.h):1,applied=[];
 // each size keeps its own scale: the destination grows or shrinks by the same proportion as the source just did
 for(const s of SIZES.slice(0,3)){if(s===fromSize)continue;const t=c.variants[s].transforms[productId];if(!t)continue;const to=sceneOf(templates[s],state.profiles[s]),ground={x:to.p.x+u*to.p.width,y:clamp(to.p.y+v*to.p.height,to.safe.top+to.marginTop,to.safe.bottom)},core=placeAt(to,info.aspect,ground,Math.sqrt(t.w*t.h)*grow,src.rotation);Object.assign(t,{x:core.x,y:core.y,w:core.w,h:core.h,rotation:core.rotation});t.locks={...t.locks,position:!!src.locks?.position,scale:!!src.locks?.scale,rotation:!!src.locks?.rotation};applied.push(s);}return applied;}
