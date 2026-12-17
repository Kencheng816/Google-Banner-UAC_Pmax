import {createHbnShadowEngine} from './hbn-shadow.mjs';
// HBN v1.6.1 source engine remains independent from PMAX project state.
const engines=new Map();
export function engineFor(width,height){const key=`${width}x${height}`;if(!engines.has(key))engines.set(key,createHbnShadowEngine(width,height));return engines.get(key);}
// Every product casts a shadow by default, towards the upper right (投影右上). Feathering is on: bnNearSoft softens the
// edge right at the product's foot (the engine's own default leaves it at 0.7 px, which shows the sole's outline as
// jagged spikes) and softness 1.3 softens the whole shadow. The argument is kept for older callers.
export const defaultShadow=()=>({enabled:true,mode:'smart',colorMode:'auto',color:'#603722',lightAngle:-135,lengthPercent:40,opacity:.66,softness:1.15,spread:1,darken:.48,bnBlur:1,bnNearSoft:5,bnContact:1,fanAngle:25,angle:90,length:18,blur:12});
// Old archives retain their exact card-shadow settings rather than silently becoming smart shadows.
export function shadowSettings(raw,silhouette=false){const base=defaultShadow(silhouette);if(!raw)return base;const legacy=!raw.mode;return {...base,...(legacy?{mode:'card',colorMode:'manual'}:{}),...raw};}
// The shadow that is actually drawn: settings the user changed (locks.shadow) or a legacy card shadow are kept;
// anything else follows the current default, so untouched groups pick up default changes.
export function effectiveShadow(t){const raw=t?.shadow;return raw&&(t.locks?.shadow||!raw.mode)?shadowSettings(raw,true):defaultShadow();}
export function hbnGeometry(t){return {x:t.x,y:t.y+t.h/2,w:t.w,h:t.h,rotation:t.rotation};}
export function hbnOptions(s){return {mode:s.mode==='ground'?'ground':'smart',colorProfile:'scene-v15',colorMode:s.colorMode,manualColor:s.color,lightOverride:true,lightAngle:s.lightAngle,lengthOverride:true,lengthPercent:s.lengthPercent,opacity:s.opacity,softness:s.softness,spread:s.spread,darken:s.darken,bnBlur:s.bnBlur,bnNearSoft:s.bnNearSoft,bnContact:s.bnContact,fanOverride:true,fanAngle:s.fanAngle};}
function rect(l,o={}){if(!l)return null;const w=o.w??l.width,h=o.h??l.height,x=(o.x??l.centerX??(l.x+w/2))-w/2,y=(o.y??l.centerY??(l.y+h/2))-h/2;return {x,y,width:w,height:h};}
export function protectionConfig(template,v,dateVisible){const l=template.layers;const logo=Object.keys(l).find(k=>k.includes('_LOGO_'));return {title:rect(l['主標'],v.text['主標']),subtitle:rect(l['副標'],v.text['副標']),legal:dateVisible?rect(l['日期'],v.text['日期']):null,cta:rect(l[logo])};}
const boundsCache=new WeakMap();
function alphaBounds(layer){if(boundsCache.has(layer))return boundsCache.get(layer);const {width:w,height:h}=layer,d=layer.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(d[(y*w+x)*4+3]<=3)continue;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}const b=x1<0?null:{x0,y0,x1,y1};boundsCache.set(layer,b);return b;}
export function shadowOutside(layer,p){const b=alphaBounds(layer);return !!b&&(b.x0<p.x||b.y0<p.y||b.x1>=p.x+p.width||b.y1>=p.y+p.height);}
// The outline that casts the shadow is the product AS IT STANDS on the canvas: rotated first, then projected. The
// light direction therefore never turns with the product, and a tilted product touches the ground at its lowest corner.
// A full-frame (box-shaped) image has no transparent margin, so it is padded and its rectangle is the outline.
const standCache=new Map();
function standing(item){const t=item.t,rot=((Math.round((t.rotation||0)*10)/10)%360+360)%360,plain=rot===0&&item.meta.silhouette;if(plain)return {key:item.assetHash,image:item.meta.bitmap,geometry:hbnGeometry({...t,rotation:0})};
 const rad=rot*Math.PI/180,co=Math.abs(Math.cos(rad)),si=Math.abs(Math.sin(rad)),bw=t.w*co+t.h*si,bh=t.w*si+t.h*co,key=`${item.assetHash}@${rot}`;let entry=standCache.get(key);
 if(!entry){const sw=item.meta.width,sh=item.meta.height,k=Math.min(1,900/Math.max(sw*co+sh*si,sw*si+sh*co)),pad=3,cw=Math.max(8,Math.ceil((sw*co+sh*si)*k)+pad*2),ch=Math.max(8,Math.ceil((sw*si+sh*co)*k)+pad*2),canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;const g=canvas.getContext('2d');g.translate(cw/2,ch/2);g.rotate(rot*Math.PI/180);g.drawImage(item.meta.bitmap,-sw*k/2,-sh*k/2,sw*k,sh*k);entry={canvas,fx:cw/(cw-pad*2),fy:ch/(ch-pad*2)};standCache.set(key,entry);if(standCache.size>12)standCache.delete(standCache.keys().next().value);}
 const w=bw*entry.fx,h=bh*entry.fy;return {key,image:entry.canvas,geometry:{x:t.x,y:t.y+h/2,w,h,rotation:0}};}
export function paintSmart(ctx,engine,item,config,p){const s=effectiveShadow(item.t);if(!s.enabled)return null;if(s.mode==='card'){paintCard(ctx,engine,item.t,s,config);return null;}const src=standing(item);engine.prepareBitmap(src.key,src.image);const contour=engine.inspectNativeContour(src.key);if(!contour?.supported||contour.empty)return {warning:'這張圖無法計算影子輪廓'};engine.paint(ctx,src.geometry,hbnOptions(s),config,src.key,{});return null;/* the shadow may leave P (HBN rule); only the product is bounded */}

function paintCard(ctx,engine,t,s,config){
 const layer=document.createElement('canvas');layer.width=ctx.canvas.width;layer.height=ctx.canvas.height;const g=layer.getContext('2d');
 const a=s.angle*Math.PI/180,hex=s.colorMode==='auto'?engine.calibratedDarken(engine.referenceColor(hbnGeometry(t)),s.darken):(/^#[0-9a-f]{6}$/i.test(s.color)?s.color:'#603722');
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 g.save();g.translate(t.x,t.y);g.rotate(t.rotation*Math.PI/180);g.shadowOffsetX=Math.cos(a)*s.length;g.shadowOffsetY=Math.sin(a)*s.length;g.shadowBlur=s.blur;g.shadowColor=`rgba(${rgb.join(',')},${s.opacity})`;g.fillStyle='#fff';g.fillRect(-t.w/2,-t.h/2,t.w,t.h);g.shadowColor='transparent';g.globalCompositeOperation='destination-out';g.fillRect(-t.w/2,-t.h/2,t.w,t.h);g.restore();
 g.save();g.globalCompositeOperation='destination-out';for(const r of engine.protectedRects(config)){g.fillStyle='#000';g.fillRect(r.x-2,r.y-2,r.w+4,r.h+4);}g.restore();ctx.drawImage(layer,0,0);return layer;
}
