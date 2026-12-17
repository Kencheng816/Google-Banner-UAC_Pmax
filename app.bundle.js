/* Generated from src/*.mjs by tools/build_offline.py. Do not edit directly. */
(()=>{
"use strict";
const O=(()=>{
// Static transport shared by file:// and HTTPS. No fetch/XHR, server or CDN.
const pending = new Map();
function decodeBlob(base64, mime='application/octet-stream') {
  const raw = atob(base64), bytes = new Uint8Array(raw.length);
  for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  return new Blob([bytes],{type:mime});
}
function mimeFor(name) {
  const extension=String(name).split('.').pop().toLowerCase();
  return ({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',avif:'image/avif',gif:'image/gif',svg:'image/svg+xml',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})[extension] || 'application/octet-stream';
}
function workbookBlob() {
  if (!globalThis.PMAX_BOOT?.workbook) throw Error('離線工單資料缺失，請完整解壓縮');
  return decodeBlob(globalThis.PMAX_BOOT.workbook,mimeFor('xlsx'));
}
// Each asset script registers only its own immutable byte payload. No base64 image is drawn directly.
globalThis.PMAXOfflineData = Object.freeze({receive(hash,base64){
  const task=pending.get(hash);
  if(task) task.accept(base64);
}});
function loadPack(asset) {
  if (!asset || !/^[0-9a-f]{64}$/.test(asset.hash)) return Promise.reject(Error('無效素材 Hash'));
  const hash=asset.hash;
  if (pending.has(hash)) return pending.get(hash).promise;
  const script=document.createElement('script');
  script.async=true;
  script.src=`offline-data/blobs/${hash}.js`;
  let resolve,reject,received=false,settled=false,timer;
  const promise=new Promise((res,rej)=>{resolve=res;reject=rej;});
  const finish=(err,blob)=>{
    if(settled)return;settled=true;clearTimeout(timer);pending.delete(hash);script.remove();
    if(err)reject(err);else resolve(blob);
  };
  pending.set(hash,{promise,accept(base64){
    if(settled||received)return;received=true;
    try {const blob=decodeBlob(base64,mimeFor(asset.name));if(blob.size!==asset.bytes)throw Error('素材容量不符 '+asset.name);finish(null,blob);}
    catch(e){finish(e);}
  }});
  script.onerror=()=>finish(Error('離線素材檔缺失 '+asset.name+'，請完整解壓縮')); 
  script.onload=()=>{if(!received)finish(Error('離線素材未註冊 '+asset.name));};
  timer=setTimeout(()=>finish(Error('離線素材讀取逾時 '+asset.name)),30000);
  try{document.head.append(script);}catch(e){finish(e);}
  return promise;
}

return Object.freeze({decodeBlob,mimeFor,workbookBlob,loadPack});
})();
const HBN=(()=>{
/* SP HBN shadow adapter v1.6.
 * Inspired by TicketComposer v3.6's background-tint policy and contact/ground-line
 * separation. Pure image synthesis: shadow can leave P, protected HBN content cannot
 * be darkened. The same paint() is used by DOM previews and exported Canvas PNG.
 */
function createHbnShadowEngine(width,height){
'use strict';
const W=width,H=height;
if(!Number.isInteger(W)||!Number.isInteger(H)||W<=0||H<=0||W*H>2000000)throw Error("Invalid shadow canvas");
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const DEFAULT=Object.freeze({colorProfile:'legacy',lengthOverride:false,lengthPercent:40,mode:'smart',colorMode:'auto',manualColor:'#603722',darken:.53,opacity:.58,softness:1,spread:1,angle:22,distance:13,groundLine:.87,bnBlur:1,bnNearSoft:0,bnContact:1,bnSquash:.32,lightOverride:false,lightAngle:0,fanOverride:false,fanAngle:25});
const LIMITS=Object.freeze({darken:[.18,.88],opacity:[0,1],softness:[.3,2.5],spread:[.4,2.2],angle:[-180,180],distance:[0,90],groundLine:[.35,.99],bnBlur:[0,2],bnNearSoft:[0,30],bnContact:[0,1.5],bnSquash:[.2,.7],lightAngle:[-180,180],fanAngle:[10,50],lengthPercent:[5,120]});
const MODES=['smart','smart-v15','smart-v13','smart-v12','smart-v11','smart-v10','smart-v07','natural','ground','bncast','off'];
let backgroundPixels=null;
let backgroundUrl=null;

const alphaCache=new Map();
const silhouetteCache=new Map();
const nativeContourCache=new Map(); // v1.1: source-PNG pixel coordinates, never pre-resized
const tintedCache=new Map();

// LRU of finished shadows. Large blurred canvases must not be recomputed when
// unrelated UI, overlays or selection change. Limit to ~20 MB of pixels.
const paintedCache=new Map();
const sourceIds=new Map();
let nextSourceId=1,backgroundGeneration=0;
function sourceId(src){
  if(!src)return 0;
  if(!sourceIds.has(src)){
    sourceIds.set(src,nextSourceId++);
    if(sourceIds.size>64)sourceIds.delete(sourceIds.keys().next().value);
  }
  return sourceIds.get(src);
}
function rememberPaint(key,layer){
  paintedCache.set(key,layer);
  if(paintedCache.size>3)paintedCache.delete(paintedCache.keys().next().value);
}

function prepareBitmap(src,image){
  if(alphaCache.has(src)&&nativeContourCache.has(src))return;
        const ratio=Math.min(1,240/Math.max((image.naturalWidth||image.width),(image.naturalHeight||image.height)));
        const w=Math.max(1,Math.round((image.naturalWidth||image.width)*ratio));
        const h=Math.max(1,Math.round((image.naturalHeight||image.height)*ratio));
        const c=document.createElement('canvas');c.width=w;c.height=h;
        const cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(image,0,0,w,h);
        const bytes=cx.getImageData(0,0,w,h).data;
        const profile=[];
        for(let x=0;x<w;x++){
          let bottom=-1;
          for(let y=h-1;y>=0;y--){if(bytes[(y*w+x)*4+3]>32){bottom=y;break;}}
          profile.push(bottom<0?null:{u:x/Math.max(1,w-1),v:bottom/Math.max(1,h-1)});
        }
        // The historical 240px analysis above is kept intact for v1.0 and
        // earlier shadow pixels. The NEW smart projection must instead erode
        // native PNG alpha *before* display scaling, by precisely one source px.
        // CORS/large assets fall back safely; existing source paths still work.
        nativeContourCache.delete(src);
        nativeContourCache.set(src,buildNativeLowerContour(image));
        // Bounded native canvases: editing many high-resolution source PNGs
        // must not retain all their RGBA masks for the entire browser session.
        while(nativeContourCache.size>1&&(nativeContourCache.size>3||[...nativeContourCache.values()].reduce((n,p)=>n+(p.width||0)*(p.height||0),0)>3000000)){
          const oldest=nativeContourCache.keys().next().value;
          nativeContourCache.delete(oldest);alphaCache.delete(oldest);silhouetteCache.delete(oldest);for(const key of tintedCache.keys())if(key.startsWith(oldest+"|"))tintedCache.delete(key);
        }
        alphaCache.set(src,profile);silhouetteCache.set(src,c);paintedCache.clear();
}
function setBackground(image,key){
  if(backgroundUrl===key&&backgroundPixels)return;
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,W,H);
  backgroundPixels=ctx.getImageData(0,0,W,H).data;
  backgroundUrl=key;backgroundGeneration++;paintedCache.clear();
}
/**
 * v1.1 SOURCE-PIXEL silhouette contract:
 * 1. Work with the full decoded PNG pixel grid (including transparent padding).
 * 2. Locate the visible alpha bounds, not the square image bounds.
 * 3. Erode the *whole* opaque body by a disk of radius one source pixel (4-neighbours).
 * 4. Extract only the original eroded boundary lying in the LOWER half of the
 *    visible body. Do not crop *before* erosion, which would add a fake midline.
 * 5. Preserve source coordinates when mapping the contour into the HBN scene.
 * A one-pixel leg cannot survive erosion; only the foot contact profile may
 * use a narrowly scoped original-alpha fallback, never the cast outline.
 */
function buildNativeLowerContour(image){
  const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
  const pixels=width*height;
  if(!width||!height||pixels>12000000)
    return {supported:false,reason:'native-resolution-limit',width,height};
  const source=document.createElement('canvas');source.width=width;source.height=height;
  const sc=source.getContext('2d',{willReadFrequently:true});sc.drawImage(image,0,0);
  const rgba=sc.getImageData(0,0,width,height).data;
  const solid=new Uint8Array(pixels);
  let minX=width,minY=height,maxX=-1,maxY=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=y*width+x;
    if(rgba[k*4+3]<=32)continue;
    solid[k]=1;
    if(x<minX)minX=x;if(x>maxX)maxX=x;
    if(y<minY)minY=y;if(y>maxY)maxY=y;
  }
  if(maxX<0)return {supported:true,empty:true,width,height};
  const lowerStart=Math.floor((minY+maxY)/2);
  const eroded=new Uint8Array(pixels);
  // A four-neighbour radius-one erosion: ONE pixel on the source PNG grid.
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const k=y*width+x;
    if(solid[k]&&solid[k-1]&&solid[k+1]&&solid[k-width]&&solid[k+width])eroded[k]=1;
  }
  // v1.2: retain a tight source-resolution mask for projecting the WHOLE
  // one-pixel-eroded body onto the floor. This is deliberately not the lower
  // half mask still used by the pixel-compatible v1.1 renderer.
  const tightW=maxX-minX+1,tightH=maxY-minY+1;
  const bodyAlpha=new Uint8Array(tightW*tightH);
  for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
    bodyAlpha[(y-minY)*tightW+(x-minX)]=eroded[y*width+x]?255:0;
  }
  const imageData=sc.createImageData(width,height);
  const fillData=sc.createImageData(width,height);
  const contour=imageData.data;
  let contourCount=0;
  const contourPoints=[];
  const feet=new Array(width).fill(null);
  for(let y=lowerStart;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
    const k=y*width+x;
    if(eroded[k]){
      // Filled *interior* bounded by the 1-source-pixel inset contour.
      // Fade the artificial y=lowerStart cut line rather than projecting a
      // hard horizontal strip across the product's lower half.
      const fade=clamp((y-lowerStart)/Math.max(2,(maxY-lowerStart)*.22),0,1);
      const q=k*4;fillData.data[q]=255;fillData.data[q+1]=255;
      fillData.data[q+2]=255;fillData.data[q+3]=Math.round(255*fade);
      feet[x]=y;
      if(!eroded[k-1]||!eroded[k+1]||!eroded[k-width]||!eroded[k+width]){
        const p=k*4;contour[p]=255;contour[p+1]=255;
        contour[p+2]=255;contour[p+3]=255;contourCount++;
        contourPoints.push(x,y);
      }
    }
  }
  // Extremely thin legs: salvage a contact anchor only, not an un-eroded cast.
  // Scan columns without usable eroded foot pixels for their native source floor.
  let thinFootFallback=0;
  for(let x=minX;x<=maxX;x++){
    if(feet[x]!=null)continue;
    for(let y=maxY;y>=lowerStart;y--){
      if(solid[y*width+x]){feet[x]=y;thinFootFallback++;break;}
    }
  }
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  canvas.getContext('2d').putImageData(imageData,0,0);
  const lowerFill=document.createElement('canvas');lowerFill.width=width;lowerFill.height=height;
  lowerFill.getContext('2d').putImageData(fillData,0,0);
  return {supported:true,empty:!contourCount,width,height,
    bounds:{minX,minY,maxX,maxY},lowerStart,insetPx:1,contourCount,
    thinFootFallback,feet,canvas,lowerFill,contourPoints,bodyAlpha,tightW,tightH};
}
function nativeFootPoint(g,profile,x,y){
  const px=(x+.5)/profile.width*g.w-g.w/2;
  const py=(y+.5)/profile.height*g.h-g.h/2;
  const a=(g.rotation||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return {x:g.x+px*c-py*s,y:g.y-g.h/2+px*s+py*c};
}
function drawNativeContact(ctx,g,s,color,src,profile,cast){
  if(!profile||!profile.supported||profile.empty||!profile.bounds)return false;
  const {feet,bounds,width}=profile;
  const minFloor=bounds.maxY-Math.max(2,(bounds.maxY-bounds.minY)*.085);
  const sampleStep=Math.max(1,Math.ceil(width/450));
  const segments=[];let active=[];
  for(let x=bounds.minX;x<=bounds.maxX+sampleStep;x+=sampleStep){
    const y=x<=bounds.maxX?feet[x]:null;
    if(y==null||y<minFloor){
      if(active.length>1)segments.push(active);active=[];
    }else active.push(nativeFootPoint(g,profile,x,y));
  }
  if(active.length>1)segments.push(active);
  if(!segments.length)return false;
  const rgb=toRgb(color).join(',');
  const visibleH=(bounds.maxY-bounds.minY+1)/profile.height*g.h;
  const reach=(1-s.groundLine)*Math.min(35,visibleH*.28);
  for(const layer of [{blur:1.2,width:2.9,alpha:.62,offset:0},
                      {blur:3.7,width:7,alpha:.23,offset:.5},
                      {blur:7.5,width:12,alpha:.10,offset:1}]){
    ctx.save();ctx.filter=`blur(${layer.blur*s.softness}px)`;
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.lineWidth=layer.width*s.softness;
    ctx.strokeStyle=`rgba(${rgb},${clamp(s.opacity*layer.alpha,0,.95)})`;
    for(const segment of segments){
      ctx.beginPath();segment.forEach((p,i)=>{
        const x=p.x+cast.x*s.distance*layer.offset*.13;
        const y=p.y+cast.y*s.distance*layer.offset*.13+reach*layer.offset;
        if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
      });ctx.stroke();
    }
    ctx.restore();
  }
  return true;
}

function drawContactContour(ctx,g,s,color,source){
  const profile=alphaCache.get(source);
  if(!profile||!profile.length)return false;
  // The alpha-defined bottom envelope only creates contact where source pixels
  // plausibly reach the floor (e.g. TV legs instead of its suspended screen).
  const segments=[];let current=[];
  for(const point of [...profile,null]){
    if(!point||point.v<.85){if(current.length>1)segments.push(current);current=[];continue;}
    current.push({x:g.x-g.w/2+point.u*g.w,y:g.y-g.h+point.v*g.h+1});
  }
  if(current.length>1)segments.push(current);
  if(!segments.length)return false;
  const rgb=toRgb(color).join(',');
  const angle=s.angle*Math.PI/180;
  const reach=(1-s.groundLine)*Math.min(35,g.h*.28);
  for(const layer of [{blur:1.4,width:3.7,alpha:.63,offset:0},
                      {blur:4.2,width:8.5,alpha:.24,offset:.5},
                      {blur:8,width:14,alpha:.11,offset:1}]){
    ctx.save();ctx.filter=`blur(${layer.blur*s.softness}px)`;
    ctx.strokeStyle=`rgba(${rgb},${clamp(s.opacity*layer.alpha,0,.95)})`;
    ctx.lineWidth=layer.width*s.softness;
    ctx.lineCap='round';ctx.lineJoin='round';
    for(const segment of segments){
      ctx.beginPath();segment.forEach((pt,index)=>{
        const x=pt.x+Math.cos(angle)*s.distance*layer.offset*.20;
        const y=pt.y+reach*layer.offset+Math.sin(angle)*s.distance*layer.offset*.12;
        if(index)ctx.lineTo(x,y);else ctx.moveTo(x,y);
      });ctx.stroke();
    }
    ctx.restore();
  }
  return true;
}
const hexRE=/^#[\da-fA-F]{6}$/;
const toRgb=v=>[1,3,5].map(i=>parseInt(v.slice(i,i+2),16));
const rgbHex=v=>'#'+v.map(x=>Math.round(clamp(x,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase();
function darken(color,rate=.53){
  // Oklab perceptual lightness reduction from TicketComposer's policy, calibrated
  // for this orange HBN background. Alpha is handled separately by the renderer.
  const linear=toRgb(hexRE.test(color)?color:'#F29B36').map(v=>{const c=v/255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);});
  const [r,g,b]=linear;
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  const L=(.2104542553*l+.793617785*m-.0040720468*s)*clamp(rate,.18,.88);
  const a=(1.9779984951*l-2.428592205*m+.4505937099*s)*.70;
  const bb=(.0259040371*l+.7827717662*m-.808675766*s)*.70;
  const ll=Math.pow(L+.3963377774*a+.2158037573*bb,3),mm=Math.pow(L-.1055613458*a-.0638541728*bb,3),ss=Math.pow(L-.0894841775*a-1.291485548*bb,3);
  const output=[4.0767416621*ll-3.3077115913*mm+.2309699292*ss,-1.2684380046*ll+2.6097574011*mm-.3413193965*ss,-.0041960863*ll-.7034186147*mm+1.707614701*ss];
  return rgbHex(output.map(v=>255*(v<=.0031308?12.92*v:1.055*Math.pow(Math.max(v,0),1/2.4)-.055)));
}
function sanitize(raw){
  const out={...DEFAULT};
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
  if(MODES.includes(raw.mode))out.mode=raw.mode;
  if(['auto','manual'].includes(raw.colorMode))out.colorMode=raw.colorMode;
  if(raw.colorProfile==='scene-v15')out.colorProfile='scene-v15';
  if(hexRE.test(raw.manualColor||''))out.manualColor=raw.manualColor;
  if(typeof raw.lightOverride==='boolean')out.lightOverride=raw.lightOverride;
  if(typeof raw.fanOverride==='boolean')out.fanOverride=raw.fanOverride;
  if(typeof raw.lengthOverride==='boolean')out.lengthOverride=raw.lengthOverride;
  for(const [key,[min,max]] of Object.entries(LIMITS))if(typeof raw[key]==='number'&&Number.isFinite(raw[key]))out[key]=clamp(raw[key],min,max);
  return out;
}
function sanitizeMap(map,ids){
  const safe={};
  for(const id of ids)safe[id]=sanitize(map&&Object.prototype.hasOwnProperty.call(map,id)?map[id]:null);
  return safe;
}
function referenceColor(geo){
  if(!backgroundPixels)return '#F4A63E';
  const cx=Math.round(clamp(geo.x,0,W-1)),cy=Math.round(clamp(geo.y+5,0,H-1));
  const values=[[],[],[]];
  // Local median resists small highlights and dark specks; never samples text/CTA.
  for(let dy=-9;dy<=9;dy+=3)for(let dx=-12;dx<=12;dx+=4){
    const x=Math.round(clamp(cx+dx,0,W-1)),y=Math.round(clamp(cy+dy,0,H-1));
    const index=(y*W+x)*4,a=backgroundPixels[index+3]/255;
    if(a<.15)continue;
    for(let k=0;k<3;k++)values[k].push(backgroundPixels[index+k]);
  }
  if(!values[0].length)return '#F4A63E';
  return rgbHex(values.map(v=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)]));
}
// v1.5 color calibration: examples supplied by the designer.
// They are anchor colors, NOT a promise that two samples determine every hue.
// Unseen colors smoothly fall back to the prior Oklab darkening algorithm.
const COLOR_ANCHORS=Object.freeze([
  Object.freeze({background:'#FFA200',shadow:'#A03009'}),
  Object.freeze({background:'#D0011B',shadow:'#65000E'})
]);
function colorToLab(hex){
  const [r,g,b]=toRgb(hex).map(v=>{const t=v/255;return t<=.04045?t/12.92:Math.pow((t+.055)/1.055,2.4);});
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const ss=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*ss,
          1.9779984951*l-2.428592205*m+.4505937099*ss,
          .0259040371*l+.7827717662*m-.808675766*ss];
}
function labToColor([L,a,b]){
  const l=Math.pow(L+.3963377774*a+.2158037573*b,3);
  const m=Math.pow(L-.1055613458*a-.0638541728*b,3);
  const ss=Math.pow(L-.0894841775*a-1.291485548*b,3);
  const lin=[4.0767416621*l-3.3077115913*m+.2309699292*ss,
    -1.2684380046*l+2.6097574011*m-.3413193965*ss,
    -.0041960863*l-.7034186147*m+1.707614701*ss];
  return rgbHex(lin.map(v=>{v=clamp(v,0,1);return 255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055);}));
}
function calibratedDarken(source,rate=.53){
  const hex=hexRE.test(source)?source.toUpperCase():'#F29B36';
  const strength=clamp(rate,.18,.88);
  // Exactly reproduce provided color pairs at the default strength.
  if(Math.abs(strength-.53)<1e-8){
    const match=COLOR_ANCHORS.find(a=>a.background===hex);
    if(match)return match.shadow;
  }
  const origin=colorToLab(hex);
  const baseline=colorToLab(darken(hex,strength));
  const candidates=COLOR_ANCHORS.map(anchor=>{
    const reference=colorToLab(anchor.background);
    const distance=Math.hypot(origin[0]-reference[0],origin[1]-reference[1],origin[2]-reference[2]);
    const base=colorToLab(darken(anchor.background,.53)),target=colorToLab(anchor.shadow);
    const influence=Math.exp(-Math.pow(distance/.18,2));
    return {influence,delta:target.map((v,i)=>v-base[i])};
  });
  const sum=candidates.reduce((t,a)=>t+a.influence,0);
  // For unsupported hues, don't pretend two reddish samples are sufficient.
  if(sum<.012)return darken(hex,strength);
  const influence=Math.min(1,sum);
  const weighted=[0,1,2].map(i=>candidates.reduce((t,a)=>t+a.influence*a.delta[i],0)/sum);
  const output=baseline.map((v,i)=>v+weighted[i]*influence);
  return labToColor(output);
}
function resolvedColor(geo,options){
  const s=sanitize(options);
  if(s.colorMode==='manual')return s.manualColor;
  const background=referenceColor(geo);
  return s.colorProfile==='scene-v15'?calibratedDarken(background,s.darken):darken(background,s.darken);
}
function protectedRects(config){
  if(!config)return [];
  return [config.title,config.subtitleBg,config.subtitle,config.legal,config.cta]
    .filter(Boolean).map(p=>({x:p.x,y:p.y,w:p.width,h:p.height}));
}
function applyProtection(ctx,config){
  const rects=protectedRects(config);
  ctx.save();ctx.globalCompositeOperation='destination-out';
  // Feather a little *outside* the hard protected rectangle; the inner box
  // is fully cleared afterwards so its pixels are never darkened.
  for(const r of rects){
    ctx.filter='blur(7px)';ctx.fillStyle='rgba(0,0,0,1)';
    ctx.fillRect(r.x-4,r.y-4,r.w+8,r.h+8);
    ctx.filter='none';ctx.fillRect(r.x-2,r.y-2,r.w+4,r.h+4);
  }
  ctx.restore();
}
function ellipse(ctx,x,y,rx,ry,color,opacity,blur=0,angle=0){
  if(rx<.5||ry<.5||opacity<=0)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.scale(rx,ry);
  const gradient=ctx.createRadialGradient(0,0,.04,0,0,1);
  gradient.addColorStop(0,`rgba(${toRgb(color).join(',')},${clamp(opacity,0,.95)})`);
  gradient.addColorStop(.55,`rgba(${toRgb(color).join(',')},${clamp(opacity*.55,0,.95)})`);
  gradient.addColorStop(1,`rgba(${toRgb(color).join(',')},0)`);
  ctx.fillStyle=gradient;ctx.beginPath();ctx.ellipse(0,0,1,1,0,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawGroundLine(ctx,g,s,color,source){
  // Thin contact bridge remains physically attached to the bottom of the object.
  // groundLine only changes the *secondary reach*, not shadow alpha or thickness.
  const baseline=clamp(s.groundLine,.35,.99);
  const reach=(1-baseline)*Math.min(g.h*.29,34);
  const x=g.x+Math.cos(s.angle*Math.PI/180)*s.distance*.28;
  if(!drawContactContour(ctx,g,s,color,source))
    ellipse(ctx,g.x,g.y+1,Math.max(4,g.w*.37*s.spread),Math.max(2,g.h*.018*s.softness),color,s.opacity*.53);
  ellipse(ctx,x,g.y+2+reach,Math.max(9,g.w*.52*s.spread),Math.max(4,7*s.softness),color,s.opacity*.22);
}
// BN editor inspired cast: alpha silhouette -> flattened/sheared projection,
// progressive near/far blur, fade at the far end + independent contact layer.
// The code is adapted to our per-asset settings, automatic HBN bg tint and masks.
function tintSilhouette(src,color){
  const key=src+'|'+color;
  if(tintedCache.has(key))return tintedCache.get(key);
  const silhouette=silhouetteCache.get(src);if(!silhouette)return null;
  const c=document.createElement('canvas');c.width=silhouette.width;c.height=silhouette.height;
  const t=c.getContext('2d');t.drawImage(silhouette,0,0);
  t.globalCompositeOperation='source-in';t.fillStyle=color;t.fillRect(0,0,c.width,c.height);
  tintedCache.set(key,c);
  if(tintedCache.size>32)tintedCache.delete(tintedCache.keys().next().value);
  return c;
}
function bnProjection(ctx,g,s,color,src,{withContact=true,castWeight=1,castLength=1}={}){
  const tint=tintSilhouette(src,color);
  if(!tint){if(withContact)drawGroundLine(ctx,g,s,color,src);return false;}
  const rad=clamp(s.angle,-90,90)*Math.PI/180;
  // The BN reference uses a squash/shear projection, NOT a second full-size
  // product image. The zero-angle center fades the cast but retains contact.
  const shear=Math.tan(rad*.55)*s.spread*castLength;
  const castAlpha=Math.min(1,Math.abs(s.angle)/15);
  const rot=(g.rotation||0)*Math.PI/180;
  const midX=g.x,footY=g.y;
  const base=document.createElement('canvas');base.width=ctx.canvas.width;base.height=ctx.canvas.height;
  const t=base.getContext('2d');
  t.save();t.translate(midX,footY);
  t.transform(1,0,shear,s.bnSquash,0,0);
  if(rot){t.translate(0,-g.h/2);t.rotate(rot);t.translate(0,g.h/2);}
  t.drawImage(tint,-g.w/2,-g.h,g.w,g.h);t.restore();
  const scratch=document.createElement('canvas');scratch.width=ctx.canvas.width;scratch.height=ctx.canvas.height;
  const bctx=scratch.getContext('2d');
  const RGB=toRgb(color).join(',');
  const bands=4;
  // In the original BN plugin there are 12 distance bands; four are used here
  // for responsive 1200×360 canvas editing, with the same progressive principle.
  for(let i=0;i<bands;i++){
    const u=i/(bands-1),blur=(1+24*u*u)*s.bnBlur+s.bnNearSoft*(1-u);
    bctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    bctx.filter=blur>0?'blur('+blur.toFixed(1)+'px)':'none';
    bctx.drawImage(base,0,0);bctx.filter='none';
    // Distance-dependent fade: preserve more weight near contact.
    const tipX=-shear*g.h,tipY=-s.bnSquash*g.h;
    const start=(i===0?0:(i-1)/bands),end=(i===bands-1?1:(i+2)/bands);
    bctx.save();bctx.globalCompositeOperation='destination-in';
    const grad=bctx.createLinearGradient(midX+tipX*start,footY+tipY*start,midX+tipX*end,footY+tipY*end);
    if(i===0){grad.addColorStop(0,'#fff');grad.addColorStop(1,'transparent');}
    else if(i===bands-1){grad.addColorStop(0,'transparent');grad.addColorStop(1,'#fff');}
    else{grad.addColorStop(0,'transparent');grad.addColorStop(.5,'#fff');grad.addColorStop(1,'transparent');}
    bctx.fillStyle=grad;bctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);bctx.restore();
    ctx.save();ctx.globalAlpha=clamp(s.opacity*castAlpha*.36*castWeight,0,1);
    ctx.drawImage(scratch,0,0);ctx.restore();
  }
  // Contact is a separate artistic layer. BN's near-foot-softness and contact
  // strength intentionally do not modify background tint or protected regions.
  if(withContact&&s.bnContact>0){
    const contact={...s,opacity:clamp(s.opacity*s.bnContact,0,1),softness:s.softness+0.04*s.bnNearSoft};
    drawGroundLine(ctx,g,contact,color,src);
  }
  return true;
}
/**
 * v0.7 smart shadow = a single contact layer plus *weighted* ambient and cast.
 * The v0.6 natural and bncast renderer paths remain deliberately unchanged
 * for legacy documents. No second complete ground/contact layer is stacked.
 * Angle controls the continuum: neutral light looks soft, side light casts.
 */
function smartProjection(ctx,g,s,color,src){
  const angle=Math.abs(clamp(s.angle,-90,90));
  const castMix=clamp(angle/65,0,1);
  const a=s.angle*Math.PI/180;
  const len=s.distance;
  // Soft floor illumination is reduced as directional silhouette projection grows.
  // This is only a supporting ambient layer, NOT v0.6 natural shadow at full power.
  const ambientAlpha=s.opacity*(.18-.105*castMix);
  ellipse(ctx,
    g.x+Math.cos(a)*len*.38,
    g.y+3+Math.sin(a)*len*.14,
    Math.max(7,g.w*(.52+.05*(1-castMix))*s.spread+len*.2),
    Math.max(4,g.w*.072*s.softness),
    color,ambientAlpha
  );
  // The BN alpha-silhouette part is reserved for directional cast only.
  // If silhouette loading fails, ambient + contact still provide usable shadow.
  if(castMix>0){
    // Only the broad, blurred projection uses half resolution. The thin contact
    // contour remains full resolution for sharp refrigerator feet / TV stands.
    const scale=.5;
    const layer=document.createElement('canvas');layer.width=W*scale;layer.height=H*scale;
    const projection={...g,x:g.x*scale,y:g.y*scale,w:g.w*scale,h:g.h*scale};
    const opts={...s,bnBlur:s.bnBlur*scale,bnNearSoft:s.bnNearSoft*scale};
    bnProjection(layer.getContext('2d'),projection,opts,color,src,{withContact:false,
      castWeight:.2+.64*castMix,castLength:clamp(s.distance/13,0,3)});
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(layer,0,0,W,H);ctx.restore();
  }
  // Exactly one contact band, including the user's advanced BN contact setting.
  if(s.bnContact>0){
    const contact={...s,opacity:clamp(s.opacity*s.bnContact,0,1),softness:s.softness+.04*s.bnNearSoft};
    drawGroundLine(ctx,g,contact,color,src);
  }
}
// v1.0: global-light perspective projection. This ONLY applies to `smart`;
// v0.9 `natural` and `bncast` render paths remain byte-for-byte unchanged.
// Light angle: 0=from back -> cast front, -120=from left -> cast right/back,
// +120=from right -> cast left/back. Fan spread depends on horizon/front gap,
// not on cast direction. This is an artistic perspective heuristic, not ray tracing.
function spreadAngle(horizon,front){
  const h=Number(horizon),f=Number(front);
  if(!Number.isFinite(h)||!Number.isFinite(f))return 25;
  const gap=clamp((f-h)/300,0,1);
  return clamp(10+40*(1-gap),10,50);
}
function lightDirection(angle){
  const a=clamp(Number(angle)||0,-180,180)*Math.PI/180;
  return {x:-Math.sin(a),y:Math.cos(a)};
}
function effectiveLight(s,environment){
  return s.lightOverride?s.lightAngle:clamp(Number(environment?.light?.angle)||0,-180,180);
}
function effectiveFan(s,environment){
  return s.fanOverride?s.fanAngle:spreadAngle(environment?.horizon,environment?.front);
}
const smoothstep=t=>t*t*(3-2*t);
function distanceBandMask(ctx,origin,tip,index,count){
  // Adjacent triangular ramps sum to 1 along the projected distance.
  // Smooth crossfades avoid visible stripes between blur levels.
  const n=count-1,t=index/n;
  const before=Math.max(0,(index-1)/n),after=Math.min(1,(index+1)/n);
  const start=index===0?0:before,end=index===n?1:after;
  const grad=ctx.createLinearGradient(
    origin.x+(tip.x-origin.x)*start,origin.y+(tip.y-origin.y)*start,
    origin.x+(tip.x-origin.x)*end,origin.y+(tip.y-origin.y)*end);
  if(index===0){grad.addColorStop(0,'#fff');grad.addColorStop(1,'transparent');}
  else if(index===n){grad.addColorStop(0,'transparent');grad.addColorStop(1,'#fff');}
  else{
    grad.addColorStop(0,'transparent');
    grad.addColorStop((t-before)/(after-before),'#fff');
    grad.addColorStop(1,'transparent');
  }
  ctx.save();ctx.globalCompositeOperation='destination-in';ctx.fillStyle=grad;
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.restore();
}
function smartPerspectiveProjectionV10(ctx,g,s,color,src,environment){
  const tint=tintSilhouette(src,color);
  const lightAngle=effectiveLight(s,environment);
  const cast=lightDirection(lightAngle);
  const fan=effectiveFan(s,environment);
  const length=clamp(g.h*(.30+.20*s.bnSquash/.32)+s.distance*1.8,10,172);
  const crossX=cast.y,crossY=-cast.x;
  const rotate=Math.atan2(crossY,crossX);
  if(tint&&s.opacity>0){
    // Build exactly one full-resolution projection, with no repeated opaque
    // strips. Then downscale its broad blur; retain the final contact at full res.
    const base=document.createElement('canvas');base.width=W;base.height=H;
    const b=base.getContext('2d');
    const iw=tint.width,ih=tint.height,steps=144;
    for(let i=0;i<steps;i++){
      const u=(i+.5)/steps;
      const srcH=Math.max(1,ih/steps);
      const srcY=clamp((1-u)*ih-srcH/2,0,ih-srcH);
      const x=g.x+cast.x*length*u,y=g.y+cast.y*length*u;
      const width=g.w*.58*s.spread+2*length*u*Math.tan(fan*Math.PI/360);
      const stripH=length/steps*1.03;
      const falloff=Math.pow(1-smoothstep(u),1.15);
      b.save();b.translate(x,y);b.rotate(rotate);
      b.globalAlpha=clamp(s.opacity*.90*falloff,0,.95);
      b.drawImage(tint,0,srcY,iw,srcH,-width/2,-stripH/2,width,stripH);
      b.restore();
    }
    // Gaussian blur increases progressively with distance. Each band receives
    // a smooth distance mask, not a box clip (which causes horizontal steps).
    const quality=.5,n=5;
    const sheet=document.createElement('canvas');sheet.width=W*quality;sheet.height=H*quality;
    const bs=sheet.getContext('2d');bs.drawImage(base,0,0,sheet.width,sheet.height);
    const layer=document.createElement('canvas');layer.width=sheet.width;layer.height=sheet.height;
    const lc=layer.getContext('2d');
    lc.globalCompositeOperation='lighter';
    const origin={x:g.x*quality,y:g.y*quality};
    const tip={x:(g.x+cast.x*length)*quality,y:(g.y+cast.y*length)*quality};
    for(let band=0;band<n;band++){
      const u=band/(n-1),blur=((1.2+22*u*u)*s.bnBlur*s.softness+s.bnNearSoft*(1-u))*quality;
      const scratch=document.createElement('canvas');scratch.width=sheet.width;scratch.height=sheet.height;
      const sc=scratch.getContext('2d');
      sc.filter=blur>.01?`blur(${blur.toFixed(2)}px)`:'none';
      sc.drawImage(sheet,0,0);sc.filter='none';
      distanceBandMask(sc,origin,tip,band,n);
      lc.drawImage(scratch,0,0);
    }
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(layer,0,0,W,H);ctx.restore();
  }else{
    ellipse(ctx,g.x+cast.x*length*.2,g.y+cast.y*length*.2,
      Math.max(8,g.w*.55),Math.max(4,g.w*.1),color,s.opacity*.18);
  }
  // One high-resolution contact layer, not multiplied by the cast gradient.
  if(s.bnContact>0){
    const contact={...s,opacity:clamp(s.opacity*s.bnContact,0,1),softness:s.softness+.04*s.bnNearSoft,
      angle:Math.atan2(cast.y,cast.x)*180/Math.PI};
    drawGroundLine(ctx,g,contact,color,src);
  }
}
/** v1.1 source-resolution, inward-1px lower-contour cast. */
function smartPerspectiveProjection(ctx,g,s,color,src,environment){
  const profile=nativeContourCache.get(src);
  if(!profile||!profile.supported){
    // Safe, non-destructive fallback if native analysis is unavailable; note
    // that this fallback is NOT claimed to meet the source-1px contract.
    smartPerspectiveProjectionV10(ctx,g,s,color,src,environment);
    return;
  }
  if(profile.empty||s.opacity<=0)return;
  const cast=lightDirection(effectiveLight(s,environment));
  const fan=effectiveFan(s,environment);
  // A source PNG may have arbitrary transparent padding. Cast extent is based
  // on the actual alpha bounds, never on the transparent image rectangle.
  const visibleW=(profile.bounds.maxX-profile.bounds.minX+1)/profile.width*g.w;
  const visibleH=(profile.bounds.maxY-profile.bounds.minY+1)/profile.height*g.h;
  const length=clamp(visibleH*(.30+.20*s.bnSquash/.32)+s.distance*1.8,10,172);
  const quality=.5;
  const cw=Math.round(W*quality),ch=Math.round(H*quality);
  // Sweep the *eroded* lower-body mask into a single continuous cast.
  // Each source-row interval maps to one distance interval on the floor;
  // no overlapping full-body stamps (which would create repeated dark stripes).
  const foot=nativeFootPoint(g,profile,(profile.bounds.minX+profile.bounds.maxX)/2,
    profile.bounds.maxY);
  const expanded=document.createElement('canvas');expanded.width=cw;expanded.height=ch;
  const e=expanded.getContext('2d');
  const perp={x:cast.y,y:-cast.x};
  const rotate=Math.atan2(perp.y,perp.x);
  const count=144;
  const sourceSpan=Math.max(1,profile.bounds.maxY-profile.lowerStart);
  const bodyMidX=(profile.bounds.minX+profile.bounds.maxX+1)/2;
  for(let i=0;i<count;i++){
    const u=(i+.5)/count;
    const srcBand=sourceSpan/count*1.035;
    const sy=clamp(profile.bounds.maxY-u*sourceSpan-srcBand/2,
      profile.lowerStart,profile.bounds.maxY-srcBand);
    const fade=Math.pow(1-smoothstep(u),1.15);
    const extra=2*length*u*Math.tan(fan*Math.PI/360);
    const width=g.w*(1+extra/Math.max(10,visibleW))*quality;
    const left=-(bodyMidX/profile.width)*width;
    const bandHeight=Math.max(.46,length/count*1.035*quality);
    e.save();
    e.globalAlpha=clamp(s.opacity*.90*fade,0,.95);
    e.translate((foot.x+cast.x*length*u)*quality,
      (foot.y+cast.y*length*u)*quality);
    e.rotate(rotate);
    e.drawImage(profile.lowerFill,0,sy,profile.width,srcBand,
      left,-bandHeight/2,width,bandHeight);
    e.restore();
  }
  const rgb=toRgb(color).join(',');
  // Convert the projected contour to shadow-coloured pixels exactly once.
  e.globalCompositeOperation='source-in';e.fillStyle=`rgb(${rgb})`;
  e.fillRect(0,0,cw,ch);e.globalCompositeOperation='source-over';
  const blurred=document.createElement('canvas');blurred.width=cw;blurred.height=ch;
  const bc=blurred.getContext('2d');
  bc.globalCompositeOperation='lighter';
  // Use the actual bottom of the source body as the distance origin, not the
  // PNG rectangle's bottom (which may contain transparent padding).
  const origin={x:foot.x*quality,y:foot.y*quality};
  const tip={x:(foot.x+cast.x*length)*quality,y:(foot.y+cast.y*length)*quality};
  const bands=5;
  for(let n=0;n<bands;n++){
    const u=n/(bands-1);
    const blur=((1.2+22*u*u)*s.bnBlur*s.softness+s.bnNearSoft*(1-u))*quality;
    const scratch=document.createElement('canvas');scratch.width=cw;scratch.height=ch;
    const sc=scratch.getContext('2d');sc.filter=blur>.01?`blur(${blur.toFixed(2)}px)`:'none';
    sc.drawImage(expanded,0,0);sc.filter='none';
    distanceBandMask(sc,origin,tip,n,bands);
    bc.drawImage(scratch,0,0);
  }
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(blurred,0,0,W,H);ctx.restore();
  // The separate contact layer uses the same inset source geometry but retains
  // its original sharpness and the pre-existing advanced controls.
  if(s.bnContact>0){
    const contact={...s,opacity:clamp(s.opacity*s.bnContact,0,1),
      softness:s.softness+.04*s.bnNearSoft};
    drawNativeContact(ctx,g,contact,color,src,profile,cast);
  }
}
/**
 * v1.2: the cast must look like the entire product has TIPPED onto the floor.
 * Unlike the v1.1 lower-body sweep, source height maps monotonically onto the
 * floor in the direction opposite the light. The original one-source-pixel
 * erosion is done before this rasterization; empty transparent PNG padding
 * therefore cannot change the shadow shape, reach or anchor.
 *
 * Inverse mapping per pixel is a continuous silhouette warp, not a sequence
 * of overlapping strips. That prevents horizontal band seams and preserves the
 * recognizable full-body outline, even for a wide screen with narrow feet.
 */
function smartTippedProjectionV12(ctx,g,s,color,src,environment){
  const profile=nativeContourCache.get(src);
  if(!profile||!profile.supported||!profile.bodyAlpha){
    // Large or inaccessible source: conservative pre-v1.2 fallback.
    smartPerspectiveProjection(ctx,g,s,color,src,environment);return;
  }
  if(profile.empty||s.opacity<=0||!profile.bounds)return;
  const {bounds,tightW,tightH,bodyAlpha}=profile;
  const cast=lightDirection(effectiveLight(s,environment));
  const perp={x:cast.y,y:-cast.x};
  const fan=effectiveFan(s,environment);
  const effectiveWidth=(bounds.maxX-bounds.minX+1)/profile.width*g.w;
  const effectiveHeight=(bounds.maxY-bounds.minY+1)/profile.height*g.h;
  // A wide screen is short but physically spans a large silhouette. If the
  // cast length is based only on screen height, almost all of its shadow hides
  // behind the product instead of visibly falling onto the floor.
  const wideSuspended=effectiveWidth>effectiveHeight*1.4;
  const baselineReach=effectiveHeight*(.48+.22*s.bnSquash/.32)+s.distance*1.35;
  const reach=clamp(Math.max(baselineReach,wideSuspended?effectiveWidth*.95:0),12,218);
  const midpoint=(bounds.minX+bounds.maxX)/2;
  // Pivot = original native PNG's lowest contact baseline, not image rectangle.
  const pivot=nativeFootPoint(g,profile,midpoint,bounds.maxY);
  const acrossScale=g.w/profile.width*clamp(s.spread,.4,2.2);
  const maxFan=reach*Math.tan(fan*Math.PI/360);
  const halfNear=effectiveWidth*.5*clamp(s.spread,.4,2.2);
  const halfFar=halfNear+maxFan;
  const vertices=[
    {x:pivot.x+perp.x*halfNear,y:pivot.y+perp.y*halfNear},
    {x:pivot.x-perp.x*halfNear,y:pivot.y-perp.y*halfNear},
    {x:pivot.x+cast.x*reach+perp.x*halfFar,y:pivot.y+cast.y*reach+perp.y*halfFar},
    {x:pivot.x+cast.x*reach-perp.x*halfFar,y:pivot.y+cast.y*reach-perp.y*halfFar}
  ];
  const quality=.5,cw=Math.round(W*quality),ch=Math.round(H*quality);
  const base=document.createElement('canvas');base.width=cw;base.height=ch;
  const bc=base.getContext('2d',{willReadFrequently:true});
  const img=bc.createImageData(cw,ch);
  const rgba=img.data,rgb=toRgb(color);
  const pad=3;
  const minX=clamp(Math.floor(Math.min(...vertices.map(v=>v.x))*quality)-pad,0,cw),
        maxX=clamp(Math.ceil(Math.max(...vertices.map(v=>v.x))*quality)+pad,0,cw),
        minY=clamp(Math.floor(Math.min(...vertices.map(v=>v.y))*quality)-pad,0,ch),
        maxY=clamp(Math.ceil(Math.max(...vertices.map(v=>v.y))*quality)+pad,0,ch);
  const bodySpan=Math.max(1,bounds.maxY-bounds.minY);
  // A wide screen suspended above sparse feet should still cast its screen
  // outline, but with a lower opacity than the solid upright appliances.
  for(let py=minY;py<maxY;py++)for(let px=minX;px<maxX;px++){
    const dx=(px+.5)/quality-pivot.x,dy=(py+.5)/quality-pivot.y;
    const u=(dx*cast.x+dy*cast.y)/reach;
    if(u<0||u>1)continue;
    const cross=dx*perp.x+dy*perp.y;
    const fanMultiplier=1+maxFan*u/Math.max(1,halfNear);
    const srcX=midpoint+cross/(acrossScale*fanMultiplier),
          srcY=bounds.maxY-u*bodySpan;
    // Bilinear alpha sampling retains antialiasing at diagonal boundaries.
    const tx=srcX-bounds.minX,ty=srcY-bounds.minY;
    if(tx<0||ty<0||tx>=tightW||ty>=tightH)continue;
    const x0=Math.floor(tx),y0=Math.floor(ty),x1=Math.min(tightW-1,x0+1),y1=Math.min(tightH-1,y0+1);
    const xf=tx-x0,yf=ty-y0,k=y0*tightW+x0;
    const alpha0=bodyAlpha[k]*(1-xf)+bodyAlpha[y0*tightW+x1]*xf;
    const alpha1=bodyAlpha[y1*tightW+x0]*(1-xf)+bodyAlpha[y1*tightW+x1]*xf;
    const mask=(alpha0*(1-yf)+alpha1*yf)/255;
    if(mask<.003)continue;
    const fade=Math.pow(1-smoothstep(u),.58);
    const typeWeight=wideSuspended?(1-.23*smoothstep(clamp((u-.36)/.64,0,1))):1;
    const alpha=clamp(mask*s.opacity*.90*fade*typeWeight,0,.95);
    const j=(py*cw+px)*4;
    rgba[j]=rgb[0];rgba[j+1]=rgb[1];rgba[j+2]=rgb[2];rgba[j+3]=Math.round(alpha*255);
  }
  bc.putImageData(img,0,0);
  // Blend progressively blurred versions of ONE projection. Sharp near the
  // pivot, increasingly feathered with distance; no repeated opaque stamps.
  const castLayer=document.createElement('canvas');castLayer.width=cw;castLayer.height=ch;
  const layer=castLayer.getContext('2d');layer.globalCompositeOperation='lighter';
  const origin={x:pivot.x*quality,y:pivot.y*quality};
  const tip={x:(pivot.x+cast.x*reach)*quality,y:(pivot.y+cast.y*reach)*quality};
  const bands=5;
  for(let n=0;n<bands;n++){
    const u=n/(bands-1);
    const blur=((.7+19*u*u)*s.bnBlur*s.softness+s.bnNearSoft*(1-u))*quality;
    const scratch=document.createElement('canvas');scratch.width=cw;scratch.height=ch;
    const sc=scratch.getContext('2d');sc.filter=blur>.01?`blur(${blur.toFixed(2)}px)`:'none';
    sc.drawImage(base,0,0);sc.filter='none';
    distanceBandMask(sc,origin,tip,n,bands);
    layer.drawImage(scratch,0,0);
  }
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(castLayer,0,0,W,H);ctx.restore();
  // Contact geometry stays independent, anchored to the actual eroded feet.
  if(s.bnContact>0){
    const contact={...s,opacity:clamp(s.opacity*s.bnContact,0,1),softness:s.softness+.04*s.bnNearSoft};
    drawNativeContact(ctx,g,contact,color,src,profile,cast);
  }
}
/**
 * v1.3 line-hinged ground cast.
 *
 * v1.2's silhouette axis was perpendicular to the LIGHT direction. Rotating
 * the light therefore rotated the contact line with the shadow, leaving the
 * image attached at only its centre. The desired behaviour instead fixes the
 * entire source bottom baseline to the product, and tilts the silhouette AWAY
 * from that baseline. Light controls only the far-away extrusion vector.
 *
 * For source x and normalized upright height u (0=foot, 1=top):
 *   floor(x,u) = pivot + baseline * (x-midX) * scale(u) + cast * reach * u
 * This bilinear mapping is inverted per target pixel. The rotation of the
 * actual item rotates the baseline, NOT the light preset. Importantly, two
 * feet remain separated along the original baseline at u=0.
 */
function smartTippedProjectionV15(ctx,g,s,color,src,environment,lengthMultiplier=1){
  const profile=nativeContourCache.get(src);
  if(!profile||!profile.supported||!profile.bodyAlpha){
    smartPerspectiveProjection(ctx,g,s,color,src,environment);return;
  }
  if(profile.empty||s.opacity<=0||!profile.bounds)return;
  const {bounds,tightW,tightH,bodyAlpha}=profile;
  const light=lightDirection(effectiveLight(s,environment));
  const fan=effectiveFan(s,environment);
  const effectiveWidth=(bounds.maxX-bounds.minX+1)/profile.width*g.w;
  const effectiveHeight=(bounds.maxY-bounds.minY+1)/profile.height*g.h;
  const wideSuspended=effectiveWidth>effectiveHeight*1.4;
  const baselineReach=effectiveHeight*(.48+.22*s.bnSquash/.32)+s.distance*1.35;
  // The baseline length is material/geometry-dependent; the user's preset is a
  // fraction of that baseline. The hinge/contact coordinate never changes.
  const reach=clamp(Math.max(baselineReach,wideSuspended?effectiveWidth*.95:0),12,Math.max(218,218*H/360))*lengthMultiplier;
  const midpoint=(bounds.minX+bounds.maxX)/2;
  const pivot=nativeFootPoint(g,profile,midpoint,bounds.maxY);
  const productRotation=(g.rotation||0)*Math.PI/180;
  const baseline={x:Math.cos(productRotation),y:Math.sin(productRotation)};
  const normal={x:-baseline.y,y:baseline.x};
  const lateralReach=reach*(light.x*baseline.x+light.y*baseline.y);
  let normalReach=reach*(light.x*normal.x+light.y*normal.y);
  // Purely sideways light would project the 2-D plane onto a line: its inverse
  // is singular. Keep a subtle ground-plane inclination so the silhouette
  // remains drawable; this does not rotate the original contact baseline.
  const minNormal=.10*reach;
  if(Math.abs(normalReach)<minNormal)
    normalReach=(normalReach<0?-1:1)*minNormal;
  const cast={x:baseline.x*lateralReach+normal.x*normalReach,
              y:baseline.y*lateralReach+normal.y*normalReach};
  const pxScale=g.w/profile.width*clamp(s.spread,.4,2.2);
  const halfNear=effectiveWidth*.5*clamp(s.spread,.4,2.2);
  const maxFan=reach*Math.tan(fan*Math.PI/360);
  const halfFar=halfNear+maxFan;
  const vertices=[
    {x:pivot.x-baseline.x*halfNear,y:pivot.y-baseline.y*halfNear},
    {x:pivot.x+baseline.x*halfNear,y:pivot.y+baseline.y*halfNear},
    {x:pivot.x+cast.x-baseline.x*halfFar,y:pivot.y+cast.y-baseline.y*halfFar},
    {x:pivot.x+cast.x+baseline.x*halfFar,y:pivot.y+cast.y+baseline.y*halfFar}
  ];
  const quality=.5,cw=Math.round(W*quality),ch=Math.round(H*quality);
  const base=document.createElement('canvas');base.width=cw;base.height=ch;
  const bc=base.getContext('2d',{willReadFrequently:true});
  const img=bc.createImageData(cw,ch),rgba=img.data,rgb=toRgb(color);
  const pad=3;
  const minX=clamp(Math.floor(Math.min(...vertices.map(v=>v.x))*quality)-pad,0,cw),
        maxX=clamp(Math.ceil(Math.max(...vertices.map(v=>v.x))*quality)+pad,0,cw),
        minY=clamp(Math.floor(Math.min(...vertices.map(v=>v.y))*quality)-pad,0,ch),
        maxY=clamp(Math.ceil(Math.max(...vertices.map(v=>v.y))*quality)+pad,0,ch);
  const bodySpan=Math.max(1,bounds.maxY-bounds.minY);
  for(let py=minY;py<maxY;py++)for(let px=minX;px<maxX;px++){
    const dx=(px+.5)/quality-pivot.x,dy=(py+.5)/quality-pivot.y;
    const dotNormal=dx*normal.x+dy*normal.y;
    const u=dotNormal/normalReach;
    if(u<0||u>1)continue;
    const dotBaseline=dx*baseline.x+dy*baseline.y;
    const fanMultiplier=1+maxFan*u/Math.max(1,halfNear);
    const srcX=midpoint+(dotBaseline-u*lateralReach)/(pxScale*fanMultiplier);
    const srcY=bounds.maxY-u*bodySpan;
    const tx=srcX-bounds.minX,ty=srcY-bounds.minY;
    if(tx<0||ty<0||tx>=tightW||ty>=tightH)continue;
    const x0=Math.floor(tx),y0=Math.floor(ty),x1=Math.min(tightW-1,x0+1),y1=Math.min(tightH-1,y0+1);
    const xf=tx-x0,yf=ty-y0,k=y0*tightW+x0;
    const alpha0=bodyAlpha[k]*(1-xf)+bodyAlpha[y0*tightW+x1]*xf;
    const alpha1=bodyAlpha[y1*tightW+x0]*(1-xf)+bodyAlpha[y1*tightW+x1]*xf;
    const mask=(alpha0*(1-yf)+alpha1*yf)/255;
    if(mask<.003)continue;
    const fade=Math.pow(1-smoothstep(u),.58);
    const typeWeight=wideSuspended?(1-.23*smoothstep(clamp((u-.36)/.64,0,1))):1;
    const alpha=clamp(mask*s.opacity*.90*fade*typeWeight,0,.95);
    const j=(py*cw+px)*4;
    rgba[j]=rgb[0];rgba[j+1]=rgb[1];rgba[j+2]=rgb[2];rgba[j+3]=Math.round(alpha*255);
  }
  bc.putImageData(img,0,0);
  const castLayer=document.createElement('canvas');castLayer.width=cw;castLayer.height=ch;
  const layer=castLayer.getContext('2d');layer.globalCompositeOperation='lighter';
  const origin={x:pivot.x*quality,y:pivot.y*quality};
  const tip={x:(pivot.x+cast.x)*quality,y:(pivot.y+cast.y)*quality};
  const bands=5;
  for(let n=0;n<bands;n++){
    const u=n/(bands-1);
    const blur=((.7+19*u*u)*s.bnBlur*s.softness+s.bnNearSoft*(1-u))*quality;
    const scratch=document.createElement('canvas');scratch.width=cw;scratch.height=ch;
    const sc=scratch.getContext('2d');sc.filter=blur>.01?`blur(${blur.toFixed(2)}px)`:'none';
    sc.drawImage(base,0,0);sc.filter='none';
    distanceBandMask(sc,origin,tip,n,bands);
    layer.drawImage(scratch,0,0);
  }
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(castLayer,0,0,W,H);ctx.restore();
  if(s.bnContact>0){
    const contact={...s,opacity:clamp(s.opacity*s.bnContact,0,1),softness:s.softness+.04*s.bnNearSoft};
    drawNativeContact(ctx,g,contact,color,src,profile,light);
  }
}
/**
 * v1.6: subpixel coverage + full-resolution, continuously weighted penumbra.
 *
 * Preserve the v1.5 projection geometry (contact-line hinge, source-PNG 1px
 * erosion, light/fan/length). Unlike the historical 0.5-resolution raster,
 * calculate a 2x2 coverage estimate for every destination pixel. Blend five
 * blurred versions of one cast by a partition of unity, NOT `lighter` (which
 * makes overlap bands unnaturally opaque). Bound intermediates to the expanded
 * projection ROI so full-quality rendering remains usable while editing.
 * `smart-v15` keeps the old code/pixels for imported projects.
 */
function smartTippedProjection(ctx,g,s,color,src,environment,lengthMultiplier=1){
  const profile=nativeContourCache.get(src);
  if(!profile||!profile.supported||!profile.bodyAlpha){
    // For unsupported oversized or opaque assets retain the prior safe fallback.
    smartPerspectiveProjection(ctx,g,s,color,src,environment);return;
  }
  if(profile.empty||s.opacity<=0||!profile.bounds)return;
  const {bounds,tightW,tightH,bodyAlpha}=profile;
  const light=lightDirection(effectiveLight(s,environment));
  const fan=effectiveFan(s,environment);
  const visibleW=(bounds.maxX-bounds.minX+1)/profile.width*g.w;
  const visibleH=(bounds.maxY-bounds.minY+1)/profile.height*g.h;
  const wideSuspended=visibleW>visibleH*1.4;
  const baseReach=visibleH*(.48+.22*s.bnSquash/.32)+s.distance*1.35;
  const reach=clamp(Math.max(baseReach,wideSuspended?visibleW*.95:0),12,Math.max(218,218*H/360))*lengthMultiplier;
  if(reach<=0)return;
  const midpoint=(bounds.minX+bounds.maxX)/2;
  const pivot=nativeFootPoint(g,profile,midpoint,bounds.maxY);
  const rotation=(g.rotation||0)*Math.PI/180;
  const baseline={x:Math.cos(rotation),y:Math.sin(rotation)};
  const normal={x:-baseline.y,y:baseline.x};
  const lateralReach=reach*(light.x*baseline.x+light.y*baseline.y);
  let normalReach=reach*(light.x*normal.x+light.y*normal.y);
  const minNormal=.10*reach;
  if(Math.abs(normalReach)<minNormal)normalReach=(normalReach<0?-1:1)*minNormal;
  const cast={x:baseline.x*lateralReach+normal.x*normalReach,
              y:baseline.y*lateralReach+normal.y*normalReach};
  const scaleX=g.w/profile.width*clamp(s.spread,.4,2.2);
  const halfNear=visibleW*.5*clamp(s.spread,.4,2.2);
  const maxFan=reach*Math.tan(fan*Math.PI/360);
  const halfFar=halfNear+maxFan;
  const vertices=[
    {x:pivot.x-baseline.x*halfNear,y:pivot.y-baseline.y*halfNear},
    {x:pivot.x+baseline.x*halfNear,y:pivot.y+baseline.y*halfNear},
    {x:pivot.x+cast.x-baseline.x*halfFar,y:pivot.y+cast.y-baseline.y*halfFar},
    {x:pivot.x+cast.x+baseline.x*halfFar,y:pivot.y+cast.y+baseline.y*halfFar}
  ];
  const bandCount=5;
  const blurRadii=Array.from({length:bandCount},(_,i)=>{
    const u=i/(bandCount-1);
    return Math.max(.7,(.7+19*u*u)*s.bnBlur*s.softness+s.bnNearSoft*(1-u));
  });
  const pad=Math.ceil(Math.max(...blurRadii)*3+3);
  const left=clamp(Math.floor(Math.min(...vertices.map(v=>v.x))-pad),0,W);
  const right=clamp(Math.ceil(Math.max(...vertices.map(v=>v.x))+pad),0,W);
  const top=clamp(Math.floor(Math.min(...vertices.map(v=>v.y))-pad),0,H);
  const bottom=clamp(Math.ceil(Math.max(...vertices.map(v=>v.y))+pad),0,H);
  const cw=right-left,ch=bottom-top;
  if(cw<=0||ch<=0)return;
  const base=document.createElement('canvas');base.width=cw;base.height=ch;
  const bc=base.getContext('2d',{willReadFrequently:true});
  const baseData=bc.createImageData(cw,ch),bytes=baseData.data,rgb=toRgb(color);
  const span=Math.max(1,bounds.maxY-bounds.minY);
  const sample=(x,y)=>{
    const dx=x-pivot.x,dy=y-pivot.y;
    const u=(dx*normal.x+dy*normal.y)/normalReach;
    if(u<0||u>1)return 0;
    const lateral=dx*baseline.x+dy*baseline.y;
    const fanScale=1+maxFan*u/Math.max(1,halfNear);
    const tx=midpoint+(lateral-u*lateralReach)/(scaleX*fanScale)-bounds.minX;
    const ty=bounds.maxY-u*span-bounds.minY;
    if(tx<0||ty<0||tx>=tightW||ty>=tightH)return 0;
    const x0=Math.floor(tx),y0=Math.floor(ty);
    const x1=Math.min(tightW-1,x0+1),y1=Math.min(tightH-1,y0+1);
    const fx=tx-x0,fy=ty-y0;
    const row0=y0*tightW,row1=y1*tightW;
    const first=bodyAlpha[row0+x0]*(1-fx)+bodyAlpha[row0+x1]*fx;
    const second=bodyAlpha[row1+x0]*(1-fx)+bodyAlpha[row1+x1]*fx;
    const mask=(first*(1-fy)+second*fy)/255;
    if(mask<.001)return 0;
    const fade=Math.pow(1-smoothstep(u),.58);
    const typeWeight=wideSuspended?1-.23*smoothstep(clamp((u-.36)/.64,0,1)):1;
    return clamp(mask*s.opacity*.90*fade*typeWeight,0,.95);
  };
  // Four evenly spaced subpixel samples: no output-pixel stair steps when the
  // mapped PNG silhouette is almost vertical, or at fractional zoom/rotation.
  const offsets=[[-.25,-.25],[.25,-.25],[-.25,.25],[.25,.25]];
  const geometryPad=1;
  const inkLeft=clamp(Math.floor(Math.min(...vertices.map(v=>v.x))-geometryPad),left,right);
  const inkRight=clamp(Math.ceil(Math.max(...vertices.map(v=>v.x))+geometryPad),left,right);
  const inkTop=clamp(Math.floor(Math.min(...vertices.map(v=>v.y))-geometryPad),top,bottom);
  const inkBottom=clamp(Math.ceil(Math.max(...vertices.map(v=>v.y))+geometryPad),top,bottom);
  for(let y=inkTop;y<inkBottom;y++)for(let x=inkLeft;x<inkRight;x++){
    let coverage=0;
    for(const [ox,oy] of offsets)coverage+=sample(x+.5+ox,y+.5+oy);
    if(coverage<=0)continue;
    const index=((y-top)*cw+x-left)*4;
    bytes[index]=rgb[0];bytes[index+1]=rgb[1];bytes[index+2]=rgb[2];
    bytes[index+3]=Math.round(coverage*255/offsets.length);
  }
  bc.putImageData(baseData,0,0);
  // Blur the same base alpha exactly once per radius; the combination below
  // interpolates between only two neighbouring radii at any location.
  const blurred=[];
  for(const radius of blurRadii){
    const c=document.createElement('canvas');c.width=cw;c.height=ch;
    const b=c.getContext('2d',{willReadFrequently:true});
    b.filter=`blur(${radius.toFixed(2)}px)`;
    b.drawImage(base,0,0);b.filter='none';
    const rgba=b.getImageData(0,0,cw,ch).data;
    const alpha=new Uint8Array(cw*ch);
    for(let k=0;k<alpha.length;k++)alpha[k]=rgba[k*4+3];
    blurred.push(alpha);
  }
  const output=document.createElement('canvas');output.width=cw;output.height=ch;
  const oc=output.getContext('2d');const out=oc.createImageData(cw,ch),dst=out.data;
  const castSq=Math.max(1,cast.x*cast.x+cast.y*cast.y);
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
    const gx=x+left+.5,gy=y+top+.5;
    const dist=clamp(((gx-pivot.x)*cast.x+(gy-pivot.y)*cast.y)/castSq,0,1);
    const f=dist*(bandCount-1),lo=Math.min(bandCount-2,Math.floor(f));
    const t=smoothstep(f-lo),index=y*cw+x;
    // Partition-of-unity blur interpolation, no additive overlap artifacts.
    const a=Math.round(blurred[lo][index]*(1-t)+blurred[lo+1][index]*t);
    if(a===0)continue;
    const j=index*4;dst[j]=rgb[0];dst[j+1]=rgb[1];dst[j+2]=rgb[2];dst[j+3]=a;
  }
  oc.putImageData(out,0,0);
  ctx.save();ctx.drawImage(output,left,top);ctx.restore();
  // Retain the independent, full-resolution source-PNG-1px contact shadow.
  if(s.bnContact>0){
    const contact={...s,opacity:clamp(s.opacity*s.bnContact,0,1),
      softness:s.softness+.04*s.bnNearSoft};
    drawNativeContact(ctx,g,contact,color,src,profile,light);
  }
}

function inspectNativeContour(src,x,y){
  const p=nativeContourCache.get(src);
  if(!p)return null;
  const {supported,reason,empty,width,height,bounds,lowerStart,insetPx,contourCount,thinFootFallback}=p;
  const info={supported,reason,empty,width,height,bounds,lowerStart,insetPx,contourCount,thinFootFallback,wholeBodyProjection:Boolean(p.bodyAlpha)};
  if(p.canvas&&Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<width&&y<height){
    info.isInsetBoundary=p.canvas.getContext('2d').getImageData(x,y,1,1).data[3]>0;
  }
  return info;
}

const LENGTH_PRESETS=Object.freeze({short:.25,medium:.40,long:.60});
function effectiveLengthFraction(settings,environment){
  const s=sanitize(settings);
  if(s.lengthOverride)return clamp(s.lengthPercent/100,.05,1.2);
  const preset=environment?.shadowLengthPreset;
  if(preset==='custom')return clamp(Number(environment?.shadowLengthPercent)/100||.40,.05,1.0);
  return LENGTH_PRESETS[preset]??LENGTH_PRESETS.medium;
}
function paint(ctx,g,raw,config,assetSrc,environment){
  const s=sanitize(raw);
  if(s.mode==='off'||s.opacity<=0||!g||!Number.isFinite(g.w)||g.w<=0)return;
  const color=resolvedColor(g,s);
  const key=JSON.stringify([sourceId(assetSrc),backgroundGeneration,color,s,
    g.x,g.y,g.w,g.h,g.rotation||0, s.mode==='smart'?environment:null,protectedRects(config)]);
  if(paintedCache.has(key)){
    const existing=paintedCache.get(key);
    // Refresh recency, since the cache is size bounded.
    paintedCache.delete(key);paintedCache.set(key,existing);
    ctx.save();ctx.drawImage(existing,0,0);ctx.restore();return existing;
  }
  // Shadow may spill outside the product P rectangle. Only the full HBN canvas
  // bounds it, while protected title/subtitle/legal/CTA regions are always cut.
  const layer=document.createElement('canvas');layer.width=W;layer.height=H;
  const shadowCtx=layer.getContext('2d');
  if(s.mode==='ground'){const profile=nativeContourCache.get(assetSrc);if(!drawNativeContact(shadowCtx,g,s,color,assetSrc,profile,lightDirection(effectiveLight(s,environment))))drawGroundLine(shadowCtx,g,s,color,assetSrc);}
  else if(s.mode==='bncast')bnProjection(shadowCtx,g,s,color,assetSrc);
  else if(s.mode==='smart')smartTippedProjection(shadowCtx,g,s,color,assetSrc,environment,effectiveLengthFraction(s,environment));
  else if(s.mode==='smart-v15')smartTippedProjectionV15(shadowCtx,g,s,color,assetSrc,environment,effectiveLengthFraction(s,environment));
  else if(s.mode==='smart-v13')smartTippedProjectionV15(shadowCtx,g,s,color,assetSrc,environment);
  else if(s.mode==='smart-v12')smartTippedProjectionV12(shadowCtx,g,s,color,assetSrc,environment);
  else if(s.mode==='smart-v11')smartPerspectiveProjection(shadowCtx,g,s,color,assetSrc,environment);
  else if(s.mode==='smart-v10')smartPerspectiveProjectionV10(shadowCtx,g,s,color,assetSrc,environment);
  else if(s.mode==='smart-v07')smartProjection(shadowCtx,g,s,color,assetSrc);
  else{
    const a=s.angle*Math.PI/180;
    const len=s.distance;
    if(!drawContactContour(shadowCtx,g,s,color,assetSrc))
      ellipse(shadowCtx,g.x,g.y+2,g.w*.37*s.spread,Math.max(3,7*s.softness),color,s.opacity*.45);
    ellipse(shadowCtx,g.x+Math.cos(a)*len,g.y+Math.sin(a)*len*.35+5,
      Math.max(7,g.w*.62*s.spread+len*.36),Math.max(5,g.w*.095*s.softness),color,s.opacity*.26);
  }
  // Exact protected rectangles must have no shadow contribution.
  applyProtection(shadowCtx,config);
  rememberPaint(key,layer);
  ctx.save();ctx.drawImage(layer,0,0);ctx.restore();return layer;
}
function render(canvas,g,settings,config,assetSrc,environment){
  const ctx=canvas?.getContext('2d');if(!ctx)return;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  paint(ctx,g,settings,config,assetSrc,environment);
}
return {DEFAULT,COLOR_ANCHORS,calibratedDarken,LENGTH_PRESETS,effectiveLengthFraction,sanitize,sanitizeMap,darken,resolvedColor,referenceColor,protectedRects,paint,render,setBackground,prepareBitmap,spreadAngle,lightDirection,effectiveLight,effectiveFan,inspectNativeContour};
}

return Object.freeze({createHbnShadowEngine});
})();
const SH=(()=>{
const {createHbnShadowEngine}=HBN;
// HBN v1.6.1 source engine remains independent from PMAX project state.
const engines=new Map();
function engineFor(width,height){const key=`${width}x${height}`;if(!engines.has(key))engines.set(key,createHbnShadowEngine(width,height));return engines.get(key);}
// Every product casts a shadow by default, towards the upper right (投影右上). Feathering is on: bnNearSoft softens the
// edge right at the product's foot (the engine's own default leaves it at 0.7 px, which shows the sole's outline as
// jagged spikes) and softness 1.3 softens the whole shadow. The argument is kept for older callers.
const defaultShadow=()=>({enabled:true,mode:'smart',colorMode:'auto',color:'#603722',lightAngle:-135,lengthPercent:40,opacity:.66,softness:1.15,spread:1,darken:.48,bnBlur:1,bnNearSoft:5,bnContact:1,fanAngle:25,angle:90,length:18,blur:12});
// Old archives retain their exact card-shadow settings rather than silently becoming smart shadows.
function shadowSettings(raw,silhouette=false){const base=defaultShadow(silhouette);if(!raw)return base;const legacy=!raw.mode;return {...base,...(legacy?{mode:'card',colorMode:'manual'}:{}),...raw};}
// The shadow that is actually drawn: settings the user changed (locks.shadow) or a legacy card shadow are kept;
// anything else follows the current default, so untouched groups pick up default changes.
function effectiveShadow(t){const raw=t?.shadow;return raw&&(t.locks?.shadow||!raw.mode)?shadowSettings(raw,true):defaultShadow();}
function hbnGeometry(t){return {x:t.x,y:t.y+t.h/2,w:t.w,h:t.h,rotation:t.rotation};}
function hbnOptions(s){return {mode:s.mode==='ground'?'ground':'smart',colorProfile:'scene-v15',colorMode:s.colorMode,manualColor:s.color,lightOverride:true,lightAngle:s.lightAngle,lengthOverride:true,lengthPercent:s.lengthPercent,opacity:s.opacity,softness:s.softness,spread:s.spread,darken:s.darken,bnBlur:s.bnBlur,bnNearSoft:s.bnNearSoft,bnContact:s.bnContact,fanOverride:true,fanAngle:s.fanAngle};}
function rect(l,o={}){if(!l)return null;const w=o.w??l.width,h=o.h??l.height,x=(o.x??l.centerX??(l.x+w/2))-w/2,y=(o.y??l.centerY??(l.y+h/2))-h/2;return {x,y,width:w,height:h};}
function protectionConfig(template,v,dateVisible){const l=template.layers;const logo=Object.keys(l).find(k=>k.includes('_LOGO_'));return {title:rect(l['主標'],v.text['主標']),subtitle:rect(l['副標'],v.text['副標']),legal:dateVisible?rect(l['日期'],v.text['日期']):null,cta:rect(l[logo])};}
const boundsCache=new WeakMap();
function alphaBounds(layer){if(boundsCache.has(layer))return boundsCache.get(layer);const {width:w,height:h}=layer,d=layer.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(d[(y*w+x)*4+3]<=3)continue;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}const b=x1<0?null:{x0,y0,x1,y1};boundsCache.set(layer,b);return b;}
function shadowOutside(layer,p){const b=alphaBounds(layer);return !!b&&(b.x0<p.x||b.y0<p.y||b.x1>=p.x+p.width||b.y1>=p.y+p.height);}
// The outline that casts the shadow is the product AS IT STANDS on the canvas: rotated first, then projected. The
// light direction therefore never turns with the product, and a tilted product touches the ground at its lowest corner.
// A full-frame (box-shaped) image has no transparent margin, so it is padded and its rectangle is the outline.
const standCache=new Map();
function standing(item){const t=item.t,rot=((Math.round((t.rotation||0)*10)/10)%360+360)%360,plain=rot===0&&item.meta.silhouette;if(plain)return {key:item.assetHash,image:item.meta.bitmap,geometry:hbnGeometry({...t,rotation:0})};
 const rad=rot*Math.PI/180,co=Math.abs(Math.cos(rad)),si=Math.abs(Math.sin(rad)),bw=t.w*co+t.h*si,bh=t.w*si+t.h*co,key=`${item.assetHash}@${rot}`;let entry=standCache.get(key);
 if(!entry){const sw=item.meta.width,sh=item.meta.height,k=Math.min(1,900/Math.max(sw*co+sh*si,sw*si+sh*co)),pad=3,cw=Math.max(8,Math.ceil((sw*co+sh*si)*k)+pad*2),ch=Math.max(8,Math.ceil((sw*si+sh*co)*k)+pad*2),canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;const g=canvas.getContext('2d');g.translate(cw/2,ch/2);g.rotate(rot*Math.PI/180);g.drawImage(item.meta.bitmap,-sw*k/2,-sh*k/2,sw*k,sh*k);entry={canvas,fx:cw/(cw-pad*2),fy:ch/(ch-pad*2)};standCache.set(key,entry);if(standCache.size>12)standCache.delete(standCache.keys().next().value);}
 const w=bw*entry.fx,h=bh*entry.fy;return {key,image:entry.canvas,geometry:{x:t.x,y:t.y+h/2,w,h,rotation:0}};}
function paintSmart(ctx,engine,item,config,p){const s=effectiveShadow(item.t);if(!s.enabled)return null;if(s.mode==='card'){paintCard(ctx,engine,item.t,s,config);return null;}const src=standing(item);engine.prepareBitmap(src.key,src.image);const contour=engine.inspectNativeContour(src.key);if(!contour?.supported||contour.empty)return {warning:'這張圖無法計算影子輪廓'};engine.paint(ctx,src.geometry,hbnOptions(s),config,src.key,{});return null;/* the shadow may leave P (HBN rule); only the product is bounded */}

function paintCard(ctx,engine,t,s,config){
 const layer=document.createElement('canvas');layer.width=ctx.canvas.width;layer.height=ctx.canvas.height;const g=layer.getContext('2d');
 const a=s.angle*Math.PI/180,hex=s.colorMode==='auto'?engine.calibratedDarken(engine.referenceColor(hbnGeometry(t)),s.darken):(/^#[0-9a-f]{6}$/i.test(s.color)?s.color:'#603722');
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 g.save();g.translate(t.x,t.y);g.rotate(t.rotation*Math.PI/180);g.shadowOffsetX=Math.cos(a)*s.length;g.shadowOffsetY=Math.sin(a)*s.length;g.shadowBlur=s.blur;g.shadowColor=`rgba(${rgb.join(',')},${s.opacity})`;g.fillStyle='#fff';g.fillRect(-t.w/2,-t.h/2,t.w,t.h);g.shadowColor='transparent';g.globalCompositeOperation='destination-out';g.fillRect(-t.w/2,-t.h/2,t.w,t.h);g.restore();
 g.save();g.globalCompositeOperation='destination-out';for(const r of engine.protectedRects(config)){g.fillStyle='#000';g.fillRect(r.x-2,r.y-2,r.w+4,r.h+4);}g.restore();ctx.drawImage(layer,0,0);return layer;
}

return Object.freeze({engineFor,defaultShadow,shadowSettings,effectiveShadow,hbnGeometry,hbnOptions,protectionConfig,shadowOutside,paintSmart});
})();
const SU=(()=>{
const {shadowSettings}=SH;
const attr=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const directions=[['↖',135,'投影左上'],['↑',180,'投影上'],['↗',-135,'投影右上'],['←',90,'投影左'],['↓',0,'投影前方'],['→',-90,'投影右'],['↙',45,'投影左下'],['↘',-45,'投影右下']];
const range=(label,key,val,min,max,step=1,unit='')=>`<label class="shadow-range"><span>${label}<output data-output="${key}">${attr(val)}${unit}</output></span><input type="range" data-shadow-key="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${attr(val)}"></label>`;
function shadowPanel(raw){const s=shadowSettings(raw);return `<div class="shadow-panel"><label class="shadow-toggle"><input type="checkbox" data-shadow-key="enabled" ${s.enabled?'checked':''}> 啟用陰影 <small>僅目前商品／尺寸</small></label><label class="field">成像方式<select data-shadow-key="mode">${[['smart','智慧透視'],['ground','接地陰影'],['card','矩形卡片']].map(([v,l])=>`<option value="${v}" ${s.mode===v?'selected':''}>${l}</option>`).join('')}</select></label>${s.mode==='card'?`<div class="note">白底圖片建議使用卡片陰影，原始背景不會被移除。</div>${range('方向','angle',s.angle,0,360,1,'°')}${range('偏移','length',s.length,0,200,1,'px')}${range('柔化','blur',s.blur,0,100,1,'px')}`:`<span class="muted">投影方向</span><div class="direction-grid">${directions.map(([icon,value,label])=>`<button type="button" data-shadow-direction="${value}" aria-label="${label}" title="${label}" aria-pressed="${s.lightAngle===value}" class="${s.lightAngle===value?'active':''}">${icon}</button>`).join('')}</div>${range('方向微調','lightAngle',s.lightAngle,-180,180,1,'°')}<span class="muted">陰影長度</span><div class="shadow-preset">${[[25,'短'],[40,'中'],[60,'長']].map(([v,label])=>`<button type="button" data-shadow-length="${v}" class="${s.lengthPercent===v?'active':''}" aria-pressed="${s.lengthPercent===v}">${label}<small>${v}%</small></button>`).join('')}</div>${range('長度微調','lengthPercent',s.lengthPercent,5,120,1,'%')}${range('柔和度','softness',s.softness,.3,2.5,.05)}`}${range('不透明度','opacity',s.opacity,0,1,.01)}<label class="field">陰影取色<select data-shadow-key="colorMode"><option value="auto" ${s.colorMode==='auto'?'selected':''}>依背景自動校色</option><option value="manual" ${s.colorMode==='manual'?'selected':''}>手動顏色</option></select></label>${s.colorMode==='manual'?`<label class="field">顏色<input type="color" data-shadow-key="color" value="${attr(s.color)}"></label>`:''}<details class="shadow-advanced"><summary>進階成像參數</summary>${range('背景明度比例','darken',s.darken,.18,.88,.01)}${s.mode==='card'?'':range('接地強度','bnContact',s.bnContact,0,1.5,.05)+range('遠端模糊','bnBlur',s.bnBlur,0,2,.05)+range('近端柔化','bnNearSoft',s.bnNearSoft,0,30,1)+range('擴散','spread',s.spread,.4,2.2,.05)+range('透視張角','fanAngle',s.fanAngle,10,50,1,'°')}</details><button type="button" class="wide" data-shadow-reset>恢復智慧陰影預設</button></div>`;}
function readShadowInput(el){return el.type==='checkbox'?el.checked:el.type==='range'?el.valueAsNumber:el.value;}

return Object.freeze({shadowPanel,readShadowInput});
})();
const C=(()=>{
const {defaultShadow,shadowSettings,effectiveShadow}=SH;
const SIZES=['1200x1200','1200x628','960x1200','600x400'];
// Legacy default mapping (v3.2 and earlier projects that stored no sheetMap).
const SHEETS={'2026 Q4_FMCG_F&B':'FMCG/1_F&B','2026 Q4_FMCG_TKB_Baby & Kids':'FMCG/2_Baby & Kids','2026 Q4_FMCG_TKB':'FMCG/3_TKB','2026 Q4_FMCG_Beauty':'FMCG/4_Beauty','2026 Q4_FMCG_Health':'FMCG/5_Health','2026 Q4_FMCG_Pets':'FMCG/6_Pets'};
// 曝品 scene per size, as fractions of P_範圍 (ported from the SP HBN demo: horizon 74 / front 322 inside P 30–330).
// scale multiplies every product; intensity is how strongly far products shrink. Legacy fields (medium…gap) are ignored.
const DEFAULT_PROFILE={scale:1,horizon:.147,front:.973,intensity:.76,inset:3,version:1};
const GRADE_EXTENT={large:1.30,medium:1.03,small:.79};
const profileOf=p=>({...DEFAULT_PROFILE,...p});
const DEFAULT_RULES=[{keyword:'冰箱',grade:'large'},{keyword:'除濕機',grade:'medium'},{keyword:'烤箱',grade:'small'}];
// Category colours supplied by the designer on 2026-12-15: main title, subtitle, date text, the flat 600×400 background, and which of main/sub the 600×400 copy uses (text600).
const PALETTES={'Lifestyle/Books & Magazine':{main:'#b98d6b',sub:'#e9863c',date:'#ffffff',bg:'#fff6ef',text600:'sub'},'Lifestyle/H&L':{main:'#fada79',sub:'#ffffff',date:'#ffffff',bg:'#a1a1a1',text600:'main'},'Lifestyle/H&L_Stationery':{main:'#ffffff',sub:'#faedd5',date:'#ffffff',bg:'#c6b69f',text600:'main'},'Lifestyle/Life & Entertainment':{main:'#ffffff',sub:'#faedd5',date:'#ffffff',bg:'#beaf9b',text600:'sub'},'Lifestyle/Motors':{main:'#ffffff',sub:'#91dcf7',date:'#ffffff',bg:'#6d8ba8',text600:'sub'},'Lifestyle/Sports & Outdoors':{main:'#a8c0fa',sub:'#ffffff',date:'#ffffff',bg:'#445bb6',text600:'main'},'Fashion/Accessories':{main:'#ce6917',sub:'#b07700',date:'#ffffff',bg:'#f2dc8d',text600:'main'},'Fashion/Bags':{main:'#531e0c',sub:'#d02d02',date:'#ffffff',bg:'#ffc6a6',text600:'main'},'Fashion/Men\'s Apparel':{main:'#002b5e',sub:'#fbf097',date:'#ffffff',bg:'#1794f3',text600:'main'},'Fashion/Shoes':{main:'#7b6545',sub:'#61422e',date:'#ffffff',bg:'#efdac3',text600:'main'},'Fashion/Watches':{main:'#1f69c3',sub:'#ffffff',date:'#ffffff',bg:'#aabdd5',text600:'main'},'Fashion/Women\'s Apparel':{main:'#b84a54',sub:'#ff3c4d',date:'#ffffff',bg:'#ffc8bf',text600:'main'},'EL/3C':{main:'#516379',sub:'#366093',date:'#ffffff',bg:'#c7d2df',text600:'main'},'EL/Game':{main:'#90feff',sub:'#fbff96',date:'#ffffff',bg:'#081857',text600:'main'},'EL/HE':{main:'#3c1f31',sub:'#85563d',date:'#ffffff',bg:'#ccc6c9',text600:'main'},'EL/M&G':{main:'#4f88f0',sub:'#2540b5',date:'#ffffff',bg:'#c0d7f2',text600:'sub'},'FMCG/1_F&B':{main:'#ffe7a6',sub:'#dc593b',date:'#ffffff',bg:'#ffb156',text600:'sub'},'FMCG/2_Baby & Kids':{main:'#ffffff',sub:'#f9752a',date:'#ffffff',bg:'#fdb9b5',text600:'sub'},'FMCG/3_TKB':{main:'#e56850',sub:'#d0011b',date:'#ffffff',bg:'#f9c1b6',text600:'sub'},'FMCG/4_Beauty':{main:'#007564',sub:'#2673dd',date:'#ffffff',bg:'#bae6ee',text600:'main'},'FMCG/5_Health':{main:'#e64284',sub:'#2673dd',date:'#ffffff',bg:'#ffd659',text600:'main'},'FMCG/6_Pets':{main:'#007564',sub:'#fffd43',date:'#ffffff',bg:'#93d186',text600:'main'}};
// Projects made before the table existed get the missing categories and fields; colours a user already set are kept.
function fillPalettes(state){state.palettes??={};let added=0;for(const [k,v] of Object.entries(PALETTES)){const cur=state.palettes[k];if(!cur){state.palettes[k]={...v};added++;}else for(const f of ['date','bg','text600'])if(!cur[f]&&cur.main?.toLowerCase()===v.main&&cur.sub?.toLowerCase()===v.sub){cur[f]=v[f];}}return added;}
const clone=x=>structuredClone(x);
const normalize=x=>String(x??'').normalize('NFKC').trim().toLowerCase();
const baseName=x=>String(x).split(/[\\/]/).pop();
const gradeLabel={large:'大',medium:'中',small:'小'};
function classify(filename,rules=DEFAULT_RULES,manual=null){const name=normalize(baseName(filename)).replace(/\.(png|jpe?g|webp|avif|gif)$/i,'');const matches=rules.filter(r=>normalize(r.keyword)&&name.includes(normalize(r.keyword)));const rank={small:1,medium:2,large:3};const auto=matches.length?matches.reduce((a,b)=>rank[b.grade]>rank[a.grade]?b:a).grade:'medium';return {auto,effective:manual??auto,matches:matches.map(r=>r.keyword)};}
function parseCopy(text){const out={main:'',sub:''};for(const line of String(text??'').split(/\r?\n/)){const m=line.match(/^\s*(主標|副標)\s*(?:[（(][^）)]*[）)])?\s*[:：]\s*(.*?)\s*$/);if(m)out[m[1]==='主標'?'main':'sub']=m[2];}return out;}
// Work-order layout (shared by every sheet): header on row 14, one creative per 4 rows from row 15.
const HEADER_ROW=14,FIRST_ROW=15,MAX_GROUPS=250;
const sheetCell=(cells,col,row)=>String(cells?.[col+row]??'').trim();
const sizeKey=x=>String(x??'').toLowerCase().replace(/\s/g,'').replace(/[×*]/g,'x');
const isWorkOrderSheet=cells=>!!cells&&sheetCell(cells,'D',HEADER_ROW).includes('尺寸')&&sheetCell(cells,'H',HEADER_ROW).includes('商品品名');
function countGroups(cells){let g=0;while(g<MAX_GROUPS&&sizeKey(sheetCell(cells,'D',FIRST_ROW+g*4))===SIZES[0])g++;return g;}
// Every sheet whose header matches is a work-order sheet; summary sheets are skipped by header, not by name.
function scanSheets(sheets){return Object.entries(sheets).filter(([,cells])=>isWorkOrderSheet(cells)).map(([name,cells])=>({name,groups:countGroups(cells)})).filter(s=>s.groups>0);}
const categoriesFromCatalog=catalog=>[...new Set(catalog.filter(a=>a.name==='KV_BG.png'&&a.path.startsWith('assets/')).map(a=>a.path.split('/PMAX_')[0].slice(7)))];
const keyText=x=>normalize(x).replace(/[_\s]+/g,' ').trim();
const hasToken=(text,key)=>{if(!key)return false;let from=0;while(true){const i=text.indexOf(key,from);if(i<0)return false;const before=text[i-1],after=text[i+key.length];if(!/[a-z0-9]/.test(before??' ')&&!/[a-z0-9]/.test(after??' '))return true;from=i+1;}};
// Sheet name → assets/<group>/<category>. Whole-token keyword match; the group (FMCG/EL/…) narrows first,
// then the longest category name wins ("TKB_Baby & Kids" → Baby & Kids, not TKB). A tie is left unmatched.
function matchCategory(sheetName,categories){const text=keyText(sheetName);let hits=categories.map(category=>{const [group,...rest]=category.split('/');return {category,group:keyText(group),key:keyText(rest.join('/').replace(/^\d+_/,''))};}).filter(c=>hasToken(text,c.key));const grouped=hits.filter(c=>hasToken(text,c.group));if(grouped.length)hits=grouped;if(!hits.length)return null;const longest=Math.max(...hits.map(c=>c.key.length)),top=hits.filter(c=>c.key.length===longest);return top.length===1?top[0].category:null;}
function autoSheetMap(found,categories){const map={},used=new Set();for(const s of found){const c=matchCategory(s.name,categories);map[s.name]=c&&!used.has(c)?c:null;if(map[s.name])used.add(c);}return map;}
// mapping: {sheet name: category}. One category per sheet keeps creative ids and export paths unique.
function parseSheets(sheets,mapping=SHEETS){const entries=Object.entries(mapping).filter(([,category])=>category);if(!entries.length)throw Error('沒有可匯入的工單分頁');if(new Set(entries.map(([,c])=>c)).size!==entries.length)throw Error('不同分頁不可對應同一個背景分類');const creatives=[];for(const [sheet,category] of entries){const cells=sheets[sheet];if(!cells)throw Error('缺少工單分頁：'+sheet);const get=(col,row)=>sheetCell(cells,col,row);if(!isWorkOrderSheet(cells))throw Error('表頭不符：'+sheet);const groups=countGroups(cells);if(!groups)throw Error('分頁沒有任何製作物：'+sheet);for(let g=0;g<groups;g++){const row=FIRST_ROW+g*4,id=category+'/PMAX_'+(g+1);const variants={};for(let k=0;k<4;k++){const s=sizeKey(get('D',row+k));if(s!==SIZES[k])throw Error(`${sheet} D${row+k}: 尺寸不符 ${s}`);variants[s]={originalName:get('E',row+k),dateText:'',note:'',dateRequired:false,transforms:{},text:{},logo:'auto',appliedVersion:0,calibrationStatus:'pending'};}const products=[];for(let k=0;k<3;k++){const name=get('H',row+k);if(name)products.push({id:id+'/H'+(row+k),cell:'H'+(row+k),name,url:get('I',row+k),hint:get('J',row+k)||get('J',row),slot:'ABC'[k],binding:null,manualGrade:null});}const copy=parseCopy(get('F',row));creatives.push({id,sheet,category,index:g+1,row,hint:get('J',row),copy,sourceCopy:get('F',row),products,variants});}}return creatives;}
function initialState(creatives,uuid=globalThis.crypto.randomUUID()){return {schema:1,projectId:uuid,revision:0,creatives:clone(creatives),profiles:Object.fromEntries(SIZES.slice(0,3).map(s=>[s,{...DEFAULT_PROFILE}])),profileHistory:Object.fromEntries(SIZES.slice(0,3).map(s=>[s,[{...DEFAULT_PROFILE}]])),rules:clone(DEFAULT_RULES),dictionaryVersion:1,palettes:clone(PALETTES),extraAssets:[],name:'未命名專案',created:new Date().toISOString()};}
function validProfile(raw){const p=profileOf(raw);return [p.scale,p.horizon,p.front,p.intensity,p.inset].every(Number.isFinite)&&p.scale>=.3&&p.scale<=2.5&&p.horizon>=0&&p.horizon<=.6&&p.front>=.6&&p.front<=1&&p.front-p.horizon>=.2&&p.intensity>=.1&&p.intensity<=1&&p.inset>=0&&p.inset<=150;}
function aabb(t){const a=t.rotation*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));return {w:t.w*c+t.h*s,h:t.w*s+t.h*c};}
function within(t,p,eps=1e-6){const b=aabb(t);return [t.x,t.y,t.w,t.h,t.rotation].every(Number.isFinite)&&t.w>0&&t.h>0&&t.x-b.w/2>=p.x-eps&&t.y-b.h/2>=p.y-eps&&t.x+b.w/2<=p.x+p.width+eps&&t.y+b.h/2<=p.y+p.height+eps;}
function overlap(a,b){const x=aabb(a),y=aabb(b);return Math.max(0,Math.min(a.x+x.w/2,b.x+y.w/2)-Math.max(a.x-x.w/2,b.x-y.w/2))*Math.max(0,Math.min(a.y+x.h/2,b.y+y.h/2)-Math.max(a.y-x.h/2,b.y-y.h/2));}
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
// ── 曝品 composition. Geometry ported from the SP HBN demo (assets/engine.js): every product stands on a ground
// point; size = unit × grade extent × perspective(depth), where depth runs from the horizon (far, small) to the front
// edge (near, large). A product is shrunk, never cropped, until its rotated bounding box fits P_範圍.
function sceneOf(template,profile){const p=template.layers['P_範圍'],q=profileOf(profile),inset=Math.min(q.inset,p.width/4,p.height/4);return {p,safe:{left:p.x+inset,top:p.y+inset,right:p.x+p.width-inset,bottom:p.y+p.height-inset},horizon:p.y+p.height*q.horizon,front:p.y+p.height*q.front,intensity:q.intensity,unit:148*Math.min(p.height/300,p.width/500)*q.scale,marginX:20*p.width/500,marginTop:43*p.height/300};}
const depthAt=(scene,groundY)=>clamp((groundY-scene.horizon)/Math.max(1,scene.front-scene.horizon),0,1);
const perspectiveAt=(depth,intensity)=>{const t=clamp(intensity,.1,1);return 1-.45*t+.53*t*clamp(depth,0,1);};
const naturalArea=(scene,grade,groundY)=>scene.unit*(GRADE_EXTENT[grade]??GRADE_EXTENT.medium)*perspectiveAt(depthAt(scene,groundY),scene.intensity);
// ground = {x, y}: bottom-centre of the unrotated image. Returns a centre-based transform core {x,y,w,h,rotation,area}.
// Fitting prefers MOVING the product inward over shrinking it: near an edge, or when rotated, it slides until its
// (rotated) bounding box is inside P. It is only made smaller when P itself is too small, or when an upright
// product standing far back would poke out of the top (it must stay on its ground line).
function placeAt(scene,aspect,ground,requestedArea,rotation=0){const s=scene.safe,W=s.right-s.left,H=s.bottom-s.top,ratio=Math.sqrt(clamp(aspect||.74,.24,4.4)),rad=rotation*Math.PI/180,co=Math.abs(Math.cos(rad)),si=Math.abs(Math.sin(rad)),perW=ratio*co+si/ratio,perH=ratio*si+co/ratio;
 let area=Math.max(0,Math.min(Number.isFinite(requestedArea)?Math.max(0,requestedArea):0,W/perW,H/perH));const gy=clamp(ground.y,s.top+scene.marginTop,s.bottom);
 // bottom edge of the bounding box: the ground line for an upright product; a tilted one is lifted so its lowest corner stays inside P
 area=Math.min(area,2*(gy-s.top)/(perH+1/ratio));let bottom;
 const w=area*ratio,h=area/ratio,bw=area*perW,bh=area*perH,x=bw>=W?(s.left+s.right)/2:clamp(ground.x,s.left+bw/2,s.right-bw/2);bottom=Math.min(s.bottom,gy+(bh-h)/2);return {x,y:bottom-bh/2,w,h,rotation,area};}
const groundOf=t=>({x:t.x,y:t.y+t.h/2});
// Template anchors: bottom-centre of the 商品_A/B/C layer boxes (B stands at the back). With fewer than three
// products and no explicit place, they stand side by side at the front instead of leaving a hole.
function anchorsFor(template,products){const l=template.layers,p=l['P_範圍'],at=k=>({x:l['商品_'+k].centerX,y:l['商品_'+k].y+l['商品_'+k].height}),all={A:at('A'),B:at('B'),C:at('C')},frontY=Math.max(all.A.y,all.C.y);
 if(products.length>=3||products.some(q=>q.place))return products.map(q=>all[q.place??q.slot]??all.B);if(products.length===2)return [{x:p.x+p.width*.3,y:frontY},{x:p.x+p.width*.7,y:frontY}];return [{x:p.x+p.width/2,y:frontY}];}
// Where designers put the product group, measured from 570 finished reference banners (2026-12-16): for every
// category and size the median [left, right, top, bottom] of the group as fractions of P_範圍. The group fills almost
// all of P, products overlap, and the front row stands on `bottom`.
// Products must neither cover nor be covered by the LOGO or the copy (主標／副標／日期): keep 10 px clear.
const KEEP_CLEAR=10;
function keepOut(template,overrides={},dateVisible=true){const l=template.layers,zones=[],seen=new Set(),add=(label,layer,o={})=>{if(!layer)return;const w=o.w??layer.width,h=o.h??layer.height,x=(o.x??layer.centerX??(layer.x+w/2))-w/2,y=(o.y??layer.centerY??(layer.y+h/2))-h/2,key=[label,x,y,w,h].join();if(seen.has(key))return;seen.add(key);zones.push({label,x:x-KEEP_CLEAR,y:y-KEEP_CLEAR,width:w+2*KEEP_CLEAR,height:h+2*KEEP_CLEAR});};for(const k of Object.keys(l))if(k.includes('_LOGO_'))add('LOGO',l[k]);add('主標',l['主標'],overrides['主標']);add('副標',l['副標'],overrides['副標']);if(dateVisible)add('日期',l['日期'],overrides['日期']);return zones;}
const boxHits=(b,z)=>b.x-b.w/2<z.x+z.width&&b.x+b.w/2>z.x&&b.y-b.h/2<z.y+z.height&&b.y+b.h/2>z.y;
// label of the first zone the (rotated) product box touches, or null
function zoneHit(t,zones){const a=aabb(t),b={x:t.x,y:t.y,w:a.w,h:a.h};return zones.find(z=>boxHits(b,z))?.label??null;}
const LAYOUT_STATS={"default":{"1200x1200":[0.03,0.98,0.0,1.0],"1200x628":[0.0,0.99,0.0,0.95],"960x1200":[0.01,0.99,0.03,0.87]},"by":{"EL/3C":{"1200x1200":[0.04,0.93,0.05,0.97],"1200x628":[0.04,0.98,0.0,0.87],"960x1200":[0.0,0.92,0.08,0.79]},"EL/Game":{"1200x1200":[0.0,1.0,0.01,1.0],"1200x628":[0.0,1.0,0.0,0.95],"960x1200":[0.0,1.0,0.05,0.85]},"EL/HE":{"1200x1200":[0.0,1.0,0.08,1.0],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.07,1.0]},"EL/M&G":{"1200x1200":[0.03,0.93,0.0,1.0],"1200x628":[0.01,0.98,0.0,0.89],"960x1200":[0.04,0.95,0.07,0.84]},"FMCG/1_F&B":{"1200x1200":[0.05,0.95,0.0,1.0],"1200x628":[0.02,0.98,0.0,0.97],"960x1200":[0.05,0.96,0.07,0.91]},"FMCG/2_Baby & Kids":{"1200x1200":[0.11,0.89,0.01,0.98],"1200x628":[0.0,0.98,0.0,0.92],"960x1200":[0.07,0.97,0.01,0.83]},"FMCG/3_TKB":{"1200x1200":[0.05,0.95,0.0,1.0],"1200x628":[0.0,1.0,0.0,0.95],"960x1200":[0.0,0.96,0.0,0.85]},"FMCG/4_Beauty":{"1200x1200":[0.0,1.0,0.0,0.99],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.01,1.0,0.01,0.99]},"FMCG/5_Health":{"1200x1200":[0.04,0.98,0.0,0.91],"1200x628":[0.0,0.99,0.0,0.86],"960x1200":[0.06,0.98,0.0,0.79]},"FMCG/6_Pets":{"1200x1200":[0.0,0.98,0.0,0.95],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.01,0.83]},"Fashion/Accessories":{"1200x1200":[0.06,0.95,0.01,0.99],"1200x628":[0.0,0.98,0.0,0.94],"960x1200":[0.04,0.97,0.06,0.89]},"Fashion/Bags":{"1200x1200":[0.01,0.98,0.01,1.0],"1200x628":[0.0,1.0,0.0,0.88],"960x1200":[0.0,0.99,0.05,0.9]},"Fashion/Men's Apparel":{"1200x1200":[0.11,1.0,0.0,1.0],"1200x628":[0.0,0.98,0.0,1.0],"960x1200":[0.07,1.0,0.0,1.0]},"Fashion/Shoes":{"1200x1200":[0.04,0.95,0.0,1.0],"1200x628":[0.0,0.98,0.0,0.95],"960x1200":[0.03,0.96,0.06,0.9]},"Fashion/Watches":{"1200x1200":[0.11,0.93,0.0,0.97],"1200x628":[0.01,0.98,0.0,0.91],"960x1200":[0.08,0.96,0.05,0.85]},"Fashion/Women's Apparel":{"1200x1200":[0.0,1.0,0.0,1.0],"1200x628":[0.0,0.99,0.0,1.0],"960x1200":[0.0,0.95,0.0,1.0]},"Lifestyle/Books & Magazine":{"1200x1200":[0.04,0.98,0.04,0.82],"1200x628":[0.03,0.98,0.0,0.76],"960x1200":[0.01,0.99,0.05,0.67]},"Lifestyle/H&L":{"1200x1200":[0.0,1.0,0.02,0.91],"1200x628":[0.0,1.0,0.0,0.86],"960x1200":[0.0,1.0,0.02,0.8]},"Lifestyle/H&L_Stationery":{"1200x1200":[0.0,1.0,0.01,1.0],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.02,1.0]},"Lifestyle/Life & Entertainment":{"1200x1200":[0.0,1.0,0.01,1.0],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.04,1.0]},"Lifestyle/Motors":{"1200x1200":[0.02,1.0,0.0,1.0],"1200x628":[0.0,1.0,0.0,1.0],"960x1200":[0.0,1.0,0.04,0.9]},"Lifestyle/Sports & Outdoors":{"1200x1200":[0.05,0.95,0.0,0.97],"1200x628":[0.0,0.98,0.0,0.89],"960x1200":[0.03,0.98,0.02,0.83]}}};
// Ken's rule (2026-12-16): one arrangement only (left / middle / right, the middle one behind) and any two products may
// overlap by at most 5% of the smaller one's AREA, measured on the real outlines (alpha masks), not the boxes.
const CLUSTER={overlapLimit:.05,widthOverlapMax:.6,backLift:.15,inset:.02};
// 相片框: white border, slight tilt, soft shadow — the look of the Fashion reference banners. By default only for
// photos that are not cut out, and only in categories that usually show people. product.frame (true/false) overrides.
const FRAME={border:.036,tilt:[-6,5,-4],auto:category=>/^Fashion\//.test(category??'')||category==='FMCG/2_Baby & Kids'};
const frameApplies=meta=>!!meta&&!meta.hasAlpha;// any photo that is not cut out, white backdrop included
function isFramed(product,category,meta){if(product.frame===true)return true;if(product.frame===false)return false;return FRAME.auto(category)&&frameApplies(meta);}
function setFrame(state,creativeId,productId,on){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId),p=c?.products.find(q=>q.id===productId);if(!p)throw Error('找不到商品');p.frame=!!on;for(const s of SIZES){const t=c.variants[s].transforms[p.id];if(t)t.locks={...t.locks,rotation:false};}return next;}
// Share of the smaller product's outline that the two placed products have in common (0–1). mask: n×n grid of 0/1
// over the image (row-major); without a mask, or for a framed photo, the whole rectangle counts.
const maskHit=(it,x,y)=>{const u=(x-(it.x-it.w/2))/it.w,v=(y-(it.y-it.h/2))/it.h;if(u<0||u>=1||v<0||v>=1)return false;if(!it.mask)return true;return it.mask[Math.floor(v*it.n)*it.n+Math.floor(u*it.n)]>0;};
const maskShare=it=>{if(!it.mask)return 1;let c=0;for(const v of it.mask)if(v)c++;return Math.max(c/it.mask.length,.02);};
function overlapShare(a,b){const x0=Math.max(a.x-a.w/2,b.x-b.w/2),x1=Math.min(a.x+a.w/2,b.x+b.w/2),y0=Math.max(a.y-a.h/2,b.y-b.h/2),y1=Math.min(a.y+a.h/2,b.y+b.h/2);if(x1<=x0||y1<=y0)return 0;const N=36,dx=(x1-x0)/N,dy=(y1-y0)/N;let hit=0;for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=x0+(i+.5)*dx,y=y0+(j+.5)*dy;if(maskHit(a,x,y)&&maskHit(b,x,y))hit++;}return hit/(N*N)*(x1-x0)*(y1-y0)/Math.min(a.w*a.h*maskShare(a),b.w*b.h*maskShare(b));}
function clusterBox(template,category,scene){const size=`${template.canvas.width}x${template.canvas.height}`,st=LAYOUT_STATS.by[category]?.[size]??LAYOUT_STATS.default[size]??[0,1,0,1],p=scene.p,s=scene.safe,l=Math.min(st[0]+CLUSTER.inset,.3),r=Math.max(st[1]-CLUSTER.inset,.7),t=Math.min(st[2],.25),b=Math.max(st[3],.7);return {left:Math.max(s.left,p.x+p.width*l),right:Math.min(s.right,p.x+p.width*r),top:Math.max(s.top,p.y+p.height*t),bottom:Math.min(s.bottom,p.y+p.height*b)};}
const placeRank=a=>'ABC'.indexOf(a.place??a.slot);
// Deterministic group layout learned from the reference banners: products stand left→right by place, the middle one of
// three stands a little further back, and one common scale makes the group as large as the measured box allows.
// Neighbours are pushed together only as far as needed to fill the width AND never beyond the 5% area rule.
// Grades and perspective still set the relative sizes. Locks are honoured: position, scale, rotation.
function solve(template,products,profile,old={},category=null){const p=template.layers['P_範圍'];if(!p)return {ok:true,transforms:{},warnings:[]};if(!validProfile(profile))return {ok:false,reason:'校準參數超出範圍'};const ordered=[...products].sort((a,b)=>placeRank(a)-placeRank(b)||a.slot.localeCompare(b.slot));if(ordered.some(a=>!a.meta||!(a.meta.width>0&&a.meta.height>0)))return {ok:false,reason:'素材尚未確認或無法解碼'};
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
function safeFilename(c,size){return `${c.category.replace(/[<>:"\\|?*]/g,'_')}/PMAX_${c.index}/PMAX_${c.index}_${size}.jpg`;}
function datePolicy(v){if(!v.dateRequired)return {visible:false,ok:true,text:''};return {visible:!!v.dateText.trim(),ok:!!v.dateText.trim(),text:v.dateText.trim()};}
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
function diffReimport(old,fresh){const next=clone(old),report={added:[],removed:[],moved:[],copyChanged:[],productChanged:[],productAdded:[],productRemoved:[],unchanged:0};const {pairs,claimed}=pairCreatives(old,fresh),freshIds=new Set(fresh.map(c=>c.id));
 const merged=fresh.map(c=>{const prev=pairs.get(c.id);if(!prev){report.added.push({id:c.id,main:c.copy.main});return clone(c);}let touched=false;const out=clone(prev);delete out.orphan;if(prev.id!==c.id){report.moved.push({from:prev.id,to:c.id,main:c.copy.main});touched=true;}Object.assign(out,{id:c.id,sheet:c.sheet,row:c.row,hint:c.hint,sourceCopy:c.sourceCopy,index:c.index});
  if(c.sourceCopy!==prev.sourceCopy){out.copy=clone(c.copy);if(c.copy.main!==prev.copy.main||c.copy.sub!==prev.copy.sub){report.copyChanged.push({id:c.id,from:prev.copy,to:c.copy});touched=true;}}
  out.products=c.products.map(fp=>{const pp=prev.products.find(q=>q.slot===fp.slot);if(!pp){report.productAdded.push({id:c.id,slot:fp.slot,name:fp.name});touched=true;return clone(fp);}const kept={...clone(pp),id:fp.id,cell:fp.cell,hint:fp.hint,name:fp.name,url:fp.url};if(pp.name!==fp.name||pp.url!==fp.url){report.productChanged.push({id:c.id,slot:fp.slot,from:pp.name,to:fp.name,linkOnly:pp.name===fp.name,bound:!!pp.binding});touched=true;if(pp.binding)kept.needsReview=true;}if(pp.id!==fp.id)for(const s of SIZES){const t=out.variants[s].transforms;if(t[pp.id]){t[fp.id]=t[pp.id];delete t[pp.id];}}return kept;});
  for(const pp of prev.products)if(!c.products.some(fp=>fp.slot===pp.slot)){report.productRemoved.push({id:c.id,slot:pp.slot,name:pp.name});touched=true;for(const s of SIZES)delete out.variants[s].transforms[pp.id];}
  for(const s of SIZES)out.variants[s].originalName=c.variants[s].originalName;if(!touched)report.unchanged++;return out;});
 next.creatives=merged;
 // Groups no longer in the work order stay, flagged. If their number is now used by another group they take an M-number.
 for(const c of old.creatives){if(c.manual){next.creatives.push(clone(c));continue;}if(claimed.has(c.id))continue;const out=clone(c);if(!c.orphan)report.removed.push({id:c.id,main:c.copy.main});out.orphan=true;if(freshIds.has(c.id))rekeyManual(out,out.category,nextManualIndex(next,out.category));next.creatives.push(out);}
 return {next,report};}
const mergeReimport=(old,fresh)=>diffReimport(old,fresh).next;
// ── manual groups ──
const blankVariants=index=>Object.fromEntries(SIZES.map(s=>[s,{originalName:`PMAX_${index}_${s}`,dateText:'',note:'',dateRequired:false,transforms:{},text:{},logo:'auto',appliedVersion:0,calibrationStatus:'pending'}]));
const manualProduct=(id,slot)=>({id:`${id}/M${slot}`,cell:'商品 '+slot,name:'手動商品 '+slot,url:'',hint:'',slot,binding:null,manualGrade:null});
function nextManualIndex(state,category){let n=1;while(state.creatives.some(c=>c.category===category&&c.index==='M'+n))n++;return 'M'+n;}
// Manual groups use PMAX_M1, PMAX_M2… so they can never collide with a group number from a work order.
function addCreative(state,category,sourceId=null){const next=clone(state),index=nextManualIndex(next,category),id=`${category}/PMAX_${index}`;let c;const src=sourceId&&next.creatives.find(x=>x.id===sourceId);
 if(src){c=clone(src);const ids=new Map(src.products.map(p=>[p.id,`${id}/M${p.slot}`]));Object.assign(c,{id,index,category,manual:true,sheet:'',row:0,sourceCopy:''});delete c.orphan;c.products=c.products.map(p=>({...p,id:ids.get(p.id),cell:'商品 '+p.slot,needsReview:undefined}));c.products.forEach(p=>delete p.needsReview);for(const s of SIZES){const v=c.variants[s];v.originalName=`PMAX_${index}_${s}`;v.transforms=Object.fromEntries(Object.entries(v.transforms).filter(([k])=>ids.has(k)).map(([k,t])=>[ids.get(k),t]));}}
 else c={id,sheet:'',category,index,row:0,hint:'',manual:true,copy:{main:'',sub:''},sourceCopy:'',products:['A','B','C'].map(slot=>manualProduct(id,slot)),variants:blankVariants(index)};
 const at=src?next.creatives.indexOf(src)+1:next.creatives.length;next.creatives.splice(at,0,c);return {next,id};}
function removeCreative(state,id){if(state.creatives.length<=1)throw Error('專案至少需保留一組製作物');const next=clone(state);next.creatives=next.creatives.filter(c=>c.id!==id);if(next.creatives.length===state.creatives.length)throw Error('找不到這組製作物');return next;}
// Only manual groups may change their product slots; work-order groups follow the work order.
function setManualSlot(state,id,slot,present){const next=clone(state),c=next.creatives.find(x=>x.id===id);if(!c?.manual)throw Error('只有手動新增的組別可以增減商品');const has=c.products.find(p=>p.slot===slot);if(present&&!has){c.products.push(manualProduct(id,slot));c.products.sort((a,b)=>a.slot.localeCompare(b.slot));}if(!present&&has){if(c.products.length<=1)throw Error('至少需保留一個商品');c.products=c.products.filter(p=>p!==has);for(const s of SIZES)delete c.variants[s].transforms[has.id];}return next;}
function acknowledgeProduct(state,id,productId){const next=clone(state),p=next.creatives.find(x=>x.id===id)?.products.find(q=>q.id===productId);if(p)delete p.needsReview;return next;}


// Exact source evidence only. A folder hint or approximate product title is not evidence.
function resolveStrict(product,assets){const hint=String(product.hint??'').trim();if(!/\.(png|jpe?g|webp|avif|gif)$/i.test(hint))return {status:'MISSING',candidates:[]};const normalized=normalize(hint.replace(/\\/g,'/'));const matching=assets.filter(a=>{const path=normalize(a.path.replace(/\\/g,'/'));return normalized.includes('/')?path===normalized||path.endsWith('/'+normalized):normalize(a.name)===normalized;});return {status:matching.length===1?'MATCHED':matching.length?'AMBIGUOUS':'MISSING',candidates:matching};}

// ── v3.3 asset library and save file (pure state transforms; no I/O) ──
const assetKey=a=>a.hash+'|'+a.path;
function assetUsage(state){const usage=new Map();for(const c of state.creatives)for(const p of c.products)if(p.binding){const k=assetKey(p.binding);if(!usage.has(k))usage.set(k,[]);usage.get(k).push({creative:c.id,product:p.id,label:`${c.category.split('/').pop().replace(/^\d+_/,'')} PMAX_${c.index} 商品 ${p.slot}`});}return usage;}
// Deleting an asset unbinds the products that use it. Transforms (position/size overrides) are kept for the next image.
function removeAssets(state,keys){const drop=new Set(keys),next=clone(state),affected=[];next.extraAssets=next.extraAssets.filter(a=>!drop.has(assetKey(a)));for(const c of next.creatives)for(const p of c.products)if(p.binding&&drop.has(assetKey(p.binding))){affected.push({creative:c.id,product:p.id});p.binding=null;}return {next,affected};}
// The save file carries only uploaded images that a product actually uses.
function saveView(state){const used=assetUsage(state),view=clone(state);view.extraAssets=view.extraAssets.filter(a=>used.has(assetKey(a)));return view;}
// Bindings that point at images no longer shipped with the tool: adopt them as uploads when the bytes are available
// (blobs: Map hash→{size}), otherwise unbind. With blobs given, uploads whose bytes are missing are dropped too.
function adoptBindings(state,builtin,blobs=null){let adopted=0,unbound=0;state.extraAssets??=[];if(blobs)state.extraAssets=state.extraAssets.filter(a=>blobs.has(a.hash));const known=new Set([...builtin,...state.extraAssets].map(assetKey));for(const c of state.creatives)for(const p of c.products){if(!p.binding||known.has(assetKey(p.binding)))continue;const blob=blobs?.get(p.binding.hash);if(blob){state.extraAssets.push({hash:p.binding.hash,path:p.binding.path,name:baseName(p.binding.path),custom:true,bytes:blob.size});known.add(assetKey(p.binding));adopted++;}else{p.binding=null;unbound++;}}return {adopted,unbound};}
// A short J-column hint ("A", "用品") narrows candidates to an uploaded sub-folder of the same name; otherwise show all.
function folderMatch(hint,assets){const h=normalize(hint);if(!h||/[\\/:]/.test(h))return {list:assets,matched:false};const inFolder=assets.filter(a=>a.path.split('/').slice(0,-1).some(seg=>normalize(seg)===h));return inFolder.length?{list:inFolder,matched:true}:{list:assets,matched:false};}
const folderCandidates=(hint,assets)=>folderMatch(hint,assets).list;

// ── v3.3 phase E ──
const COPY_LIMITS={main:8,sub:7};
// Full-width characters count 1, half-width (ASCII letters, digits, $ %) count 0.5 — the usual copy convention, and the one the
// work orders follow ("低溫配送$799免運" is given as 8 字). Over the limit means the whole-number part exceeds it.
const copyLength=text=>{let n=0;for(const ch of String(text??'').replace(/\s/g,''))n+=ch.codePointAt(0)<0x7f?.5:1;return n;};
function copyWarnings(copy){const out=[];for(const [key,label] of [['main','主標'],['sub','副標']]){const n=copyLength(copy?.[key]);if(Math.floor(n)>COPY_LIMITS[key])out.push(`${label}超過 ${COPY_LIMITS[key]} 字（目前 ${n} 字）`);}return out;}
// Copy one kind of setting from one size to the group's other sizes. Position and size are never copied.
// what: 'shadow' (one product), 'logo' (all four sizes), 'layer' (z-order + rotation of every product).
function applyAcross(state,creativeId,fromSize,what,templates,productId=null){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId);if(!c)throw Error('找不到這組製作物');const from=c.variants[fromSize],applied=[],skipped=[];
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
const CUTOUT={white:236,chroma:20,tolerance:5,halo:26};
function borderColor(d,w,h){const r=[],g=[],b=[];const take=(x,y)=>{const i=(y*w+x)*4;if(d[i+3]>=250){r.push(d[i]);g.push(d[i+1]);b.push(d[i+2]);}};for(let x=0;x<w;x++){take(x,0);take(x,h-1);}for(let y=1;y<h-1;y++){take(0,y);take(w-1,y);}if(!r.length)return null;const mid=a=>a.sort((p,q)=>p-q)[a.length>>1];return [mid(r),mid(g),mid(b)];}
const offBy=(d,i,c)=>Math.max(Math.abs(d[i]-c[0]),Math.abs(d[i+1]-c[1]),Math.abs(d[i+2]-c[2]));
// A photo on a plain white backdrop: no real transparency, a near-white neutral border colour, and (almost) the whole border has it.
function detectWhiteBackground(d,w,h,options={}){const o={...CUTOUT,...options};if(w<8||h<8)return false;let transparent=0;for(let i=3;i<d.length;i+=4)if(d[i]<250)transparent++;if(transparent/(w*h)>.01)return false;const c=borderColor(d,w,h);if(!c||Math.min(...c)<o.white||Math.max(...c)-Math.min(...c)>o.chroma)return false;let border=0,same=0;const test=(x,y)=>{border++;if(offBy(d,(y*w+x)*4,c)<=o.tolerance*2)same++;};for(let x=0;x<w;x++){test(x,0);test(x,h-1);}for(let y=1;y<h-1;y++){test(0,y);test(w-1,y);}return same/border>=.92;}
// Flood from the border through backdrop-coloured pixels only, so white areas enclosed by the product are kept.
// Returns the new pixels, the tight bounds of what is left, and how much was removed.
function removeWhiteBackground(src,w,h,options={}){const o={...CUTOUT,...options},d=new Uint8ClampedArray(src),n=w*h,c=borderColor(d,w,h)??[255,255,255],mark=new Uint8Array(n),stack=new Int32Array(n);let top=0;const push=p=>{if(!mark[p]&&(d[p*4+3]<8||offBy(d,p*4,c)<=o.tolerance)){mark[p]=1;stack[top++]=p;}};
 for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
 while(top){const p=stack[--top],x=p%w,y=(p-x)/w;if(x>0)push(p-1);if(x<w-1)push(p+1);if(y>0)push(p-w);if(y<h-1)push(p+w);}
 let removed=0,x0=w,y0=h,x1=-1,y1=-1;for(let p=0;p<n;p++){if(mark[p]){d[p*4+3]=0;removed++;continue;}const x=p%w,y=(p-x)/w;
  // one-pixel fringe: a pixel touching the removed area that is still close to the backdrop colour is its anti-aliased halo → fade it
  if((x>0&&mark[p-1])||(x<w-1&&mark[p+1])||(y>0&&mark[p-w])||(y<h-1&&mark[p+w])){const off=offBy(d,p*4,c);if(off<o.halo)d[p*4+3]=Math.round(d[p*4+3]*Math.max(.2,off/o.halo));}
  if(d[p*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
 return {data:d,removed:removed/n,bounds:x1<0?null:{x:x0,y:y0,width:x1-x0+1,height:y1-y0+1}};}
// Asset pixels actually drawn: the cut-out when one is set, otherwise the original upload.
const imageHash=a=>a?.cutout?.hash??a?.hash;
// Turning a cut-out on or off changes the outline and proportions, so shadows that were never touched by hand
// go back to their default for the new image (caller then re-solves the layout).
function setCutouts(state,changes){const next=clone(state),touched=new Set();for(const a of next.extraAssets){const k=assetKey(a);if(!changes.has(k))continue;const c=changes.get(k);if(c)a.cutout={hash:c.hash,bytes:c.bytes};else delete a.cutout;touched.add(k);}const creatives=[];for(const c of next.creatives){let hit=false;for(const p of c.products)if(p.binding&&touched.has(assetKey(p.binding))){hit=true;for(const s of SIZES){const t=c.variants[s].transforms[p.id];if(t&&!t.locks?.shadow)delete t.shadow;}}if(hit)creatives.push(c.id);}return {next,creatives};}

// ── F3 simple-mode edits ──
const PLACES=[['A','A 左前'],['B','B 後方'],['C','C 右前']];
const placeOf=p=>p.place??p.slot;
// Give a product a standing place; whoever stood there takes the place it left. Both go back to the automatic
// position of their new place (size overrides are kept).
function swapPlace(state,creativeId,productId,place){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId),p=c?.products.find(q=>q.id===productId);if(!p||!PLACES.some(([k])=>k===place))throw Error('站位不合法');const from=placeOf(p);if(from===place)return next;const other=c.products.find(q=>q!==p&&placeOf(q)===place);for(const q of c.products)q.place=placeOf(q);p.place=place;if(other)other.place=from;for(const q of [p,other])if(q)for(const s of SIZES){const t=c.variants[s].transforms[q.id];if(t){t.locks={...t.locks,position:false};delete t.z;}}return next;}
// Grade from the card: a chosen grade is a manual, confirmed grade; null returns to the automatic estimate.
function setGrade(state,creativeId,productId,grade){const next=clone(state),p=next.creatives.find(x=>x.id===creativeId)?.products.find(q=>q.id===productId);if(!p)throw Error('找不到商品');if(grade===null){p.manualGrade=null;delete p.gradeConfirmed;}else{if(!GRADE_EXTENT[grade])throw Error('等級不合法');p.manualGrade=grade;p.gradeConfirmed=true;}for(const s of SIZES){const t=next.creatives.find(x=>x.id===creativeId).variants[s].transforms[p.id];if(t)t.locks={...t.locks,scale:false};}return next;}
function confirmGrade(state,creativeId,productId){const next=clone(state),p=next.creatives.find(x=>x.id===creativeId)?.products.find(q=>q.id===productId);if(p)p.gradeConfirmed=true;return next;}
// A new image for a product slot: the place stays, size and untouched shadow follow the new image.
function bindAsset(state,creativeId,productId,asset){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId),p=c?.products.find(q=>q.id===productId);if(!p)throw Error('找不到商品');p.binding=asset?{hash:asset.hash,path:asset.path}:null;delete p.needsReview;p.manualGrade=null;delete p.gradeConfirmed;for(const s of SIZES){const t=c.variants[s].transforms[p.id];if(!t)continue;if(!asset){continue;}t.locks={...t.locks,scale:false};if(!t.locks.shadow)delete t.shadow;}return next;}
// Light, length and style are set for the whole group (all products, three sizes), as in the HBN demo.
function applyScene(state,creativeId,patch){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId);if(!c)throw Error('找不到這組製作物');let count=0;for(const s of SIZES.slice(0,3))for(const t of Object.values(c.variants[s].transforms)){t.shadow={...effectiveShadow(t),...patch};t.locks={...t.locks,shadow:true};count++;}return {next,count};}
function sceneShadow(creative,size){const list=Object.values(creative.variants[size]?.transforms??{}).map(t=>effectiveShadow(t));if(!list.length)return null;const same=k=>list.every(x=>x[k]===list[0][k])?list[0][k]:null,enabled=same('enabled'),mode=same('mode');return {light:same('lightAngle'),length:same('lengthPercent'),style:enabled===false?'off':enabled&&(mode==='smart'||mode==='ground')?mode:null};}
// Back to the automatic 曝品 layout for the whole group: position, size and rotation overrides are dropped.
function resetLayout(state,creativeId){const next=clone(state),c=next.creatives.find(x=>x.id===creativeId);if(!c)throw Error('找不到這組製作物');for(const s of SIZES.slice(0,3))for(const t of Object.values(c.variants[s].transforms)){t.locks={shadow:t.locks?.shadow};delete t.z;}return next;}

// ── F5 import confirmation: suggestions only, nothing is bound until the user confirms ──
const plain=x=>normalize(x).replace(/\.(png|jpe?g|webp|avif|gif)$/gi,'').replace(/[\s_\-—·・,，.。:：;；!！?？'"“”‘’()（）\[\]【】《》〈〉<>{}|｜/\\+＋*＊%％&＆~～#＃@＠^$]/g,'');
const bigrams=x=>{const out=new Set();for(let i=0;i<x.length-1;i++)out.add(x.slice(i,i+2));return out;};
// How much of the file name is found in the work-order product name (0–1). File names are short, product titles long.
function matchScore(productName,assetName){const a=plain(baseName(assetName)),p=plain(productName);if(a.length<2||p.length<2)return 0;const ga=bigrams(a),gp=bigrams(p);let hit=0;for(const g of ga)if(gp.has(g))hit++;return hit<2?0:hit/ga.size;}// one shared pair of characters ("x2") is coincidence, not a match
// Per group: candidates are the hinted folder (or everything). Best name matches are paired first; when the folder
// holds exactly as many images as there are products left, the remainder is paired by elimination and marked low.
function suggestBindings(creative,pool){const open=creative.products.filter(p=>!p.binding),{list:candidates,matched:narrowed}=folderMatch(creative.hint,pool),out=new Map(open.map(p=>[p.id,{asset:null,score:0,confidence:'none'}])),pairs=[];
 /* Name first, folder second: every image is compared by product name. The hinted folder (column J) and a 去背 folder only decide between images whose names match equally well. */
 const inHint=new Set(narrowed?candidates.map(assetKey):[]),rank=a=>(inHint.has(assetKey(a))?0:2)+(/去背|cutout/i.test(a.path)?0:1);
 for(const p of open)for(const a of pool){const score=matchScore(p.name,a.name);if(score>0)pairs.push({p,a,score,back:matchScore(a.name.replace(/\.\w+$/,''),p.name.replace(/[\\/]/g,' '))});}pairs.sort((x,y)=>y.score-x.score||y.back-x.back||rank(x.a)-rank(y.a)||x.p.slot.localeCompare(y.p.slot)||x.a.path.localeCompare(y.a.path));
 const usedP=new Set(),usedA=new Set();for(const {p,a,score} of pairs){if(score<(inHint.has(assetKey(a))?.25:.5)||usedP.has(p.id)||usedA.has(assetKey(a)))continue;usedP.add(p.id);usedA.add(assetKey(a));out.set(p.id,{asset:a,score,confidence:score>=.6?'high':'low'});}
 /* only when no name matched at all inside or outside the folder: a hinted folder holding exactly one image per product is paired in order, to be confirmed */
 const restP=open.filter(p=>!usedP.has(p.id)),restA=candidates.filter(a=>!usedA.has(assetKey(a)));if(narrowed&&restP.length&&restP.length===restA.length&&candidates.length===open.length){const order=[...restA].sort((x,y)=>x.path.localeCompare(y.path));restP.forEach((p,i)=>out.set(p.id,{asset:order[i],score:0,confidence:'low'}));}
 return {candidates,narrowed,suggestions:out};}
// choices: Map productId → asset|null. Applies every pairing in one state.
function bindMany(state,choices){let next=state;const creatives=new Set();for(const c of state.creatives)for(const p of c.products){if(!choices.has(p.id))continue;const a=choices.get(p.id);if(!a)continue;next=bindAsset(next,c.id,p.id,a);creatives.add(c.id);}return {next:next===state?clone(state):next,creatives:[...creatives]};}
// grades: Map productId → {grade, auto}. Everything listed becomes confirmed; a grade that differs from the estimate is stored as manual.
function confirmGrades(state,grades){const next=clone(state),changed=new Set();for(const c of next.creatives)for(const p of c.products){const g=grades.get(p.id);if(!g)continue;p.gradeConfirmed=true;if(g.grade!==g.auto){if(!GRADE_EXTENT[g.grade])throw Error('等級不合法');p.manualGrade=g.grade;changed.add(c.id);for(const s of SIZES){const t=c.variants[s].transforms[p.id];if(t)t.locks={...t.locks,scale:false};}}}return {next,creatives:[...changed]};}
function setCopies(state,copies){const next=clone(state);for(const c of next.creatives){const v=copies.get(c.id);if(v)c.copy={main:String(v.main??c.copy.main),sub:String(v.sub??c.copy.sub)};}return next;}

// ── depth order and cross-size linking ──
// Draw order, back → front. Automatic: the product standing farther back (higher ground line) is drawn first, so
// dragging a product forward also brings it in front. Only when the user set an order by hand (locks.z) is z used.
function depthOrder(transforms){const list=Object.entries(transforms).filter(([,t])=>t&&t.w>0),manual=list.some(([,t])=>t.locks?.z);return list.sort(manual?((a,b)=>(a[1].z??0)-(b[1].z??0)||groundOf(a[1]).y-groundOf(b[1]).y||a[0].localeCompare(b[0])):((a,b)=>groundOf(a[1]).y-groundOf(b[1]).y||a[0].localeCompare(b[0]))).map(([id])=>id);}
// Manual step forward/back: freezes the current automatic order into z first, then swaps with the neighbour.
function stepDepth(state,creativeId,size,productId,delta){const next=clone(state),v=next.creatives.find(c=>c.id===creativeId)?.variants[size];if(!v?.transforms[productId])throw Error('找不到商品');const order=depthOrder(v.transforms),i=order.indexOf(productId),j=Math.max(0,Math.min(order.length-1,i+Math.sign(delta)));order.splice(i,1);order.splice(j,0,productId);order.forEach((id,z)=>{const t=v.transforms[id];t.z=z;t.locks={...t.locks,z:true};});return next;}
// Carries one product's adjustment in `fromSize` to the other product sizes of the same group (MUTATES state).
// The three P areas differ in shape, so what is carried is relative: where the product stands inside P (fractions),
// how large it is compared with its automatic size there, and its rotation. Each size still fits it inside its own P.
function linkTransform(state,creativeId,fromSize,productId,templates,info,before=null){const c=state.creatives.find(x=>x.id===creativeId),src=c?.variants[fromSize]?.transforms[productId];if(!src||fromSize==='600x400')return [];const from=sceneOf(templates[fromSize],state.profiles[fromSize]),g=groundOf(src),u=(g.x-from.p.x)/from.p.width,v=(g.y-from.p.y)/from.p.height,grow=before&&before.w>0?Math.sqrt(src.w*src.h)/Math.sqrt(before.w*before.h):1,applied=[];
 // each size keeps its own scale: the destination grows or shrinks by the same proportion as the source just did
 for(const s of SIZES.slice(0,3)){if(s===fromSize)continue;const t=c.variants[s].transforms[productId];if(!t)continue;const to=sceneOf(templates[s],state.profiles[s]),ground={x:to.p.x+u*to.p.width,y:clamp(to.p.y+v*to.p.height,to.safe.top+to.marginTop,to.safe.bottom)},core=placeAt(to,info.aspect,ground,Math.sqrt(t.w*t.h)*grow,src.rotation);Object.assign(t,{x:core.x,y:core.y,w:core.w,h:core.h,rotation:core.rotation});t.locks={...t.locks,position:!!src.locks?.position,scale:!!src.locks?.scale,rotation:!!src.locks?.rotation};applied.push(s);}return applied;}

return Object.freeze({SIZES,SHEETS,DEFAULT_PROFILE,GRADE_EXTENT,profileOf,DEFAULT_RULES,PALETTES,fillPalettes,clone,normalize,baseName,gradeLabel,classify,parseCopy,isWorkOrderSheet,countGroups,scanSheets,categoriesFromCatalog,matchCategory,autoSheetMap,parseSheets,initialState,validProfile,aabb,within,overlap,sceneOf,depthAt,perspectiveAt,naturalArea,placeAt,groundOf,anchorsFor,KEEP_CLEAR,keepOut,zoneHit,LAYOUT_STATS,CLUSTER,FRAME,frameApplies,isFramed,setFrame,overlapShare,clusterBox,solve,safeFilename,datePolicy,diffReimport,mergeReimport,addCreative,removeCreative,setManualSlot,acknowledgeProduct,resolveStrict,assetKey,assetUsage,removeAssets,saveView,adoptBindings,folderMatch,folderCandidates,COPY_LIMITS,copyLength,copyWarnings,applyAcross,CUTOUT,detectWhiteBackground,removeWhiteBackground,imageHash,setCutouts,PLACES,placeOf,swapPlace,setGrade,confirmGrade,bindAsset,applyScene,sceneShadow,resetLayout,matchScore,suggestBindings,bindMany,confirmGrades,setCopies,depthOrder,stepDepth,linkTransform});
})();
const I=(()=>{
const {parseSheets}=C;
const enc=new TextEncoder(),dec=new TextDecoder();const MAX=512*1024*1024;
async function sha(blob){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function safePath(n){return !!n&&!n.includes('\\')&&!n.startsWith('/')&&!/^[A-Za-z]:/.test(n)&&!n.split('/').some(p=>p==='..'||p==='.')&&!n.includes('\0');}
// Info-ZIP Unicode Path extra field (0x7075) supports legacy Big5 ZIP names.
function zipName(raw,extra,flags){if(flags&0x800)return dec.decode(raw);const view=new DataView(extra.buffer,extra.byteOffset,extra.byteLength);let pos=0;while(pos+4<=extra.length){const type=view.getUint16(pos,true),len=view.getUint16(pos+2,true);if(pos+4+len>extra.length)break;if(type===0x7075&&len>=5&&extra[pos+4]===1&&view.getUint32(pos+5,true)===crc32(raw))return dec.decode(extra.subarray(pos+9,pos+4+len));pos+=4+len;}if(raw.some(b=>b>=128))return new TextDecoder('big5').decode(raw);return dec.decode(raw);}
async function zipOpen(blob){if(blob.size>MAX)throw Error('ZIP 過大');const b=new Uint8Array(await blob.arrayBuffer()),d=new DataView(b.buffer);let end=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(d.getUint32(i,true)===0x06054b50){end=i;break;}if(end<0)throw Error('無效 ZIP');const count=d.getUint16(end+10,true);let p=d.getUint32(end+16,true),total=0;const entries=new Map();for(let i=0;i<count;i++){if(p+46>b.length||d.getUint32(p,true)!==0x02014b50)throw Error('ZIP 索引損壞');const flags=d.getUint16(p+8,true),method=d.getUint16(p+10,true),crc=d.getUint32(p+16,true),size=d.getUint32(p+20,true),raw=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),off=d.getUint32(p+42,true);if(p+46+nl+xl+cl>b.length)throw Error('ZIP 中央目錄截斷');const name=zipName(b.subarray(p+46,p+46+nl),b.subarray(p+46+nl,p+46+nl+xl),flags);if(!safePath(name)||entries.has(name)||flags&1||![0,8].includes(method))throw Error('ZIP 路徑或格式不安全：'+name);total+=raw;if(total>MAX||raw>128*1024*1024)throw Error('ZIP 解壓縮上限');if(off+30>b.length||d.getUint32(off,true)!==0x04034b50)throw Error('ZIP local header 損壞');const start=off+30+d.getUint16(off+26,true)+d.getUint16(off+28,true);if(start+size>b.length)throw Error('ZIP 內容截斷');entries.set(name,{method,crc,raw,start,size});p+=46+nl+xl+cl;}
 return {names:[...entries.keys()],async read(name){const e=entries.get(name);if(!e)throw Error('找不到 '+name);let a=b.slice(e.start,e.start+e.size);if(e.method===8){const reader=new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let chunks=[],len=0;while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>e.raw){await reader.cancel();throw Error('ZIP 解壓超限');}chunks.push(value);}a=new Uint8Array(await new Blob(chunks).arrayBuffer());}if(a.length!==e.raw||crc32(a)!==e.crc)throw Error('ZIP CRC 驗證失敗 '+name);return new Blob([a]);}};}
async function zipCreate(files){let parts=[],central=[],offset=0,cs=0;const seen=new Set();for(const [name,blob] of files){if(!safePath(name)||seen.has(name))throw Error('不安全或重複檔名 '+name);seen.add(name);const n=enc.encode(name),a=new Uint8Array(await blob.arrayBuffer()),crc=crc32(a);if(offset+a.length>MAX)throw Error('ZIP 超過容量上限');const l=new Uint8Array(30+n.length),d=new DataView(l.buffer);d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x800,true);d.setUint32(14,crc,true);d.setUint32(18,a.length,true);d.setUint32(22,a.length,true);d.setUint16(26,n.length,true);l.set(n,30);parts.push(l,a);const c=new Uint8Array(46+n.length),v=new DataView(c.buffer);v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,a.length,true);v.setUint32(24,a.length,true);v.setUint16(28,n.length,true);v.setUint32(42,offset,true);c.set(n,46);central.push(c);cs+=c.length;offset+=l.length+a.length;}const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,cs,true);v.setUint32(16,offset,true);return new Blob([...parts,...central,end],{type:'application/zip'});}
function xml(s){const d=new DOMParser().parseFromString(s,'application/xml');if(d.querySelector('parsererror'))throw Error('XML 無效');return d;}
const tags=(d,t)=>[...d.getElementsByTagNameNS('*',t)];
// Reads every worksheet's cells; which sheets are work orders is decided by core.scanSheets.
async function readWorkbookSheets(blob){const z=await zipOpen(blob),read=async p=>xml(await (await z.read(p)).text());const book=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels'),mapping=Object.fromEntries(tags(rels,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));let ss=[];if(z.names.includes('xl/sharedStrings.xml'))ss=tags(await read('xl/sharedStrings.xml'),'si').map(s=>tags(s,'t').map(t=>t.textContent).join(''));const sheets={};for(const s of tags(book,'sheet')){const name=s.getAttribute('name');const target=mapping[s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')];if(!target)throw Error('工作表路徑缺失');const path=target.startsWith('/')?target.slice(1):'xl/'+target;if(!/worksheets\//.test(path)||!z.names.includes(path))continue;const d=await read(path),cells={};for(const c of tags(d,'c')){const v=tags(c,'v')[0]?.textContent??'',t=c.getAttribute('t');cells[c.getAttribute('r')]=t==='s'?ss[Number(v)]??'':t==='inlineStr'?tags(c,'t').map(t=>t.textContent).join(''):v;}sheets[name]=cells;}return sheets;}
async function readWorkbook(blob,mapping){return parseSheets(await readWorkbookSheets(blob),mapping);}
async function openDB(){try{return await new Promise((res,rej)=>{if(!globalThis.indexedDB)return rej(Error('IndexedDB 不可用'));const r=indexedDB.open('PMAX-3',1);r.onupgradeneeded=()=>{r.result.createObjectStore('projects');r.result.createObjectStore('blobs');};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('本機資料庫被其他視窗鎖定'));});}catch(e){console.warn('暫存模式：',e);return {volatile:true,projects:new Map(),blobs:new Map()};}}
async function dbGet(db,store,key){if(db.volatile)return structuredClone(db[store].get(key));return new Promise((res,rej)=>{const r=db.transaction(store).objectStore(store).get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
async function dbPut(db,store,key,val){if(db.volatile){db[store].set(key,structuredClone(val));return;}return new Promise((res,rej)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(val,key);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error??Error('儲存中止'));});}
async function commitProject(db,state,expected,history){if(db.volatile){const existing=db.projects.get(state.projectId);if(existing&&existing.revision!==expected)throw Error('專案版本衝突，請重新載入');const copy=structuredClone(state),h=structuredClone(history);db.projects.set(state.projectId,copy);if(h)db.projects.set('history:'+state.projectId,h);db.projects.set('active',state.projectId);return;}return new Promise((res,rej)=>{const tx=db.transaction('projects','readwrite'),s=tx.objectStore('projects'),r=s.get(state.projectId);let error; r.onsuccess=()=>{if(r.result&&r.result.revision!==expected){error=Error('專案版本衝突，請重新載入');tx.abort();return;}s.put(state,state.projectId);if(history)s.put(history,'history:'+state.projectId);s.put(state.projectId,'active');};tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(error??tx.error??Error('儲存失敗'));});}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}

async function dbProjects(db){if(db.volatile)return [...db.projects.values()].filter(x=>x&&x.schema===1&&typeof x.projectId==='string'&&Array.isArray(x.creatives)).map(x=>structuredClone(x));return new Promise((resolve,reject)=>{const r=db.transaction('projects').objectStore('projects').getAll();r.onsuccess=()=>resolve(r.result.filter(x=>x&&x.schema===1&&typeof x.projectId==='string'&&Array.isArray(x.creatives)));r.onerror=()=>reject(r.error);});}

return Object.freeze({sha,crc32,safePath,zipOpen,zipCreate,readWorkbookSheets,readWorkbook,openDB,dbGet,dbPut,commitProject,download,dbProjects});
})();
const COL=(()=>{
// One shared typography policy; the 600×400 fill is derived from immutable KV backgrounds.
const PRODUCT_SIZES=['1200x1200','1200x628','960x1200'];
const HEX=/^#[0-9a-f]{6}$/i;
function textColors(category,state,templates){
 const palette=state.palettes[category],square=templates['1200x1200'],main=palette?.main??square.layers['主標']?.color??'#516379';
 // date falls back to the main colour (the rule before a separate date colour existed); bg is null when it should be sampled
 const sub=palette?.sub??square.layers['副標']?.color??'#366093';
 // small = colour of the 600×400 copy: the category's main or subtitle colour, whichever reads better on its flat background
 return {confirmed:!!palette&&HEX.test(palette.main)&&HEX.test(palette.sub),main,sub,date:HEX.test(palette?.date??'')?palette.date:main,bg:HEX.test(palette?.bg??'')?palette.bg.toLowerCase():null,small:palette?.text600==='sub'?sub:main};
}
function cornerMode(rgba){
 const counts=new Map();for(let i=0;i<rgba.length;i+=4){if(rgba[i+3]!==255)continue;const hex='#'+[rgba[i],rgba[i+1],rgba[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');counts.set(hex,(counts.get(hex)||0)+1);}
 if(!counts.size)throw Error('背景左上角沒有不透明像素');
 return [...counts.entries()].sort((a,b)=>b[1]-a[1])[0][0];
}
function chooseCorner(samples){
 if(samples.length!==3||samples.some(s=>!/^#[0-9a-f]{6}$/i.test(s)))throw Error('需要三尺寸有效背景樣本');
 const colors=samples.map(s=>s.toLowerCase());const majority=colors.find(s=>colors.filter(v=>v===s).length>=2);
 return {color:majority??colors[0],samples:Object.fromEntries(PRODUCT_SIZES.map((s,i)=>[s,colors[i]])),policy:majority?(colors.every(v=>v===majority)?'一致':'多數決'):'三者不同，採方形'};
}
const cache=new WeakMap();
async function backgroundColor(category,repo){
 const assets=PRODUCT_SIZES.map(s=>repo.catalog.find(a=>a.path===`assets/${category}/PMAX_${s}/KV_BG.png`));
 if(assets.some(a=>!a))throw Error('缺少對應三尺寸 KV_BG');
 let entries=cache.get(repo);if(!entries){entries=new Map();cache.set(repo,entries);}const key=assets.map(a=>a.hash).join('|');
 if(!entries.has(key)){const promise=(async()=>{
  const colors=[];for(let i=0;i<assets.length;i++){const m=await repo.get(assets[i]);const [w,h]=PRODUCT_SIZES[i].split('x').map(Number);if(m.width!==w||m.height!==h)throw Error('背景尺寸不符 '+PRODUCT_SIZES[i]);const c=document.createElement('canvas');c.width=c.height=12;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(m.bitmap,0,0,12,12,0,0,12,12);colors.push(cornerMode(ctx.getImageData(0,0,12,12).data));}return chooseCorner(colors);
 })();entries.set(key,promise);promise.catch(()=>entries.delete(key));}return entries.get(key);
}

return Object.freeze({textColors,cornerMode,chooseCorner,backgroundColor});
})();
const F=(()=>{
const {sha,dbGet,dbPut}=I;
// Config matches 18/25 tools. No font binaries are distributed in the application ZIP.
const FONT_BASE='https://raw.githubusercontent.com/jimmywu-commits/shopee/main/fonts/';
const FONT_FACES=[{weight:'400',name:'Regular'},{weight:'500',name:'Medium'},{weight:'700',name:'Bold'}].map(f=>({...f,local:`ShopeeNotoSans(content)-${f.name}.ttf`,remote:`ShopeeNotoSans(content)-${f.name}.woff2`}));
const fontURL=f=>FONT_BASE+encodeURIComponent(f.remote);
async function validRemote(blob){if(blob.size<48||blob.size>40*1024*1024)return false;const bytes=new Uint8Array(await blob.slice(0,4).arrayBuffer());return String.fromCharCode(...bytes)==='wOF2';}
async function verifyFontRecord(f,blob,hashes){const spec=FONT_FACES.find(x=>x.weight===String(f.weight));if(!spec||!blob||await sha(blob)!==f.hash)return false;if(f.source==='remote')return f.url===fontURL(spec)&&f.name===spec.remote&&await validRemote(blob);return f.hash===hashes[spec.local];}
async function prepareFontSet(records,db,hashes){
 if(records?.length!==3||new Set(records.map(f=>String(f.weight))).size!==3)throw Error('字型需要完整三種字重');
 const faces=[];for(const f of records){const b=await dbGet(db,'blobs',f.hash);if(!await verifyFontRecord(f,b,hashes))throw Error('字型快取缺失或驗證失敗');const face=new FontFace('ShopeeContent',await b.arrayBuffer(),{weight:String(f.weight)});await face.load();faces.push(face);}return faces;
}
async function downloadFontSet(db,{fetcher=globalThis.fetch?.bind(globalThis),timeoutMs=20000}={}){
 if(!fetcher)throw Error('瀏覽器不支援網址字型載入');const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{const entries=await Promise.all(FONT_FACES.map(async spec=>{const url=fontURL(spec);const r=await fetcher(url,{signal:controller.signal,credentials:'omit',redirect:'error',cache:'force-cache'});if(!r.ok)throw Error(`字型網址 HTTP ${r.status}`);const blob=await r.blob();if(!await validRemote(blob))throw Error('網址內容不是有效 WOFF2');const hash=await sha(blob);return {blob,record:{name:spec.remote,weight:spec.weight,hash,source:'remote',url}};}));
  for(const {blob,record} of entries)await dbPut(db,'blobs',record.hash,blob);return entries.map(x=>x.record);
 }catch(e){controller.abort();throw e;}finally{clearTimeout(timer);}
}

return Object.freeze({FONT_BASE,FONT_FACES,fontURL,validRemote,verifyFontRecord,prepareFontSet,downloadFontSet});
})();
const IM=(()=>{
// Preserve folder paths and fully enumerate nested directories; do not match by ordering.
const isImageFile=f=>/\.(png|jpe?g|webp|avif|gif)$/i.test(f.name);
const isWorkbookFile=f=>/\.xlsx$/i.test(f.name);
const entryFile=e=>new Promise((res,rej)=>e.file(res,rej));
const readBatch=r=>new Promise((res,rej)=>r.readEntries(res,rej));
function setPath(file,path){Object.defineProperty(file,'webkitRelativePath',{value:path.replace(/^\/+/,''),configurable:true});return file;}
async function walkEntry(e,out){if(e.isFile){out.push(setPath(await entryFile(e),e.fullPath||e.name));return;}if(e.isDirectory){const reader=e.createReader();while(true){const batch=await readBatch(reader);if(!batch.length)break;for(const child of batch)await walkEntry(child,out);}}}
async function walkHandle(h,out,prefix=''){if(h.kind==='file'){out.push(setPath(await h.getFile(),prefix+h.name));}else if(h.kind==='directory'){for await(const child of h.values())await walkHandle(child,out,prefix+h.name+'/');}}
async function readDroppedFiles(dt){
 const plain=[...dt.files],items=[...dt.items].filter(i=>i.kind==='file');
 // Capture the drag store before first await (browser clears it after event).
 const captures=items.map(i=>({entry:i.webkitGetAsEntry?.(),handle:i.getAsFileSystemHandle?.().catch(()=>null),file:i.getAsFile?.()}));
 const out=[];for(const c of captures){if(c.entry){try{const batch=[];await walkEntry(c.entry,batch);out.push(...batch);continue;}catch(e){const h=await c.handle;if(!h)throw e;const batch=[];await walkHandle(h,batch);out.push(...batch);continue;}}const h=await c.handle;if(h){await walkHandle(h,out);continue;}if(c.file&&(c.file.size||c.file.type||isWorkbookFile(c.file)||isImageFile(c.file)))out.push(c.file);else if(c.file)throw Error('資料夾無法讀取，請點選資料夾匯入');}
 return captures.length?out:plain;
}

return Object.freeze({isImageFile,isWorkbookFile,readDroppedFiles});
})();
const R=(()=>{
const {textColors,backgroundColor}=COL;
const {engineFor,paintSmart,protectionConfig}=SH;
const {loadPack,mimeFor}=O;
const {sha,dbGet,dbPut}=I;
const {classify,solve,within,datePolicy,SIZES,folderCandidates,copyWarnings,detectWhiteBackground,imageHash,depthOrder,isFramed,FRAME,keepOut,zoneHit}=C;
const assetURL=p=>p.split('/').map(encodeURIComponent).join('/');
const isProduct=a=>/\.(png|jpe?g|webp|avif|gif)$/i.test(a.name)&&a.name!=='KV_BG.png';
// While dragging, contour-based (smart/ground) shadows are skipped; the committed render and JPG always draw them.
const ROTATE_STEM=30;
const cardLike=s=>!!s&&(!s.mode||s.mode==='card');
const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
class AssetRepository{
 constructor(catalog,db){this.catalog=catalog;this.db=db;this.cache=new Map();}
 list(state){return [...this.catalog,...state.extraAssets];}
 async blob(a){const stored=await dbGet(this.db,'blobs',a.hash);if(stored){if(await sha(stored)!==a.hash)throw Error('已儲存素材 Hash 不符 '+a.name);return stored.type===mimeFor(a.name)?stored:new Blob([stored],{type:mimeFor(a.name)});}if(a.custom)throw Error('缺少原始圖片 '+a.name);const b=await loadPack(a);if(await sha(b)!==a.hash)throw Error('素材 Hash 不符 '+a.name);return b;}
 // The image that is drawn: the stored cut-out when the asset has one, else the original bytes.
 async imageBlob(a){if(!a?.cutout)return this.blob(a);const b=await dbGet(this.db,'blobs',a.cutout.hash);if(!b||await sha(b)!==a.cutout.hash)throw Error('去背圖遺失或損壞 '+a.name);return b.type==='image/png'?b:new Blob([b],{type:'image/png'});}
 async get(a){if(!a)throw Error('素材不存在');const key=imageHash(a);if(!this.cache.has(key)){const promise=(async()=>{const blob=await this.imageBlob(a);let bitmap;try{bitmap=await createImageBitmap(blob);}catch{throw Error('圖片無法解碼 '+a.name);}if(bitmap.width*bitmap.height>50e6){bitmap.close();throw Error('圖片像素過大');}const canvas=makeCanvas(Math.min(bitmap.width,256),Math.min(bitmap.height,256));const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const d=ctx.getImageData(0,0,canvas.width,canvas.height).data;let transparent=0,opaque=0;for(let i=3;i<d.length;i+=4){if(d[i]<250)transparent++;if(d[i]>240)opaque++;}const n=d.length/4,G=32,mask=new Uint8Array(G*G);for(let gy=0;gy<G;gy++)for(let gx=0;gx<G;gx++){const px=Math.min(canvas.width-1,Math.floor((gx+.5)*canvas.width/G)),py=Math.min(canvas.height-1,Math.floor((gy+.5)*canvas.height/G));mask[gy*G+gx]=d[(py*canvas.width+px)*4+3]>128?1:0;}return {bitmap,mask,width:bitmap.width,height:bitmap.height,hasAlpha:transparent>0,silhouette:transparent/n>.04&&opaque/n>.05,whiteBg:detectWhiteBackground(d,canvas.width,canvas.height)};})();this.cache.set(key,promise);promise.catch(()=>this.cache.delete(key));if(this.cache.size>42){const first=this.cache.keys().next().value;const old=this.cache.get(first);this.cache.delete(first);/* do not close while an active render may hold it */}}return this.cache.get(key);}
 async importFile(f){if(!/\.(png|jpe?g|webp|avif|gif)$/i.test(f.name)||f.size>64*1024*1024)throw Error('不支援素材或檔案過大 '+f.name);const hash=await sha(f),a={hash,path:'uploads/'+(f.webkitRelativePath||f.name),name:f.name,custom:true,bytes:f.size};await dbPut(this.db,'blobs',hash,f);await this.get(a);return a;}
 findBinding(p,state){return this.list(state).find(a=>a.hash===p.binding?.hash&&a.path===p.binding?.path);}
 async product(p,state){const a=this.findBinding(p,state);if(!a)throw Error('缺少已確認圖片 '+p.cell);const meta=await this.get(a);return {...p,asset:a,meta,grade:classify(a.name,state.rules,p.manualGrade).effective};}
 candidates(c,state){return folderCandidates(c.hint,this.list(state).filter(isProduct));}
}
async function propose(c,size,state,templates,repo,profile=state.profiles[size]){if(size==='600x400')return {ok:true,transforms:{},warnings:[]};try{const products=await Promise.all(c.products.map(p=>repo.product(p,state)));return solve(templates[size],products,profile,c.variants[size].transforms,c.category);}catch(e){return {ok:false,reason:e.message};}}
const luminance=(r,g,b)=>[r,g,b].map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
function contrast(a,b){return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);}
// framed = 相片框: the transform is the white card; the photo sits inside with a border proportional to each side, so its aspect is unchanged.
function drawProduct(ctx,t,bitmap,framed=false){ctx.save();ctx.translate(t.x,t.y);ctx.rotate(t.rotation*Math.PI/180);if(framed){const b=FRAME.border,m=Math.min(t.w,t.h);ctx.save();ctx.shadowColor='rgba(40,30,20,.30)';ctx.shadowBlur=m*.07;ctx.shadowOffsetY=m*.025;ctx.shadowOffsetX=m*.008;ctx.fillStyle='#fff';ctx.fillRect(-t.w/2,-t.h/2,t.w,t.h);ctx.restore();ctx.drawImage(bitmap,-t.w/2+t.w*b,-t.h/2+t.h*b,t.w*(1-2*b),t.h*(1-2*b));}else ctx.drawImage(bitmap,-t.w/2,-t.h/2,t.w,t.h);ctx.restore();}
function occlusion(layers,w,h){const ratio=Math.min(1,360/Math.max(w,h)),cw=Math.ceil(w*ratio),ch=Math.ceil(h*ratio),canvas=makeCanvas(cw,ch),ctx=canvas.getContext('2d',{willReadFrequently:true});let cover=new Float32Array(cw*ch),results=[];for(const item of [...layers].reverse()){ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cw,ch);ctx.scale(ratio,ratio);drawProduct(ctx,item.t,item.meta.bitmap,item.framed);const d=ctx.getImageData(0,0,cw,ch).data;let area=0,hidden=0;for(let i=0;i<cover.length;i++){const a=d[i*4+3]/255;area+=a;hidden+=a*cover[i];cover[i]=a+(1-a)*cover[i];}results.push({id:item.p.id,ratio:area?hidden/area:1});}return results;}
function textLines(ctx,text,width){const lines=[];for(const part of text.split(/\r?\n|\r/)){let s='';for(const c of part){if(s&&ctx.measureText(s+c).width>width){lines.push(s);s=c;}else s+=c;}lines.push(s);}return lines;}
function drawText(ctx,l,text,color,override={},isText=false){if(!text)return;const x=override.x??l.centerX,y=override.y??l.centerY,w=override.w??l.width,h=override.h??l.height;let f=override.font??l.fontSizePx;const weight=l.fontWeight||'500';let lines;const setFont=()=>ctx.font=`${weight} ${f}px "ShopeeContent", "Noto Sans CJK TC", sans-serif`;setFont();if(isText||text.includes('\n')){lines=textLines(ctx,text,w);while(lines.length*f*1.08>h*1.12&&f>12){f--;setFont();lines=textLines(ctx,text,w);}}else{lines=[text];while(ctx.measureText(text).width>w&&f>12){f--;setFont();}}ctx.save();ctx.fillStyle=color;ctx.textAlign=l.align==='left'?'left':'center';ctx.textBaseline='middle';const yy=y-(lines.length-1)*f*1.08/2;lines.forEach((line,i)=>ctx.fillText(line,l.align==='left'?x-w/2:x,yy+i*f*1.08));ctx.restore();}
async function logo(ctx,template,c,v,state,repo,issues){const keys=Object.keys(template.layers).filter(k=>k.includes('_LOGO_'));const l=template.layers[keys[0]],orient=template.canvas.width===600?'橫式':'直式';const found={};for(const type of ['橘','白']){const a=repo.catalog.find(a=>a.name===`蝦皮購物_LOGO_${orient}_${type}.svg`);try{const b=await repo.blob(a);const url=URL.createObjectURL(new Blob([b],{type:'image/svg+xml'}));const img=new Image();img.src=url;await img.decode();URL.revokeObjectURL(url);found[type]=img;}catch{issues.push({hard:true,text:'LOGO 無法載入 '+type});}}if(!found['橘']||!found['白'])return;const bx=Math.max(0,Math.floor(l.x)),by=Math.max(0,Math.floor(l.y)),bw=Math.min(ctx.canvas.width-bx,Math.ceil(l.width)),bh=Math.min(ctx.canvas.height-by,Math.ceil(l.height));let selected=v.logo;const bg=ctx.getImageData(bx,by,bw,bh).data,scores={};for(const [name,img] of Object.entries(found)){const can=makeCanvas(bw,bh),g=can.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,bw,bh);const d=g.getImageData(0,0,bw,bh).data;let sum=0,n=0;for(let i=0;i<d.length;i+=4){if(d[i+3]>200){sum+=contrast(luminance(d[i],d[i+1],d[i+2]),luminance(bg[i],bg[i+1],bg[i+2]));n++;}}scores[name]=n?sum/n:0;}if(selected==='auto')selected=scores['橘']>=scores['白']?'橘':'白';if(!found[selected])selected='橘';if(scores[selected]<2.5)issues.push({hard:false,text:'LOGO 局部背景對比偏低'});ctx.drawImage(found[selected],l.x,l.y,l.width,l.height);}
async function render(c,size,state,templates,repo,{guide=false,selected=null,fontsReady=false,draft=false,handle=1,badges=null,scene=null}={}){const t=templates[size],v=c.variants[size],canvas=makeCanvas(t.canvas.width,t.canvas.height),ctx=canvas.getContext('2d',{willReadFrequently:true}),issues=[];const colors=textColors(c.category,state,templates);if(!colors.confirmed)issues.push({hard:true,text:'分類文字色票未確認（目前僅草稿預覽）'});if(!fontsReady)issues.push({hard:true,text:'正式 Shopee 字型未載入'});for(const p of c.products)if(p.needsReview)issues.push({hard:true,text:`${p.cell} 工單商品已變更，請到素材核對確認圖片`});const {main,sub}=colors;let fill=t.layers.BG_COLOR?.fill??'#eee',sample=null;if(size==='600x400'&&colors.bg)fill=colors.bg;else if(size==='600x400'){try{sample=await backgroundColor(c.category,repo);fill=sample.color;if(sample.policy!=='一致')issues.push({hard:false,text:`600×400 底色 ${sample.color}（${sample.policy}；三尺寸：${Object.values(sample.samples).join(' / ')}）`});}catch(e){issues.push({hard:true,text:'600×400 背景取色失敗：'+e.message});}}ctx.fillStyle=fill;ctx.fillRect(0,0,canvas.width,canvas.height);const layers=[];let backgroundMeta=null,backgroundHash=null;if(size!=='600x400'){const bg=repo.catalog.find(a=>a.path===`assets/${c.category}/PMAX_${size}/KV_BG.png`);try{const m=await repo.get(bg);if(m.width!==canvas.width||m.height!==canvas.height)throw Error('背景尺寸不符');ctx.drawImage(m.bitmap,0,0);backgroundMeta=m; backgroundHash=bg.hash;}catch(e){issues.push({hard:true,text:'背景：'+e.message});}for(const p of c.products){try{const product=await repo.product(p,state),tr=v.transforms[p.id];if(!tr)throw Error('尚未完成構圖 '+p.cell);if(!within(tr,t.layers['P_範圍']))issues.push({hard:true,text:p.cell+' 超出 P_範圍'});if(Math.abs(tr.h/tr.w-product.meta.height/product.meta.width)>1e-5)issues.push({hard:true,text:p.cell+' 圖片比例錯誤'});layers.push({p,t:tr,meta:product.meta,assetHash:imageHash(product.asset),framed:isFramed(p,c.category,product.meta)});}catch(e){issues.push({hard:true,text:e.message});}}{const order=depthOrder(Object.fromEntries(layers.map(l=>[l.p.id,l.t])));layers.sort((a,b)=>order.indexOf(a.p.id)-order.indexOf(b.p.id));}{const zones=keepOut(t,v.text,datePolicy(v).visible);for(const l of layers){const hit=zoneHit(l.t,zones);if(hit)issues.push({hard:true,text:`${l.p.cell} 壓到${hit}（需保留 10px），請移開或重新自動排版`});}}// Shadow-only passes precede all product pixels, so foreground products are never darkened by a later shadow.
const engine=engineFor(canvas.width,canvas.height),config=protectionConfig(t,v,datePolicy(v).visible);
if(backgroundMeta){engine.setBackground(backgroundMeta.bitmap,backgroundHash);for(const l of layers){if(l.framed)continue;if(draft&&!cardLike(l.t.shadow))continue;try{const diagnostic=paintSmart(ctx,engine,l,config,t.layers['P_範圍']);if(diagnostic)issues.push({hard:false,text:l.p.cell+' '+diagnostic.warning});}catch(e){issues.push({hard:true,text:l.p.cell+' 智慧陰影失敗：'+e.message});}}}
for(const l of layers)drawProduct(ctx,l.t,l.meta.bitmap,l.framed);for(const o of occlusion(layers,canvas.width,canvas.height)){if(o.ratio>=.999)issues.push({hard:true,text:'商品完全不可見 '+o.id.split('/').pop()});else if(o.ratio>.1)issues.push({hard:false,text:`${o.id.split('/').pop()} 遮擋 ${Math.round(o.ratio*100)}%`});}const d=datePolicy(v);if(!d.ok)issues.push({hard:true,text:'版位要求日期但內容不足'});if(d.visible)drawText(ctx,t.layers['日期'],d.text,colors.date,v.text['日期']);drawText(ctx,t.layers['副標'],c.copy.sub,sub,v.text['副標']);drawText(ctx,t.layers['主標'],c.copy.main,main,v.text['主標']);if(!c.copy.sub)issues.push({hard:true,text:'缺少副標'});}else drawText(ctx,t.layers['文案'],c.copy.main,colors.small,v.text['文案'],true);if(!c.copy.main)issues.push({hard:true,text:'缺少主標'});for(const text of copyWarnings(size==='600x400'?{main:c.copy.main}:c.copy))issues.push({hard:false,text});await logo(ctx,t,c,v,state,repo,issues);if(v.calibrationStatus==='conflict')issues.push({hard:false,text:'保留舊校準版本，待重新校準'});if(guide&&t.layers['P_範圍']){const p=t.layers['P_範圍'];ctx.save();ctx.strokeStyle='#00a6a0';ctx.lineWidth=2;ctx.setLineDash([9,5]);ctx.strokeRect(p.x,p.y,p.width,p.height);ctx.restore();if(scene)for(const [y,label,color] of [[scene.horizon,`地平線 · ${Math.round(scene.horizonPct*100)}%`,'#7fd4ff'],[scene.front,`前緣 · ${Math.round(scene.frontPct*100)}%`,'#ffd27f']]){ctx.save();ctx.strokeStyle=color;ctx.lineWidth=2*handle;ctx.setLineDash([10*handle,6*handle]);ctx.beginPath();ctx.moveTo(p.x,y);ctx.lineTo(p.x+p.width,y);ctx.stroke();ctx.setLineDash([]);ctx.font=`600 ${12*handle}px "Noto Sans TC","Microsoft JhengHei",sans-serif`;const w=ctx.measureText(label).width+14*handle,h=20*handle;ctx.fillStyle='#16202bdd';ctx.beginPath();ctx.roundRect(p.x+6*handle,y-h/2,w,h,5*handle);ctx.fill();ctx.fillStyle=color;ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillText(label,p.x+13*handle,y+handle);ctx.restore();}}if(badges)for(const l of layers){const label=badges[l.p.id];if(!label)continue;const gx=l.t.x,gy=l.t.y+l.t.h/2,r=13*handle;ctx.save();ctx.beginPath();ctx.arc(gx,gy,r,0,Math.PI*2);ctx.fillStyle=l.p.id===selected?'#ee4d2d':'#1f8f6f';ctx.fill();ctx.lineWidth=2*handle;ctx.strokeStyle='#fff';ctx.stroke();ctx.fillStyle='#fff';ctx.font=`700 ${15*handle}px "Noto Sans TC","Microsoft JhengHei",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,gx,gy+handle);ctx.restore();}
if(selected&&v.transforms[selected]){const a=v.transforms[selected],k=handle,top=-a.h/2;ctx.save();ctx.translate(a.x,a.y);ctx.rotate(a.rotation*Math.PI/180);ctx.strokeStyle='#ffb020';ctx.lineWidth=2*k;ctx.strokeRect(-a.w/2,-a.h/2,a.w,a.h);ctx.beginPath();ctx.moveTo(0,top);ctx.lineTo(0,top-ROTATE_STEM*k);ctx.stroke();ctx.fillStyle='#ffb020';for(const x of [-a.w/2,a.w/2])for(const y of [-a.h/2,a.h/2]){ctx.beginPath();ctx.roundRect(x-6*k,y-6*k,12*k,12*k,3*k);ctx.fill();ctx.lineWidth=1.5*k;ctx.strokeStyle='#fff';ctx.stroke();}ctx.beginPath();ctx.arc(0,top-ROTATE_STEM*k,8*k,0,Math.PI*2);ctx.fillStyle='#1c2430';ctx.fill();ctx.lineWidth=2*k;ctx.strokeStyle='#ffb020';ctx.stroke();ctx.restore();}return {canvas,issues,backgroundSample:sample};}
async function jpeg(canvas,max=200000){for(let q=.95;q>=.35-1e-6;q-=.05){const b=await new Promise((res,rej)=>canvas.toBlob(x=>x?res(x):rej(Error('JPG 編碼失敗')),'image/jpeg',q));if(b.size<max)return {blob:b,quality:q};}throw Error('JPG 無法在品質下限內小於 200,000 bytes');}

return Object.freeze({assetURL,isProduct,ROTATE_STEM,AssetRepository,propose,occlusion,render,jpeg});
})();
const APP=(()=>{


const {backgroundColor}=COL;
const {shadowSettings,defaultShadow,effectiveShadow}=SH;
const {shadowPanel,readShadowInput}=SU;




const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), html=(id,s)=>$(id).innerHTML=s, on=(id,ev,fn)=>$(id).addEventListener(ev,fn), sizes=C.SIZES;
const jsonBlob=x=>new Blob([JSON.stringify(x,null,2)],{type:'application/json'});
let panMode=false,panStart=null,libraryRedraw=null;
// Yield to the browser between heavy steps. requestAnimationFrame never fires in a hidden tab, so a timer backs it up.
const nextFrame=()=>new Promise(resolve=>{const timer=setTimeout(resolve,80);requestAnimationFrame(()=>{clearTimeout(timer);resolve();});});
let state,db,repo,templates,catalog,workbook,active,variant='1200x1200',mode='review',selected=null,reviewSelected=null,draftBindings={},allCandidates=false,fontsReady=false,seq=0,zoom=null,compare=false,busy=false,undo=[],redo=[],previewCanvas=null,rendering=false,drag=null,assetObjectURLs=new Map(),fontBlobs=[],fontHashes={},fontFaces=[],fontEpoch=0,fontMessage="尚未載入",categories=[],savedProject=null,savedRevision=null,advanced=false,modalReopen=null,linked=true;try{advanced=localStorage.getItem('pmax-advanced')==='1';linked=localStorage.getItem('pmax-linked')!=='0';}catch{}
const current=()=>state.creatives.find(c=>c.id===active), cv=()=>current().variants[variant];
const status=(s)=>{$('status').textContent=(db?.volatile?'暫存模式（請先備份） · ':'')+s;};
function toast(s){status(s);const t=document.createElement('div');t.className='toast';t.textContent=s;document.body.append(t);setTimeout(()=>t.remove(),4000);}
async function run(fn){if(busy)return;busy=true;document.body.classList.add('busy');try{await fn();}catch(e){console.error(e);toast(e.message||String(e));}finally{busy=false;document.body.classList.remove('busy');refreshHistory();}}
const isDirty=()=>!!state&&!tutorial&&savedRevision!==state.revision;
async function markSaved(){if(tutorial)return;savedRevision=state.revision;await I.dbPut(db,'projects','saved:'+state.projectId,state.revision);refresh();}
async function loadSavedMark(){savedRevision=(await I.dbGet(db,'projects','saved:'+state.projectId))??null;}
const okToLeave=()=>!isDirty()||confirm('目前專案有尚未存檔的變更。\n瀏覽器內仍會保留，但換電腦或清除瀏覽資料後就不存在。\n要不存檔直接繼續嗎？');
function refreshHistory(){const b=$('archive');if(b){b.textContent=isDirty()?'儲存存檔 ●':'儲存存檔';b.title=isDirty()?'有尚未存檔的變更':'';b.classList.toggle('attention',isDirty());}$('undo').disabled=busy||!undo.length;$('redo').disabled=busy||!redo.length;}
async function commit(next,label,{history=true,historyOverride=null}={}){const previous=C.clone(state);next.revision=state.revision+1;if(tutorial){undo=history?[...undo,{state:previous,label}].slice(-35):(historyOverride?.undo??undo);redo=history?[]:(historyOverride?.redo??redo);state=next;status('示範專案 · '+label);refreshHistory();return;}const nextUndo=history?[...undo,{state:previous,label}].slice(-35):(historyOverride?.undo??undo),nextRedo=history?[]:(historyOverride?.redo??redo);status('儲存中…');try{await I.commitProject(db,next,state.revision,{undo:nextUndo,redo:nextRedo});}catch(e){status('儲存失敗：'+e.message);throw e;}state=next;undo=nextUndo;redo=nextRedo;if(state.workbookHash)workbook=await I.dbGet(db,'blobs',state.workbookHash)??workbook;status(`${db.volatile?'本次工作階段已更新':'已儲存'} · ${label} · Rev ${state.revision}`);refreshHistory();}
async function historyMove(from,to){if(!from.length)return;const isUndo=from===undo,entry=from.at(-1),prev=C.clone(state),next=C.clone(entry.state);const h=isUndo?{undo:undo.slice(0,-1),redo:[...redo,{state:prev,label:entry.label}]}:{undo:[...undo,{state:prev,label:entry.label}],redo:redo.slice(0,-1)};await commit(next,entry.label,{history:false,historyOverride:h});draftBindings={};if(!state.creatives.some(c=>c.id===active))active=state.creatives[0].id;selected=null;refresh();}
function showModal(title,body,actions=''){libraryRedraw=null;modalReopen=null;$('dialog').classList.remove('wide');html('dialogContent',`<div class="modal-head"><h2>${esc(title)}</h2><button id="closeModal">關閉</button></div><div class="modal-body">${body}</div>${actions?`<div class="modal-actions">${actions}</div>`:''}`);if(!$('dialog').open){if(tutorial)$('dialog').show();else $('dialog').showModal();}$('closeModal').onclick=()=> $('dialog').close();}
function closeModal(){$('dialog').close();}
function refresh(){if(!state){$('projectName').textContent='尚未匯入工單';refreshHistory();return;}const c=current();$('projectName').textContent=state.name;$('projectCount').textContent=`${state.creatives.length} 組`;$('crumb').textContent=c.category;$('creativeTitle').textContent=`PMAX_${c.index}${c.manual?'（手動）':''}${c.orphan?'（工單已無此組）':''} · ${c.copy.main||'未填主標'}`;document.body.classList.toggle('advanced',advanced);$('advToggle').setAttribute('aria-pressed',String(advanced));$('advToggle').classList.toggle('active',advanced);if(!advanced){mode='editor';if(variant!=='600x400'&&!c.products.some(p=>p.id===selected))selected=c.products[0]?.id??null;}$('review').hidden=mode!=='review';$('editor').hidden=mode!=='editor';$('reviewMode').classList.toggle('active',mode==='review');$('editMode').classList.toggle('active',mode==='editor');$('fontStatus').textContent=fontMessage;$('progress').textContent=`商品 ${state.creatives.reduce((n,c)=>n+c.products.filter(p=>p.binding).length,0)} / ${state.creatives.reduce((n,c)=>n+c.products.length,0)} 已確認`;renderNav();renderCards();renderInspector();if(mode==='review')renderReview();else renderPreviews();refreshHistory();showReviewBar();}
function renderNav(){if(!state)return;const open=new Set([...$('navList').querySelectorAll('details[open]')].map(d=>d.dataset.cat));const query=C.normalize($('navSearch')?.value);const groups=state.creatives.filter(c=>!query||C.normalize([c.category,`PMAX_${c.index}`,c.copy.main,c.copy.sub,...c.products.map(p=>p.name)].join(' ')).includes(query)).reduce((m,c)=>{(m[c.category]??=[]).push(c);return m;},{});html('navList',Object.entries(groups).map(([cat,cs])=>`<details data-cat="${esc(cat)}" ${open.has(cat)||current().category===cat?'open':''}><summary>${esc(cat.split('/').pop().replace(/^\d+_/,''))}</summary>${cs.map(c=>`<button class="creative ${c.id===active?'active':''}" data-id="${esc(c.id)}" title="${c.manual?'手動新增的組別':c.orphan?'最新工單已無此組，請確認是否刪除':''}">PMAX_${c.index}<span>${c.orphan?'工單已無 · ':''}${c.products.some(p=>p.needsReview)?'需確認 · ':''}${c.products.filter(p=>p.binding).length}/${c.products.length} 品</span></button>`).join('')}</details>`).join(''));$('navList').querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{if(busy)return;if(Object.keys(draftBindings).length&&!confirm('尚有未確認配對，切換將捨棄這些草稿。'))return;active=b.dataset.id;selected=null;reviewSelected=null;draftBindings={};allCandidates=false;zoom=null;refresh();});}
async function thumbURL(a){const key=C.imageHash(a);if(!assetObjectURLs.has(key)){const task=repo.imageBlob(a).then(b=>URL.createObjectURL(b));assetObjectURLs.set(key,task);task.catch(()=>assetObjectURLs.delete(key));}return assetObjectURLs.get(key);}
function bindingAsset(b){return repo.list(state).find(a=>a.hash===b?.hash&&a.path===b?.path);}
function chooseCandidate(a){const c=current(),p=c.products.find(p=>p.id===reviewSelected)||c.products.find(p=>!draftBindings[p.id]&&!p.binding)||c.products[0];if(!p)return;reviewSelected=p.id;draftBindings[p.id]={path:a.path,hash:a.hash};renderReview();}
async function renderReview(){const c=current(),stamp=++seq;if(!c.products.some(p=>p.id===reviewSelected))reviewSelected=c.products[0]?.id;html('reviewRows',c.products.map((p,i)=>{const draft=Object.hasOwn(draftBindings,p.id),a=bindingAsset(draft?draftBindings[p.id]:p.binding);return `<div class="productrow ${p.id===reviewSelected?'selected':''}" data-p="${esc(p.id)}"><div class="slot">${p.slot}</div><div><div class="name">${esc(p.name)}</div><small>${p.cell} · ${esc(p.hint||'無素材路徑')}</small><br>${p.url&&/^https?:\/\//.test(p.url)?`<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">商品連結</a>`:''}<div class="${a?(draft?'warn':'ok'):'err'}">${a?esc(a.name)+(draft?'（待確認）':'（已確認）'):'待指定素材'}</div>${rowExtra(c,p)}</div><img data-thumb="${i}" alt="素材"><button data-clear="${esc(p.id)}">解除</button></div>`;}).join('')+(c.products.length<3?(c.manual?`<div class="buttonrow">${['A','B','C'].filter(x=>!c.products.some(p=>p.slot===x)).map(x=>`<button data-add-slot="${x}">＋ 商品 ${x}</button>`).join('')}</div>`:'<div class="note">工單原本未提供第三品，不建立假商品。</div>'):''));$('reviewRows').querySelectorAll('[data-p]').forEach(r=>{r.onclick=()=>{reviewSelected=r.dataset.p;renderReview();};r.ondragover=e=>e.preventDefault();r.ondrop=e=>{e.preventDefault();const h=e.dataTransfer.getData('application/x-pmax-asset');const a=repo.list(state).find(a=>a.hash+'|'+a.path===h);if(a){reviewSelected=r.dataset.p;chooseCandidate(a);}};});bindRowExtras(c);$('reviewRows').querySelectorAll('[data-clear]').forEach(b=>b.onclick=e=>{e.stopPropagation();draftBindings[b.dataset.clear]=null;renderReview();});for(let i=0;i<c.products.length;i++){const p=c.products[i],a=bindingAsset(Object.hasOwn(draftBindings,p.id)?draftBindings[p.id]:p.binding);if(a){let u;try{u=await thumbURL(a);}catch(e){if(stamp!==seq)return;const missing=$('reviewRows').querySelector(`[data-thumb="${i}"]`);if(missing){missing.alt='素材無法讀取';missing.title=e.message;}continue;}if(stamp!==seq)return;const img=$('reviewRows').querySelector(`[data-thumb="${i}"]`);if(img)img.src=u;}}
 const term=C.normalize($('candidateSearch').value),list=(allCandidates?repo.list(state).filter(R.isProduct):repo.candidates(c,state)).filter(a=>C.normalize(a.name).includes(term));html('candidates',list.map((a,i)=>`<div class="candidate" data-i="${i}" tabindex="0"><img loading="lazy" alt="${esc(a.name)}"><div>${esc(a.name)}</div><small>${esc(a.path.split('/').slice(-2,-1)[0]||'')}</small><button class="compact" data-preview="${i}">放大</button></div>`).join('')||'<div class="note">素材庫沒有可用的商品圖，請用「＋ 圖片」或「＋ 資料夾」上傳。</div>');$('candidates').querySelectorAll('.candidate').forEach(el=>{const a=list[Number(el.dataset.i)];el.draggable=true;el.ondragstart=e=>e.dataTransfer.setData('application/x-pmax-asset',a.hash+'|'+a.path);el.onclick=()=>chooseCandidate(a);el.onkeydown=e=>{if(e.key==='Enter')chooseCandidate(a);};el.querySelector('button').onclick=async e=>{e.stopPropagation();showModal(a.name,`<img src="${esc(await thumbURL(a))}" alt="原圖"><p>${esc(a.path)}</p><p>SHA-256 ${esc(a.hash)}</p>`,'<button id="chooseZoom" class="primary">指定給選取商品</button>');$('chooseZoom').onclick=()=>{chooseCandidate(a);closeModal();};};thumbURL(a).then(u=>{if(stamp===seq)el.querySelector('img').src=u;}).catch(e=>{if(stamp===seq){el.querySelector('img').alt='素材無法讀取';el.title=e.message;}});});$('confirmBindings').disabled=!Object.keys(draftBindings).length;}
function rowExtra(c,p){return (p.needsReview?`<div class="warn">工單的商品品名或連結已變更，請確認圖片是否仍正確 <button class="compact" data-ack="${esc(p.id)}">確認沿用原圖</button></div>`:'')+(c.manual&&c.products.length>1?`<button class="compact" data-drop-slot="${p.slot}">移除此商品</button>`:'');}
function bindRowExtras(c){const host=$('reviewRows'),wire=(selector,label,make)=>host.querySelectorAll(selector).forEach(b=>b.onclick=e=>{e.stopPropagation();run(async()=>{const next=make(b);await commit(next,label);refresh();});});
 wire('[data-ack]','確認沿用原圖',b=>C.acknowledgeProduct(state,c.id,b.dataset.ack));
 wire('[data-drop-slot]','移除手動商品',b=>{const p=c.products.find(x=>x.slot===b.dataset.dropSlot);if(p)delete draftBindings[p.id];if(selected===p?.id)selected=null;return C.setManualSlot(state,c.id,b.dataset.dropSlot,false);});
 wire('[data-add-slot]','新增手動商品',b=>C.setManualSlot(state,c.id,b.dataset.addSlot,true));}
const leaveDrafts=()=>!Object.keys(draftBindings).length||confirm('尚有未確認的配對草稿，繼續將捨棄這些草稿。');
function openCreative(id){active=id;selected=null;reviewSelected=null;draftBindings={};allCandidates=false;zoom=null;mode='review';refresh();}
function groupAddModal(){if(!leaveDrafts())return;const cat=current().category;showModal('新增一組製作物',`<p class="note">手動新增的組別編號為 PMAX_M1、PMAX_M2…，不會與工單的組別編號衝突；之後重新上傳工單時一律保留。主標與副標請到「Banner 編輯」填寫，商品圖在「素材核對」指定。</p><label class="field">分類（決定使用的背景）<select id="newGroupCat">${categories.map(c=>`<option ${c===cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`,'<button id="newGroupOK" class="primary">新增</button>');$('newGroupOK').onclick=()=>run(async()=>{const {next,id}=C.addCreative(state,$('newGroupCat').value);await commit(next,'新增製作物');closeModal();openCreative(id);});}
function groupCopy(){if(!leaveDrafts())return;run(async()=>{const {next,id}=C.addCreative(state,current().category,active);await commit(next,'複製製作物');openCreative(id);toast('已複製為手動組別 '+id.split('/').pop());});}
function groupDelete(){const c=current();if(state.creatives.length<=1){toast('專案至少需保留一組製作物');return;}if(!confirm(`確定刪除「${c.category} / PMAX_${c.index}」這一組（四個尺寸）？\n可用「復原」救回。${c.manual||c.orphan?'':'\n這一組來自工單，之後重新上傳同一份工單時會再次出現。'}`))return;run(async()=>{const at=state.creatives.findIndex(x=>x.id===c.id),next=C.removeCreative(state,c.id);await commit(next,'刪除製作物');openCreative(next.creatives[Math.min(at,next.creatives.length-1)].id);});}
// ── F3 simple mode: product cards, asset picker, compact inspector ──
const stageFit=size=>{const t=templates[size].canvas,stage=$('stage');if(stage.clientWidth<60||stage.clientHeight<60)return 1;return Math.max(.05,Math.min((stage.clientWidth-28)/t.width,(stage.clientHeight-28)/t.height));};
const viewHandle=size=>1/(zoom??stageFit(size));// canvas pixels per screen pixel, so handles keep a constant on-screen size
function gradeInfo(p){const a=repo.findBinding(p,state);return a?{asset:a,...C.classify(a.name,state.rules,p.manualGrade)}:null;}
function overlayOptions(c,size,profile=state.profiles[size]){if(size==='600x400')return {};const badges={};for(const p of c.products){const g=gradeInfo(p);if(g)badges[p.id]=C.gradeLabel[g.effective];}const q=C.profileOf(profile),sc=C.sceneOf(templates[size],q);return {handle:viewHandle(size),badges,scene:advanced?{horizon:sc.horizon,front:sc.front,horizonPct:q.horizon,frontPct:q.front}:null};}
// F4 (advanced): the horizon and front lines of the 曝品 scene can be dragged; they belong to the size, so every group of that size is re-laid out.
function lineHit(pt,k){if(!advanced||!$('guide').checked||variant==='600x400')return null;const p=templates[variant].layers['P_範圍'],sc=C.sceneOf(templates[variant],state.profiles[variant]);if(pt.x<p.x-20*k||pt.x>p.x+p.width+20*k)return null;return Math.abs(pt.y-sc.horizon)<9*k?'horizon':Math.abs(pt.y-sc.front)<9*k?'front':null;}
function moveLine(d,pt,canvas){const p=templates[variant].layers['P_範圍'],f=(pt.y-p.y)/p.height,q={...d.profile};if(d.line==='horizon')q.horizon=Math.max(0,Math.min(f,.6,q.front-.2));else q.front=Math.min(1,Math.max(f,.6,q.horizon+.2));d.latest=q;d.moved=true;if(d.painting)return;d.painting=true;(async()=>{try{while(drag===d){const prof=d.latest,temp=C.clone(current()),st={...state,profiles:{...state.profiles,[variant]:prof}},prop=await R.propose(temp,variant,st,templates,repo);if(prop.ok)temp.variants[variant].transforms=prop.transforms;const r=await R.render(temp,variant,st,templates,repo,{fontsReady,guide:true,selected,draft:true,...overlayOptions(temp,variant,prof)});if(drag!==d)return;const g=canvas.getContext('2d');g.clearRect(0,0,canvas.width,canvas.height);g.drawImage(r.canvas,0,0);if(prof===d.latest)break;}}catch(e){console.error(e);}finally{d.painting=false;}})();}
function commitLine(d){if(!d.moved){renderPreviews();return;}run(async()=>{if(d.revision!==state.revision||d.variant!==variant)throw Error('編輯已過期');const next=C.clone(state),old=C.profileOf(state.profiles[variant]),profile={...old,...d.latest,version:(old.version??1)+1};if(!C.validProfile(profile))throw Error('景深線位置不合法');next.profiles[variant]=profile;(next.profileHistory??={})[variant]=[...(next.profileHistory?.[variant]??[old]),profile];let n=0;for(const c of next.creatives){const r=await updateGeometry(c,variant,next);if(r.ok)n++;}await commit(next,d.line==='horizon'?'調整地平線':'調整前緣');refresh();toast(`${variant} 的景深已更新，${n} 組重新排版（手動拖過的商品不變）`);});}
// When 連動 is on, an adjustment made in one size is carried to the group's other product sizes.
async function linkFrom(next,size,productId,info=null,before=null){if(!linked||size==='600x400')return [];const c=next.creatives.find(x=>x.id===active),p=c?.products.find(x=>x.id===productId);if(!p)return [];const i=info??await repo.product(p,next);return C.linkTransform(next,active,size,productId,templates,{aspect:i.meta.width/i.meta.height,grade:i.grade},before);}
async function relayout(c,next){for(const s of sizes.slice(0,3))await updateGeometry(c,s,next,true);}
const cardAction=(label,make,{layout=false}={})=>run(async()=>{const next=make(),c=next.creatives.find(x=>x.id===active);if(layout)await relayout(c,next);await commit(next,label);refresh();});
function frameToggle(c,p,g){if(!g)return '';const meta=metaCache.get(C.imageHash(g.asset)),on=meta?C.isFramed(p,c.category,meta):p.frame===true;return `<label class="pcard-frame" title="白邊、略為傾斜的照片卡樣式"><input type="checkbox" data-card-frame="${esc(p.id)}" ${on?'checked':''}> 相片框</label>`;}
const metaCache=new Map();
function renderCards(){const host=$('productCards');if(!host)return;if(!state){host.innerHTML='';return;}const c=current(),stamp=++cardSeq;$('cardCount').textContent=`${c.products.length} 件`;
 host.innerHTML=c.products.map((p,i)=>{const g=gradeInfo(p),eff=g?.effective;let status,action='';
  if(!g)status='<span class="err">待指定素材</span>';
  else if(p.needsReview){status='<span class="warn">⚠ 工單商品已變更</span>';action=`<button class="link" data-card-ack="${esc(p.id)}">確認沿用原圖</button>`;}
  else if(p.manualGrade){status='<span class="ok">✓ 人工已確認</span>';action=`<button class="link" data-card-auto="${esc(p.id)}">恢復自動判斷</button>`;}
  else if(p.gradeConfirmed)status='<span class="ok">✓ 已確認</span>';
  else if(g.matches.length)status='<span class="muted">＋ 系統預估</span>';
  else{status='<span class="warn">⚠ 尺寸預估待確認</span>';action=`<button class="link" data-card-confirm="${esc(p.id)}">確認目前等級</button>`;}
  return `<div class="pcard ${p.id===selected?'selected':''}" data-card="${esc(p.id)}" title="${esc(p.name)}"><div class="pcard-top"><div class="pcard-thumb"><img data-card-thumb="${i}" alt=""></div><div class="pcard-main"><div class="pcard-row"><select data-card-place="${esc(p.id)}" aria-label="站位" ${c.products.length<2?'disabled':''}>${C.PLACES.map(([k,label])=>`<option value="${k}" ${C.placeOf(p)===k?'selected':''}>品 ${label}</option>`).join('')}</select></div><div class="pcard-name">${esc(g?.asset.name??p.name)}</div><div class="seg" role="group" aria-label="本體尺寸">${Object.entries(C.gradeLabel).map(([k,label])=>`<button data-card-grade="${k}" data-pid="${esc(p.id)}" class="${eff===k?'active':''}" aria-pressed="${eff===k}" ${g?'':'disabled'}>${label}</button>`).join('')}</div></div></div><div class="pcard-status">${status}</div>${frameToggle(c,p,g)}<div class="pcard-actions"><button class="link" data-card-pick="${esc(p.id)}">${g?'更換素材':'指定素材'}</button>${action}</div></div>`;}).join('');
 const stop=fn=>e=>{e.stopPropagation();fn(e.currentTarget);};
 host.querySelectorAll('[data-card]').forEach(el=>el.onclick=()=>{if(busy||selected===el.dataset.card)return;selected=el.dataset.card;renderCards();renderInspector();if(mode==='editor')renderPreviews();});
 host.querySelectorAll('[data-card-place]').forEach(el=>{el.onclick=e=>e.stopPropagation();el.onchange=stop(t=>cardAction('調整站位',()=>C.swapPlace(state,active,t.dataset.cardPlace,t.value),{layout:true}));});
 host.querySelectorAll('[data-card-grade]').forEach(el=>el.onclick=stop(t=>cardAction('設定本體尺寸',()=>C.setGrade(state,active,t.dataset.pid,t.dataset.cardGrade),{layout:true})));
 host.querySelectorAll('[data-card-auto]').forEach(el=>el.onclick=stop(t=>cardAction('恢復自動判斷',()=>C.setGrade(state,active,t.dataset.cardAuto,null),{layout:true})));
 host.querySelectorAll('[data-card-confirm]').forEach(el=>el.onclick=stop(t=>cardAction('確認尺寸等級',()=>C.confirmGrade(state,active,t.dataset.cardConfirm))));
 host.querySelectorAll('[data-card-ack]').forEach(el=>el.onclick=stop(t=>cardAction('確認沿用原圖',()=>C.acknowledgeProduct(state,active,t.dataset.cardAck))));
 host.querySelectorAll('[data-card-frame]').forEach(el=>{el.onclick=e=>e.stopPropagation();el.onchange=stop(t=>cardAction(t.checked?'加上相片框':'取消相片框',()=>C.setFrame(state,active,t.dataset.cardFrame,t.checked),{layout:true}));});
 host.querySelectorAll('[data-card-pick]').forEach(el=>el.onclick=stop(t=>pickAssetModal(t.dataset.cardPick)));
 c.products.forEach((p,i)=>{const a=repo.findBinding(p,state);if(a&&!metaCache.has(C.imageHash(a)))repo.get(a).then(m=>{metaCache.set(C.imageHash(a),{hasAlpha:m.hasAlpha,whiteBg:m.whiteBg});if(state&&active===c.id)renderCards();}).catch(()=>{});if(a)thumbURL(a).then(u=>{if(stamp!==cardSeq)return;const img=host.querySelector(`[data-card-thumb="${i}"]`);if(img)img.src=u;}).catch(()=>{});});}
let cardSeq=0;
// One pop-up to choose (or upload) the image of a product slot; a click assigns it straight away.
function pickAssetModal(productId){const c=current(),p=c.products.find(x=>x.id===productId);if(!p)return;let all=false;
 showModal(`選擇素材 · 品 ${C.placeOf(p)}`,`<p class="note">${esc(p.name)}</p><div class="lib-tools"><input id="pickSearch" placeholder="搜尋檔名或資料夾"><label><input type="checkbox" id="pickAll"> 顯示全部素材</label><button id="pickAddFiles">＋ 圖片</button><button id="pickAddFolder">＋ 資料夾</button>${p.binding?'<button id="pickClear">解除目前素材</button>':''}</div><p id="pickCount" class="muted"></p><div id="pickGrid" class="lib-grid"></div>`);
 const draw=()=>{if(!$('pickGrid'))return;const pool=state.extraAssets.filter(R.isProduct),hinted=C.folderCandidates(c.hint,pool),narrowed=hinted.length<pool.length;$('pickAll').closest('label').hidden=!narrowed;const term=C.normalize($('pickSearch').value),list=(all||!narrowed?pool:hinted).filter(a=>C.normalize(a.path).includes(term));$('pickCount').textContent=narrowed&&!all?`工單指定資料夾「${c.hint}」內 ${list.length} 張`:`共 ${list.length} 張`;html('pickGrid',list.map((a,i)=>`<button type="button" class="lib-item ${p.binding&&C.assetKey(p.binding)===C.assetKey(a)?'picked':''}" data-pick="${i}"><img alt="${esc(a.name)}" loading="lazy"><div>${esc(a.name)}</div><small>${esc(a.path.split('/').slice(1,-1).join('/')||'（單張上傳）')}</small></button>`).join('')||'<div class="note">還沒有可用的商品圖，請用「＋ 圖片」或「＋ 資料夾」上傳。</div>');$('pickGrid').querySelectorAll('[data-pick]').forEach(el=>{const a=list[Number(el.dataset.pick)];thumbURL(a).then(u=>{const img=el.querySelector('img');if(img)img.src=u;}).catch(()=>{});el.onclick=()=>run(async()=>{await repo.get(a);const next=C.bindAsset(state,active,productId,a);await relayout(next.creatives.find(x=>x.id===active),next);await commit(next,'指定素材');selected=productId;closeModal();refresh();});});};
 $('pickSearch').oninput=draw;$('pickAll').onchange=e=>{all=e.target.checked;draw();};$('pickAddFiles').onclick=()=>$('assetFile').click();$('pickAddFolder').onclick=()=>$('folderFile').click();if($('pickClear'))$('pickClear').onclick=()=>run(async()=>{const next=C.bindAsset(state,active,productId,null);await commit(next,'解除素材');closeModal();refresh();});
 libraryRedraw=draw;modalReopen=()=>pickAssetModal(productId);draw();}
const seg=(attr,options,value)=>`<div class="seg">${options.map(([v,label,title])=>`<button data-${attr}="${v}" class="${String(value)===String(v)?'active':''}" aria-pressed="${String(value)===String(v)}" title="${title??''}">${label}</button>`).join('')}</div>`;
function simpleInspector(c,v){const palette=!!state.palettes[c.category],text=variant==='600x400',scene=text?null:C.sceneShadow(c,variant);
 let s=`<h3>文案</h3>${field('主標','mainCopy',c.copy.main)}<small class="count" data-count="main"></small>${text?'':field('副標','subCopy',c.copy.sub)+'<small class="count" data-count="sub"></small>'}<h3>LOGO</h3>${seg('logo',[['auto','自動'],['橘','橘'],['白','白']],v.logo)}`;
 if(!text)s+=`<h3>光影（整組商品）</h3>${scene?`<div class="row-label">影子方向</div>${seg('light',[[135,'↖ 左上','影子往左上方（後方）投射'],[0,'↓ 前方','影子往前方投射'],[-135,'↗ 右上','影子往右上方（後方）投射']],scene.light)}<div class="row-label">影長</div>${seg('length',[[25,'短'],[40,'中'],[60,'長']],scene.length)}<div class="row-label">樣式</div>${seg('style',[['smart','智慧陰影'],['ground','貼地'],['off','關閉']],scene.style)}`:'<p class="muted">指定商品圖後可設定光影。</p>'}<button id="relayout" class="wide">重新自動排版</button>${details('日期',`<label><input id="dateRequired" type="checkbox" ${v.dateRequired?'checked':''}> 這個尺寸要顯示日期</label>${field('日期內容','dateText',v.dateText)}`,v.dateRequired)}`;
 if(!palette)s+=`<button id="editPalette" class="wide attention">設定此分類的文字顏色（下載前必填）</button>`;
 html('inspector',s);
 const edit=(id,label,fn)=>{if($(id))$(id).onchange=e=>run(async()=>{const next=C.clone(state),cc=next.creatives.find(x=>x.id===active);fn(e.target,cc,cc.variants[variant]);await commit(next,label);refresh();});};
 for(const [id,key] of [['mainCopy','main'],['subCopy','sub']]){const input=$(id),out=$('inspector').querySelector(`[data-count="${key}"]`);if(!input||!out)continue;const show=()=>{const n=C.copyLength(input.value),max=C.COPY_LIMITS[key];out.textContent=`${n} / ${max} 字${Math.floor(n)>max?'　超過上限':''}`;out.classList.toggle('over',Math.floor(n)>max);};input.addEventListener('input',show);show();}
 edit('mainCopy','編輯主標',(e,cc)=>cc.copy.main=e.value);edit('subCopy','編輯副標',(e,cc)=>cc.copy.sub=e.value);edit('dateRequired','日期顯示',(e,cc,vv)=>vv.dateRequired=e.checked);edit('dateText','日期內容',(e,cc,vv)=>vv.dateText=e.value);
 const host=$('inspector'),click=(selector,fn)=>host.querySelectorAll(selector).forEach(b=>b.onclick=()=>run(()=>fn(b)));
 click('[data-logo]',async b=>{const next=C.clone(state),vs=next.creatives.find(x=>x.id===active).variants;for(const size of linked?sizes:[variant])vs[size].logo=b.dataset.logo;await commit(next,'LOGO 顏色');refresh();});
 const sceneEdit=(label,patch)=>async()=>{const r=C.applyScene(state,active,patch);if(!r.count)throw Error('請先指定商品圖');await commit(r.next,label);refresh();};
 click('[data-light]',b=>sceneEdit('影子方向',{lightAngle:Number(b.dataset.light)})());click('[data-length]',b=>sceneEdit('影子長度',{lengthPercent:Number(b.dataset.length)})());click('[data-style]',b=>sceneEdit('陰影樣式',b.dataset.style==='off'?{enabled:false}:{enabled:true,mode:b.dataset.style})());
 if($('relayout'))$('relayout').onclick=()=>run(async()=>{if(!confirm('把這一組三個尺寸的商品恢復為自動排版？手動拖過的位置、大小與旋轉會被清除（可復原）。'))return;const next=C.resetLayout(state,active);await relayout(next.creatives.find(x=>x.id===active),next);await commit(next,'重新自動排版');refresh();});
 if($('editPalette'))$('editPalette').onclick=()=>paletteModal(c.category);}
async function updateGeometry(c,s,next,allowPartial=false){let prop=await R.propose(c,s,next,templates,repo);if(allowPartial&&!prop.ok&&c.products.some(p=>p.binding)&&c.products.some(p=>!p.binding)){const partial={...c,products:c.products.filter(p=>p.binding)};const candidate=await R.propose(partial,s,next,templates,repo);if(candidate.ok){c.variants[s].transforms=candidate.transforms;c.variants[s].calibrationStatus='pending';return {ok:false,reason:'部分商品待配對'};}}if(prop.ok){c.variants[s].transforms=prop.transforms;c.variants[s].appliedVersion=next.profiles[s].version;c.variants[s].calibrationStatus='applied';}else c.variants[s].calibrationStatus='conflict';return prop;}
async function confirmBindings(){const next=C.clone(state),c=next.creatives.find(x=>x.id===active),changed=c.products.filter(p=>Object.hasOwn(draftBindings,p.id));if(!changed.length)return;const replacement=changed.filter(p=>p.binding&&draftBindings[p.id]&&(p.binding.hash!==draftBindings[p.id].hash||p.binding.path!==draftBindings[p.id].path));let inherit=false;if(replacement.length){inherit=confirm('更換圖片：保留舊構圖至歷史。按「確定」嘗試繼承舊設定（維持新原圖比例）；按「取消」使用新圖自動配置。');}const seen=new Set();for(const p of c.products){const binding=Object.hasOwn(draftBindings,p.id)?draftBindings[p.id]:p.binding;if(binding){const a=bindingAsset(binding);if(!a)throw Error('素材不再有效');await repo.get(a);if(seen.has(binding.hash)&&!confirm('同一原圖指定多個商品，確定是工單要求？'))return;seen.add(binding.hash);}if(Object.hasOwn(draftBindings,p.id)){const old=p.binding;p.binding=binding;delete p.needsReview;if(old&&(!binding||old.hash!==binding.hash||old.path!==binding.path)){p.manualGrade=null;for(const s of sizes.slice(0,3)){const t=c.variants[s].transforms[p.id];if(!inherit||!binding)delete c.variants[s].transforms[p.id];else if(t){const m=await repo.get(bindingAsset(binding));t.h=t.w*m.height/m.width;}}}}}for(const s of sizes.slice(0,3)){const result=await updateGeometry(c,s,next,true);if(replacement.length&&c.products.every(p=>p.binding)&&!result.ok)throw Error('換圖配置未通過 '+s+'：'+result.reason+'。原構圖已保留，請改用自動配置。');}const apply=async()=>{await commit(next,replacement.length?'更換商品圖片':'確認整組商品');draftBindings={};mode='editor';selected=c.products[0]?.id;closeModal();refresh();};if(replacement.length){const rev=state.revision;showModal('換圖構圖確認',`<p class="note">舊構圖保留於歷史。${inherit?'使用者選擇繼承舊設定':'使用新圖自動配置'}。請檢查三尺寸候選後再提交。</p><label class="field">比較尺寸<select id="replaceSize">${sizes.slice(0,3).map(s=>`<option>${s}</option>`).join('')}</select></label><div id="replacePreview" class="diff-grid"></div><div id="replaceIssues"></div>`,'<button id="applyReplacement" class="primary">確認換圖</button>');let localSeq=0;const diff=async()=>{const ss=$('replaceSize').value,host=$('replacePreview'),stamp=++localSeq;host.replaceChildren();let warnings=[];for(const [label,cc,st] of [['修改前',current(),state],['修改後',c,next]]){const r=await R.render(cc,ss,st,templates,repo,{fontsReady});if(stamp!==localSeq||!$('dialog').open)return;const d=document.createElement('div');d.textContent=label;d.append(r.canvas);host.append(d);if(label==='修改後')warnings=r.issues;}html('replaceIssues',warnings.map(i=>`<p class="${i.hard?'err':'warn'}">${esc(i.text)}</p>`).join(''));};$('replaceSize').onchange=()=>diff().catch(e=>toast(e.message));diff().catch(e=>toast(e.message));$('applyReplacement').onclick=()=>run(async()=>{if(rev!==state.revision)throw Error('換圖提案過期');await apply();});}else await apply();}
function field(label,id,value,type='text',extra=''){return `<label class="field">${esc(label)}<input id="${id}" type="${type}" value="${esc(value)}" ${extra}></label>`;}
function num(label,id,value,min,max,step=1){return field(label,id,Number(value??0).toFixed(step<1?2:0),'number',`min="${min}" max="${max}" step="${step}"`);}
function details(title,body,open=false){return `<details ${open?'open':''}><summary>${esc(title)}</summary>${body}</details>`;}
function selectedProduct(){return current().products.find(p=>p.id===selected);}
function renderInspector(){const opened=new Set([...$('inspector').querySelectorAll('details[open] > summary')].map(x=>x.textContent));const c=current(),v=cv(),p=selectedProduct(),tr=p&&v.transforms[p.id],t=templates[variant],textKey=variant==='600x400'?'文案':'主標';$('sizeTag').textContent=mode==='editor'?variant:'';if(!advanced){simpleInspector(c,v);return;}if(mode==='review'){html('inspector',`<h3>配對規則</h3><div class="note">只使用已人工確認或可唯一驗證的素材。<br>素材來源：${esc(c.hint||'未指定')}<br>商品原圖不裁切、不去背。</div><h3>目前工單</h3><p class="note">${esc(c.sourceCopy).replace(/\n/g,'<br>')}</p><button id="goEditor" class="wide">查看 Banner 草稿</button>`);$('goEditor').onclick=()=>{if(Object.keys(draftBindings).length){toast('尚有待確認配對，請先確認');return;}mode='editor';selected=current().products[0]?.id;refresh();};return;}
 let s=`<h3>共用文案</h3>${field('主標','mainCopy',c.copy.main)}<small class="count" data-count="main"></small>${variant==='600x400'?'':field('副標','subCopy',c.copy.sub)+'<small class="count" data-count="sub"></small>'}<div class="note">文字內容共用；文字框只修改目前尺寸。</div>`;
 if(variant!=='600x400'){s+=details('日期／版位備註',`<label><input id="dateRequired" type="checkbox" ${v.dateRequired?'checked':''}> 備註有日期需求</label>${field('指定日期內容','dateText',v.dateText)}${field('版位備註','placementNote',v.note)}<small>無日期需求不渲染，不讀廣告走期。</small>`,false);}
 s+=details('文字框與 LOGO',`<label class="field">選擇文字圖層<select id="textLayer">${(variant==='600x400'?['文案']:['主標','副標','日期']).map(k=>`<option>${k}</option>`).join('')}</select></label><div id="textFields"></div><label class="field">LOGO<select id="logoMode"><option value="auto" ${v.logo==='auto'?'selected':''}>自動對比</option><option ${v.logo==='橘'?'selected':''}>橘</option><option ${v.logo==='白'?'selected':''}>白</option></select></label><button class="wide compact" data-across="logo">LOGO 設定套用到其他尺寸</button>`,false);
 if(variant!=='600x400'){s+=`<div class="rule"></div><h3>商品屬性</h3><div class="product-select">${c.products.map(p=>`<button data-select="${esc(p.id)}" class="${p.id===selected?'active':''}">商品 ${p.slot}</button>`).join('')}</div>`;if(p){const a=repo.findBinding(p,state),g=C.classify(a?.name??'',state.rules,p.manualGrade);s+=`<div class="note">${esc(a?.name||'尚未確認素材')}<br>自動：${C.gradeLabel[g.auto]} · ${g.matches.join('、')||'預設中'}</div><label class="field">商品等級（三尺寸共用）<select id="grade"><option value="auto" ${p.manualGrade===null?'selected':''}>自動</option>${Object.entries(C.gradeLabel).map(([k,v])=>`<option value="${k}" ${p.manualGrade===k?'selected':''}>${v}</option>`).join('')}</select></label>`;if(tr){s+=`<div class="fieldgrid">${num('中心 X','tx',tr.x,0,t.canvas.width,.1)}${num('中心 Y','ty',tr.y,0,t.canvas.height,.1)}${num('寬度 px','tw',tr.w,1,5000,.1)}${num('旋轉 °','rot',tr.rotation,-360,360,.1)}</div><small>高度 ${tr.h.toFixed(1)}px · 維持原始比例</small><div class="buttonrow"><button id="resetTransform">解除幾何覆寫</button><button id="front">前移</button><button id="back">後移</button></div><button class="wide compact" data-across="layer">三個商品的層級與旋轉套用到其他尺寸</button>`;s+=details('智慧陰影 · HBN',shadowPanel(effectiveShadow(tr))+'<button class="wide compact" data-across="shadow">此商品的陰影設定套用到其他尺寸</button>',false);s+=details('手動覆寫',`<div class="note">位置 ${tr.locks.position?'🔒':'自動'} · 尺寸 ${tr.locks.scale?'🔒':'自動'} · 旋轉 ${tr.locks.rotation?'🔒':'自動'}</div>`,false);}}s+=`<div class="rule"></div><button id="recompute" class="wide">重新求解目前尺寸</button><button id="calibrate" class="wide" style="margin-top:7px">全專案／此尺寸校準</button><div class="note">${esc(v.calibrationStatus)} · 已套用 v${v.appliedVersion} / 目前 v${state.profiles[variant].version}</div>`;}
 s+=`<button id="editPalette" class="wide">${state.palettes[c.category]?'編輯':'確認'}此分類色票</button>`;html('inspector',s);for(const d of $('inspector').querySelectorAll('details'))if(opened.has(d.querySelector('summary').textContent))d.open=true;
 const change=(id,fn,linkId=null)=>{if($(id))$(id).onchange=e=>run(async()=>{const next=C.clone(state),cc=next.creatives.find(x=>x.id===active),vv=cc.variants[variant];const before=linkId?C.clone(vv.transforms[linkId]):null;await fn(e.target,cc,vv,next);if(linkId)await linkFrom(next,variant,linkId,null,before);await commit(next,'編輯 '+id);refresh();});};for(const [id,key] of [['mainCopy','main'],['subCopy','sub']]){const input=$(id),out=$('inspector').querySelector(`[data-count="${key}"]`);if(!input||!out)continue;const show=()=>{const n=C.copyLength(input.value),max=C.COPY_LIMITS[key];out.textContent=`${n} / ${max} 字${Math.floor(n)>max?'　超過上限，仍可下載':''}`;out.classList.toggle('over',Math.floor(n)>max);};input.addEventListener('input',show);show();}change('mainCopy',(e,c)=>c.copy.main=e.value);change('subCopy',(e,c)=>c.copy.sub=e.value);change('dateRequired',(e,c,v)=>v.dateRequired=e.checked);change('dateText',(e,c,v)=>v.dateText=e.value);change('placementNote',(e,c,v)=>v.note=e.value);change('logoMode',(e,c,v)=>v.logo=e.value);
 function textFields(){const k=$('textLayer').value,l=t.layers[k],o=v.text[k]??{};html('textFields',`<div class="fieldgrid">${num('中心 X','textX',o.x??l.centerX,0,t.canvas.width,.1)}${num('中心 Y','textY',o.y??l.centerY,0,t.canvas.height,.1)}${num('框寬','textW',o.w??l.width,1,t.canvas.width,.1)}${num('框高','textH',o.h??l.height,1,t.canvas.height,.1)}${num('字級','textFont',o.font??l.fontSizePx,10,300,.1)}</div>`);for(const [id,key] of Object.entries({textX:'x',textY:'y',textW:'w',textH:'h',textFont:'font'}))change(id,(e,c,v)=>{const n=e.valueAsNumber;if(!Number.isFinite(n)||!e.checkValidity())throw Error('數值不合法');(v.text[k]??={})[key]=n;});} $('textLayer').onchange=textFields;textFields();$('editPalette').onclick=()=>paletteModal(c.category);
 $('inspector').querySelectorAll('[data-across]').forEach(b=>b.onclick=()=>run(async()=>{const what=b.dataset.across,r=C.applyAcross(state,active,variant,what,templates,selected);if(!r.applied.length)throw Error('其他尺寸尚未完成構圖，沒有可套用的對象');await commit(r.next,{shadow:'陰影套用到其他尺寸',logo:'LOGO 套用到其他尺寸',layer:'層級與旋轉套用到其他尺寸'}[what]);refresh();toast(`已套用到 ${r.applied.join('、')}${r.skipped.length?'；'+r.skipped.join('；'):''}`);}));
 $('inspector').querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>{selected=b.dataset.select;renderCards();renderInspector();renderPreviews();});if($('grade'))change('grade',async(e,c,v,next)=>{c.products.find(p=>p.id===selected).manualGrade=e.value==='auto'?null:e.value;for(const s of sizes.slice(0,3))await updateGeometry(c,s,next);});
 if(tr){for(const [id,key,lock] of [['tx','x','position'],['ty','y','position'],['tw','w','scale'],['rot','rotation','rotation']])change(id,(e,c,v)=>{const n=e.valueAsNumber;if(!Number.isFinite(n)||!e.checkValidity())throw Error('數值不合法');const a=v.transforms[selected];if(key==='w')a.h*=n/a.w;a[key]=n;a.locks[lock]=true;},selected);const scope={creative:active,size:variant,id:selected,revision:state.revision};
 const validScope=()=>scope.creative===active&&scope.size===variant&&scope.id===selected&&scope.revision===state.revision;
 const applyShadow=(patch,reset=false)=>run(async()=>{if(!validScope())throw Error('陰影編輯已過期');const n=C.clone(state),a=n.creatives.find(c=>c.id===scope.creative).variants[scope.size].transforms[scope.id];if(reset){const product=current().products.find(p=>p.id===scope.id);const meta=await repo.product(product,state);a.shadow=defaultShadow(meta.meta.silhouette);a.locks.shadow=false;}else{a.shadow={...effectiveShadow(a),...patch};a.locks.shadow=true;}await commit(n,'智慧陰影');refresh();});
 const host=$('inspector');let draftFrame=0;host.querySelectorAll('[data-shadow-key]').forEach(el=>{const key=el.dataset.shadowKey;el.onchange=()=>applyShadow({[key]:readShadowInput(el)});if(el.type==='range')el.oninput=()=>{const value=readShadowInput(el);const out=host.querySelector(`[data-output="${key}"]`);if(out)out.textContent=value+(el.dataset.unit||'');cancelAnimationFrame(draftFrame);draftFrame=requestAnimationFrame(()=>{if(!validScope()||busy||mode!=='editor')return;const draft=C.clone(current());const a=draft.variants[scope.size].transforms[scope.id];a.shadow={...effectiveShadow(a),[key]:value};a.locks={...a.locks,shadow:true};renderShadowDraft(draft,scope);});};});
 host.querySelectorAll('[data-shadow-direction]').forEach(b=>b.onclick=()=>applyShadow({lightAngle:Number(b.dataset.shadowDirection)}));host.querySelectorAll('[data-shadow-length]').forEach(b=>b.onclick=()=>applyShadow({lengthPercent:Number(b.dataset.shadowLength)}));host.querySelector('[data-shadow-reset]').onclick=()=>applyShadow({},true);
 $('resetTransform').onclick=()=>run(async()=>{const next=C.clone(state),cc=next.creatives.find(x=>x.id===active);const a=cc.variants[variant].transforms[selected];a.locks={shadow:a.locks.shadow,z:a.locks.z};await updateGeometry(cc,variant,next);await commit(next,'解除幾何覆寫');refresh();});for(const [id,delta] of [['front',1],['back',-1]])$(id).onclick=()=>run(async()=>{await commit(C.stepDepth(state,active,variant,selected,delta),'調整圖層');refresh();});}
 if($('recompute'))$('recompute').onclick=()=>run(async()=>{const next=C.clone(state),cc=next.creatives.find(x=>x.id===active),p=await updateGeometry(cc,variant,next);if(!p.ok)throw Error(p.reason);await commit(next,'重新求解');refresh();});if($('calibrate'))$('calibrate').onclick=()=>calibrationModal();}
async function renderShadowDraft(draft,scope){const stamp=++seq;try{const r=await R.render(draft,scope.size,state,templates,repo,{fontsReady,guide:$('guide').checked,selected:scope.id,...overlayOptions(draft,scope.size)});if(stamp!==seq||state.revision!==scope.revision||active!==scope.creative||variant!==scope.size||selected!==scope.id||mode!=='editor')return;if(previewCanvas){const g=previewCanvas.getContext('2d');g.clearRect(0,0,previewCanvas.width,previewCanvas.height);g.drawImage(r.canvas,0,0);}}catch(e){if(stamp===seq)status('陰影預覽：'+e.message);}}
async function renderPreviews(){const stamp=++seq,c=current(),s=variant,snap=state,sel=selected;$('previewGrid').classList.toggle('compare',compare);const options={fontsReady};try{const result=await R.render(c,s,snap,templates,repo,{...options,guide:$('guide').checked,selected:sel,...overlayOptions(c,s)});if(stamp!==seq||mode!=='editor')return;previewCanvas=result.canvas;paintCount++;$('canvasHost').replaceChildren(result.canvas);fitCanvas();attachCanvas(result.canvas);$('diagnostics').hidden=!result.issues.length;html('diagnostics',result.issues.map(i=>`<div class="${i.hard?'err':'warn'}">${i.hard?'●':'△'} ${esc(i.text)}</div>`).join(''));$('thumbs').replaceChildren();for(const x of sizes){const el=document.createElement('div');el.className='thumb'+(x===s&&!compare?' current':'');el.dataset.size=x;el.title=x===s?'目前編輯的尺寸':'切換到 '+x;el.innerHTML=`<div>${x}${x===s&&!compare?' · 編輯中':''}</div>`;el.onclick=()=>switchSize(x);$('thumbs').append(el);R.render(c,x,snap,templates,repo,options).then(r=>{if(stamp!==seq)return;el.prepend(r.canvas);if(r.issues.some(i=>i.hard))el.querySelector('div').textContent=x+' · 待處理';}).catch(e=>{el.querySelector('div').textContent=e.message;});}}catch(e){if(stamp===seq)html('diagnostics',`<div class="err">${esc(e.message)}</div>`);}}
function fitCanvas(){if(!previewCanvas)return;const stage=$('stage'),fit=Math.min((stage.clientWidth-28)/previewCanvas.width,(stage.clientHeight-28)/previewCanvas.height);const z=zoom??Math.max(.01,fit);previewCanvas.style.width=Math.max(1,previewCanvas.width*z)+'px';previewCanvas.style.height=Math.max(1,previewCanvas.height*z)+'px';$('canvasHost').style.width=Math.max(stage.clientWidth,previewCanvas.width*z+28)+'px';$('canvasHost').style.height=Math.max(stage.clientHeight,previewCanvas.height*z+28)+'px';$('zoomLabel').textContent=Math.round(z*100)+'%';}
function switchSize(s){if(busy)return;drag=null;variant=s;zoom=null;compare=false;if(s==='600x400')selected=null;else selected=selectedProduct()?.id??current().products[0]?.id;renderInspector();renderPreviews();}
function point(e,canvas){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};}
function hit(t,pt){const a=-t.rotation*Math.PI/180,dx=pt.x-t.x,dy=pt.y-t.y;return {x:dx*Math.cos(a)-dy*Math.sin(a),y:dx*Math.sin(a)+dy*Math.cos(a)};}
function attachCanvas(canvas){canvas.onpointerdown=e=>{if(busy||e.button!==0)return;if(panMode){panStart={x:e.clientX,y:e.clientY,left:$('stage').scrollLeft,top:$('stage').scrollTop};canvas.setPointerCapture(e.pointerId);return;}if(variant==='600x400')return;const pt=point(e,canvas),v=cv(),entries=C.depthOrder(v.transforms).reverse().map(id=>[id,v.transforms[id]]);const k=viewHandle(variant),cur=selected&&v.transforms[selected],hc=cur&&hit(cur,pt),onRotate=!!hc&&Math.hypot(hc.x,hc.y+cur.h/2+R.ROTATE_STEM*k)<=14*k,onCorner=!!hc&&Math.abs(Math.abs(hc.x)-cur.w/2)<12*k&&Math.abs(Math.abs(hc.y)-cur.h/2)<12*k;let picked=onRotate||onCorner?[selected,cur]:entries.find(([id,t])=>{const h=hit(t,pt);return Math.abs(h.x)<=t.w/2+6*k&&Math.abs(h.y)<=t.h/2+6*k;});if(!picked){const line=lineHit(pt,k);if(line){drag={line,profile:C.profileOf(state.profiles[variant]),latest:null,moved:false,revision:state.revision,creative:active,variant};canvas.setPointerCapture(e.pointerId);return;}if(advanced){selected=null;renderCards();renderInspector();renderPreviews();}return;}const changed=selected!==picked[0];selected=picked[0];const t=picked[1],scale=onCorner,rotate=onRotate;if(changed)renderCards();drag={id:selected,base:C.clone(t),pt,scale,rotate,revision:state.revision,creative:active,variant,latest:C.clone(t),moved:false};{const d=drag,prod=current().products.find(p=>p.id===d.id);if(prod)repo.product(prod,state).then(info=>{d.info=info;}).catch(()=>{});}canvas.setPointerCapture(e.pointerId);renderInspector();};canvas.onpointermove=e=>{if(panStart){$('stage').scrollLeft=panStart.left-(e.clientX-panStart.x);$('stage').scrollTop=panStart.top-(e.clientY-panStart.y);return;}if(!drag||drag.creative!==active||drag.variant!==variant||drag.revision!==state.revision)return;const pt=point(e,canvas),d=drag;if(d.line){moveLine(d,pt,canvas);return;}const t=C.clone(d.base);const scene=C.sceneOf(templates[variant],state.profiles[variant]),aspect=d.info?d.info.meta.width/d.info.meta.height:t.w/t.h,ground=C.groundOf(d.base);
 // 曝品 rules while dragging: the product stays on its ground point and inside P; moving it nearer makes it larger unless its size was set by hand.
 if(d.rotate){let deg=Math.atan2(pt.y-d.base.y,pt.x-d.base.x)*180/Math.PI+90;if(deg>180)deg-=360;if(Math.abs(deg)<3)deg=0;const core=C.placeAt(scene,aspect,ground,Math.sqrt(d.base.w*d.base.h),Math.round(deg));Object.assign(t,{x:core.x,y:core.y,w:core.w,h:core.h,rotation:core.rotation});t.locks.rotation=true;}
 else if(d.scale){const a=Math.hypot(pt.x-t.x,pt.y-t.y)/Math.max(1,Math.hypot(d.pt.x-t.x,d.pt.y-t.y)),core=C.placeAt(scene,aspect,ground,Math.sqrt(d.base.w*d.base.h)*Math.max(.05,a),t.rotation);Object.assign(t,{x:core.x,y:core.y,w:core.w,h:core.h});t.locks.scale=true;}
 else{const g={x:ground.x+pt.x-d.pt.x,y:Math.min(scene.safe.bottom,Math.max(scene.safe.top+scene.marginTop,ground.y+pt.y-d.pt.y))},area=Math.sqrt(d.base.w*d.base.h)*(t.locks.scale?1:C.perspectiveAt(C.depthAt(scene,g.y),scene.intensity)/C.perspectiveAt(C.depthAt(scene,ground.y),scene.intensity)),core=C.placeAt(scene,aspect,g,area,t.rotation);Object.assign(t,{x:core.x,y:core.y,w:core.w,h:core.h});t.locks.position=true;}if(!d.moved)status('拖曳中：智慧陰影暫不顯示，放開後重新繪製');d.latest=t;d.moved=true;const draw=async()=>{if(d.painting)return;d.painting=true;try{while(drag===d){const transform=d.latest,temp=C.clone(current());temp.variants[variant].transforms[d.id]=transform;const r=await R.render(temp,variant,state,templates,repo,{fontsReady,guide:$('guide').checked,selected:d.id,draft:true,...overlayOptions(temp,variant)});if(drag!==d||d.creative!==active||d.variant!==variant||d.revision!==state.revision)return;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(r.canvas,0,0);if(transform===d.latest)break;}}catch(e){console.error(e);}finally{d.painting=false;}};draw();};canvas.onpointerup=()=>{if(panStart){panStart=null;return;}const d=drag;drag=null;if(!d)return;if(d.line){commitLine(d);return;}if(!d.moved){renderPreviews();return;}run(async()=>{if(d.revision!==state.revision||d.creative!==active||d.variant!==variant)throw Error('編輯已過期');const next=C.clone(state);next.creatives.find(c=>c.id===active).variants[variant].transforms[d.id]=d.latest;await linkFrom(next,variant,d.id,d.info,d.base);await commit(next,d.rotate?'拖曳旋轉':d.scale?'拖曳縮放':'拖曳位置');refresh();});};canvas.onpointercancel=()=>{panStart=null;drag=null;renderPreviews();};}
function paletteModal(cat=current().category){const cats=categories;let drawSeq=0;const draw=()=>{const stamp=++drawSeq,p=state.palettes[cat];showModal('分類文字色票',`<p class="note">四個尺寸共用主標、副標、日期顏色。600×400 底色留空時，自動從三尺寸背景左上角取色。</p><label class="field">分類<select id="palCat">${cats.map(c=>`<option ${c===cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label><div class="fieldgrid">${field('主標 HEX','palMain',p?.main??'')}${field('副標 HEX','palSub',p?.sub??'')}${field('日期 HEX（留空＝同主標）','palDate',p?.date??'')}${field('600×400 底色 HEX（留空＝自動）','palBg',p?.bg??'')}</div><label class="field">600×400 的文字顏色<select id="palText600"><option value="main" ${p?.text600==='sub'?'':'selected'}>使用主標色</option><option value="sub" ${p?.text600==='sub'?'selected':''}>使用副標色</option></select></label><div id="palSample" class="note">計算背景左上角色彩…</div><p>${p?'已有正式文字色票':'尚未確認文字色票'} · ${Object.keys(state.palettes).length}/${categories.length} 分類</p>`,'<button id="savePalette" class="primary">確認文字色票</button>');backgroundColor(cat,repo).then(v=>{if(stamp!==drawSeq||!$('palSample'))return;html('palSample',`<span class="color-swatch" style="background:${v.color}"></span>600×400 背景圖取色 <b>${v.color.toUpperCase()}</b> · ${esc(v.policy)}<br>${Object.entries(v.samples).map(([size,color])=>`${size}: ${color}`).join('　')}`);}).catch(e=>{if(stamp===drawSeq&&$('palSample'))$('palSample').textContent=e.message;});$('palCat').onchange=e=>{cat=e.target.value;draw();};$('savePalette').onclick=()=>run(async()=>{const hex=v=>{v=v.trim();return v&&!v.startsWith('#')?'#'+v:v;},p={main:hex($('palMain').value),sub:hex($('palSub').value)},extra={date:hex($('palDate').value),bg:hex($('palBg').value)};if(!Object.values(p).every(v=>/^#[0-9a-f]{6}$/i.test(v)))throw Error('主標與副標請輸入完整 HEX 色碼（例如 #1f69c3）');for(const [k,v] of Object.entries(extra)){if(!v)continue;if(!/^#[0-9a-f]{6}$/i.test(v))throw Error('日期與底色請輸入完整 HEX 色碼，或留空');p[k]=v;}p.text600=$('palText600').value==='sub'?'sub':'main';const n=C.clone(state);n.palettes[cat]=p;await commit(n,'確認分類文字色票');closeModal();refresh();});};draw();}
function dictionaryModal(){const rules=C.clone(state.rules);const draw=()=>{showModal('檔名智慧尺寸字典',`<p class="note">只比對圖片檔名，多重命中採最大等級，人工指定優先。</p><div id="ruleRows">${rules.map((r,i)=>`<div class="fieldgrid" style="margin-bottom:7px"><input data-k="${i}" value="${esc(r.keyword)}"><div style="display:flex;gap:5px"><select data-g="${i}">${Object.entries(C.gradeLabel).map(([k,v])=>`<option value="${k}" ${r.grade===k?'selected':''}>${v}</option>`).join('')}</select><button data-del="${i}">移除</button></div></div>`).join('')}</div><button id="addRule">＋ 新增規則</button>${field('測試檔名','testName','冰箱烤箱組.png')}<p id="testResult"></p>`,'<button class="primary" id="saveRules">預覽並套用</button>');const test=()=>{$('testResult').textContent='判定：'+C.gradeLabel[C.classify($('testName').value,rules).effective];};$('ruleRows').querySelectorAll('[data-k]').forEach(x=>x.oninput=()=>{rules[x.dataset.k].keyword=x.value;test();});$('ruleRows').querySelectorAll('[data-g]').forEach(x=>x.onchange=()=>{rules[x.dataset.g].grade=x.value;test();});$('ruleRows').querySelectorAll('[data-del]').forEach(x=>x.onclick=()=>{rules.splice(+x.dataset.del,1);draw();});$('addRule').onclick=()=>{rules.push({keyword:'',grade:'medium'});draw();};$('testName').oninput=test;test();$('saveRules').onclick=()=>run(async()=>{const keys=rules.map(r=>C.normalize(r.keyword));if(keys.some(k=>!k)||new Set(keys).size!==keys.length)throw Error('字典有空白或重複關鍵字');const changed=state.creatives.flatMap(c=>c.products).filter(p=>{const a=repo.findBinding(p,state);return a&&!p.manualGrade&&C.classify(a.name,rules).effective!==C.classify(a.name,state.rules).effective;});if(!confirm(`有 ${changed.length} 筆自動等級可能改變，確定套用？`))return;const n=C.clone(state);n.rules=rules;n.dictionaryVersion++;for(const c of n.creatives.filter(c=>c.products.some(p=>changed.some(q=>p.id===q.id))))for(const s of sizes.slice(0,3))await updateGeometry(c,s,n);await commit(n,'更新尺寸字典');closeModal();refresh();});};draw();}
function calibrationModal(){const s=variant,raw=state.profiles[s];if(!raw)return;const p=C.profileOf(raw);showModal('全專案校準 · '+s,`<p class="note">只影響此尺寸的 ${state.creatives.length} 組創意，並會依曝品規則重新排版。未確認素材與無解配置保留舊幾何；手動拖過的位置與大小不覆寫。</p><div class="fieldgrid">${num('整體商品大小 %','cm',p.scale*100,30,250,1)}${num('遠小近大強度 %','cl',p.intensity*100,10,100,1)}${num('地平線（P 高度 %）','cs',p.horizon*100,0,60,.1)}${num('前緣（P 高度 %）','cg',p.front*100,60,100,.1)}${num('P 內縮 px','ci',p.inset,0,150)}</div>`,'<button id="calcDiff" class="primary">計算差異</button>');$('calcDiff').onclick=()=>run(async()=>{const profile={scale:$('cm').valueAsNumber/100,intensity:$('cl').valueAsNumber/100,horizon:$('cs').valueAsNumber/100,front:$('cg').valueAsNumber/100,inset:$('ci').valueAsNumber,version:(p.version??1)+1};if(!C.validProfile(profile))throw Error('校準值不合法');const next=C.clone(state),rev=state.revision;next.profiles[s]=profile;(next.profileHistory??={})[s]=[...(next.profileHistory?.[s]??[p]),profile];const rows=[];for(const c of next.creatives){const r=await updateGeometry(c,s,next);rows.push({id:c.id,ok:r.ok,reason:r.reason,protected:c.products.filter(p=>Object.values(c.variants[s].transforms[p.id]?.locks??{}).some(Boolean)).length});}const ok=rows.filter(r=>r.ok).length;showModal('批次差異預覽',`<div class="note">${ok} / ${rows.length} 組可更新；${rows.length-ok} 組保留舊幾何及版本。整體大小 ${(p.scale*100).toFixed(0)}% → ${(profile.scale*100).toFixed(0)}%</div><label class="field">前後比較<select id="diffSelect">${rows.map(r=>`<option value="${esc(r.id)}" ${r.id===active?'selected':''}>${esc(r.id)}</option>`).join('')}</select></label><div id="diffPreview" class="diff-grid"></div><table><thead><tr><th>創意</th><th>狀態</th><th>有覆寫商品</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.id)}</td><td class="${r.ok?'ok':'warn'}">${r.ok?'可更新':esc(r.reason)}</td><td>${r.protected}</td></tr>`).join('')}</tbody></table>`,'<button id="applyCalibration" class="primary">套用安全版位</button>');const diff=async()=>{const id=$('diffSelect').value,host=$('diffPreview');host.replaceChildren();for(const [label,st] of [['修改前',state],['修改後',next]]){const c=st.creatives.find(x=>x.id===id),a=await R.render(c,s,st,templates,repo,{fontsReady});if($('diffSelect')?.value!==id)return;const div=document.createElement('div');div.textContent=label;div.append(a.canvas);host.append(div);}};$('diffSelect').onchange=()=>diff().catch(e=>toast(e.message));diff().catch(e=>toast(e.message));$('applyCalibration').onclick=()=>run(async()=>{if(state.revision!==rev)throw Error('校準提案已過期，請重新計算');await commit(next,'批次校準 '+s);closeModal();refresh();});});}
function updateFontMessage(message){fontMessage=message;$('fontStatus').textContent=message;}
function installFonts(faces,records,message){for(const face of fontFaces)document.fonts.delete(face);for(const face of faces)document.fonts.add(face);fontFaces=faces;fontBlobs=records;fontsReady=true;updateFontMessage(message);refresh();}
async function loadFonts(files){const epoch=++fontEpoch;const records=[];for(const f of files){if(/\.zip$/i.test(f.name)){const z=await I.zipOpen(f);for(const name of z.names.filter(n=>/ShopeeNotoSans.*\.(ttf|otf)$/i.test(n)))records.push({name:C.baseName(name),blob:await z.read(name)});}else records.push({name:f.name,blob:f});}const picked={};for(const f of records){const weight=/bold/i.test(f.name)?700:/medium/i.test(f.name)?500:/regular/i.test(f.name)?400:0;if(weight)picked[weight]=f;}if(![400,500,700].every(w=>picked[w]))throw Error('需載入原始 Regular、Medium、Bold 三份字型');const newRecords=[];for(const [w,f] of Object.entries(picked)){const hash=await I.sha(f.blob);const spec=F.FONT_FACES.find(x=>x.weight===String(w));if(!spec||hash!==fontHashes[spec.local])throw Error('字型與原始來源不一致：'+f.name);await I.dbPut(db,'blobs',hash,f.blob);newRecords.push({name:f.name,hash,weight:w,source:'local'});}const faces=await F.prepareFontSet(newRecords,db,fontHashes);if(epoch!==fontEpoch)return;await I.dbPut(db,'projects','fontRecords',newRecords);installFonts(faces,newRecords,'正式字型 · 本機原檔');}
// Font order: browser cache → URL → fonts packaged with the tool → fonts inside a loaded save file → manual file.
async function loadSavedFonts({auto=true}={}){const epoch=++fontEpoch;const records=await I.dbGet(db,'projects','fontRecords');if(records?.length===3){try{const faces=await F.prepareFontSet(records,db,fontHashes);if(epoch!==fontEpoch)return;installFonts(faces,records,'正式字型 · 本機快取');return;}catch(e){console.warn('字型快取無效',e);}}if(epoch!==fontEpoch)return;if(auto)await loadRemoteFonts();}
async function loadRemoteFonts(){const epoch=++fontEpoch;updateFontMessage('網址字型載入中…');try{const records=await F.downloadFontSet(db);const faces=await F.prepareFontSet(records,db,fontHashes);if(epoch!==fontEpoch)return;await I.dbPut(db,'projects','fontRecords',records);if(epoch!==fontEpoch)return;installFonts(faces,records,db.volatile?'正式字型 · 本次工作階段':'正式字型 · 網址載入／已快取');}catch(e){if(epoch!==fontEpoch)return;console.warn('網址字型載入失敗',e);await loadPackagedFonts(epoch);}}
async function loadPackagedFonts(epoch){const list=globalThis.PMAX_BOOT?.fonts??[];const fail=()=>updateFontMessage(fontsReady?'已保留現有字型':'字型未載入 · 可重試／選原檔');if(list.length!==3){fail();return;}updateFontMessage('網址無法連線，改用工具內建字型…');try{const records=[];for(const f of list){const blob=await O.loadPack(f);if(await I.sha(blob)!==f.hash)throw Error('內建字型 Hash 不符 '+f.name);await I.dbPut(db,'blobs',f.hash,blob);records.push({name:f.name,hash:f.hash,weight:f.weight,source:'local'});}const faces=await F.prepareFontSet(records,db,fontHashes);if(epoch!==fontEpoch)return;await I.dbPut(db,'projects','fontRecords',records);installFonts(faces,records,'正式字型 · 工具內建備援');}catch(e){if(epoch!==fontEpoch)return;console.warn('內建字型載入失敗',e);fail();}}
// Last automatic fallback: fonts carried inside a save file (only used when nothing else has loaded).
async function loadFontsFromSave(records,blobs){if(fontsReady||records?.length!==3)return false;const epoch=++fontEpoch;try{for(const f of records){const b=blobs.get(f.hash);if(!b)throw Error('存檔缺少字型');await I.dbPut(db,'blobs',f.hash,b);}const faces=await F.prepareFontSet(records,db,fontHashes);if(epoch!==fontEpoch)return false;await I.dbPut(db,'projects','fontRecords',records);installFonts(faces,records,'正式字型 · 來自存檔');return true;}catch(e){console.warn('存檔字型無法使用',e);return false;}}
function fontModal(){showModal('正式字型',`<p class="note">載入順序：此瀏覽器快取 → GitHub 網址（與 18／25 節相同的 WOFF2）→ 工具內建字型（fonts 資料夾的原始 TTF）→ 存檔內的字型。都失敗時可手動選自己持有的原始 ZIP／TTF。</p><p>${esc(fontMessage)}</p><p class="note">${esc(F.FONT_BASE)}</p>`,'<button id="fontLocal">選擇原始字型</button><button id="fontRetry" class="primary">重新載入字型</button>');$('fontLocal').onclick=()=>{closeModal();$('fontFile').click();};$('fontRetry').onclick=()=>{closeModal();void loadRemoteFonts();};}
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;};
const safeName=x=>String(x||'PMAX').replace(/[\\/:*?"<>|\s]+/g,'_').slice(0,60);
async function templateHashes(){const out={};for(const [s,t] of Object.entries(templates))out[s]=await I.sha(jsonBlob(t));return out;}
// Save file v2: project state + work order + uploaded product images in use. No built-in backgrounds/LOGO, no undo history, no fonts.
async function buildSave(){const view=C.saveView(state),files=[],manifest={format:'pmax-save',schema:2,app:'3.3',projectId:state.projectId,name:state.name,revision:state.revision,saved:new Date().toISOString(),creatives:state.creatives.length,templates:await templateHashes(),files:{}};const add=async(path,blob)=>{if(manifest.files[path])return;manifest.files[path]=await I.sha(blob);files.push([path,blob]);};await add('project.json',jsonBlob(view));await add('workbook.xlsx',workbook);for(const a of view.extraAssets){await add('assets/'+a.hash,await repo.blob(a));if(a.cutout)await add('assets/'+a.cutout.hash,await repo.imageBlob(a));}if(fontsReady&&fontBlobs.length===3&&fontBlobs.every(f=>f.source==='remote')){for(const f of fontBlobs){const b=await I.dbGet(db,'blobs',f.hash);if(b)await add('fonts/'+f.hash,b);}if(fontBlobs.every(f=>manifest.files['fonts/'+f.hash]))manifest.fonts=fontBlobs;}files.push(['manifest.json',jsonBlob(manifest)]);return {zip:await I.zipCreate(files),assets:view.extraAssets.length,unused:state.extraAssets.length-view.extraAssets.length};}
async function makeArchive(){if(tutorial){toast('示範專案不需要存檔；正式專案做到一個段落請記得儲存存檔。');return;}const r=await buildSave();I.download(r.zip,`${safeName(state.name)}_r${state.revision}_${stamp()}.pmax-save.zip`);await markSaved();toast(`存檔已下載：含 ${r.assets} 張使用中的商品圖${r.unused?`；素材庫另有 ${r.unused} 張未使用的圖不會存入`:''}`);}
function validateState(n){if(n.schema!==1||typeof n.projectId!=='string'||!Array.isArray(n.creatives)||!n.creatives.length||!Number.isInteger(n.revision)||!Array.isArray(n.rules)||!Array.isArray(n.extraAssets)||!n.palettes)throw Error('專案 Schema 不符');for(const s of sizes.slice(0,3))if(!C.validProfile(n.profiles[s]))throw Error('校準參數無效');const ids=new Set();for(const c of n.creatives){if(ids.has(c.id)||!categories.includes(c.category)||!Array.isArray(c.products)||!c.copy)throw Error('創意識別不符');ids.add(c.id);for(const s of sizes)if(!c.variants[s]||!c.variants[s].transforms||!c.variants[s].text)throw Error('版型結構不符');for(const p of c.products)if(p.binding&&!repo.list(n).some(a=>a.hash===p.binding.hash&&a.path===p.binding.path))throw Error('配對參照缺失');}}
// Loads v2 save files and v3.2-and-earlier backups (schema 1: blobs/ + history, history is ignored).
async function restoreArchive(file){restoreArchive.ok=false;const z=await I.zipOpen(file);if(!z.names.includes('manifest.json'))throw Error('這不是 PMAX 存檔（找不到 manifest.json）');const manifest=JSON.parse(await (await z.read('manifest.json')).text());if(![1,2].includes(manifest.schema)||!manifest.files)throw Error('存檔版本不支援');const get=async path=>{if(!manifest.files[path])throw Error('存檔缺少 '+path);const b=await z.read(path);if(await I.sha(b)!==manifest.files[path])throw Error('存檔內容損壞（Hash 不符）：'+path);return b;};
 const n=JSON.parse(await (await get('project.json')).text()),wb=await get('workbook.xlsx'),prefix=manifest.schema===2?'assets/':'blobs/';if(!Array.isArray(n.creatives)||!Array.isArray(n.extraAssets))throw Error('專案 Schema 不符');
 const wanted=new Set([...n.extraAssets.map(a=>a.hash),...n.extraAssets.filter(a=>a.cutout?.hash).map(a=>a.cutout.hash),...n.creatives.flatMap(c=>c.products??[]).filter(p=>p.binding).map(p=>p.binding.hash)]),blobs=new Map();for(const hash of wanted)if(manifest.files[prefix+hash]){const b=await get(prefix+hash);if(await I.sha(b)!==hash)throw Error('存檔素材 Hash 不符');blobs.set(hash,b);}
 const report=C.adoptBindings(n,catalog,blobs);C.fillPalettes(n);for(const a of n.extraAssets)if(a.cutout&&!blobs.has(a.cutout.hash))delete a.cutout;validateState(n);await I.readWorkbook(wb,n.sheetMap??C.SHEETS);if(n.workbookHash&&await I.sha(wb)!==n.workbookHash)throw Error('工單 Hash 不符');
 let changed=[];if(manifest.schema===2){const now=await templateHashes();changed=sizes.filter(s=>manifest.templates?.[s]!==now[s]);}else for(const s of sizes){const path=`templates/${s}.json`;if(!manifest.files[path]||JSON.stringify(JSON.parse(await (await get(path)).text()))!==JSON.stringify(templates[s]))changed.push(s);}
 if(changed.length&&!confirm(`此存檔製作時的公版與目前不同（${changed.join('、')}）。\n仍可載入，但這些尺寸的位置與文字框請重新檢查。要繼續載入嗎？`))return;
 if(state&&!confirm(isDirty()?'目前專案有尚未存檔的變更。\n仍要載入此存檔並切換過去嗎？（目前專案仍保留在此瀏覽器）':'載入此存檔為目前工作專案？此瀏覽器內原有的專案不會刪除。'))return;
 for(const a of n.extraAssets){await I.dbPut(db,'blobs',a.hash,blobs.get(a.hash));if(a.cutout)await I.dbPut(db,'blobs',a.cutout.hash,blobs.get(a.cutout.hash));}const existing=await I.dbGet(db,'projects',n.projectId);n.revision=Math.max(existing?.revision??0,n.revision)+1;n.workbookHash=await I.sha(wb);await I.dbPut(db,'blobs',n.workbookHash,wb);await I.commitProject(db,n,existing?.revision??0,{undo:[],redo:[]});state=n;workbook=wb;undo=[];redo=[];active=n.creatives[0].id;selected=null;reviewSelected=null;draftBindings={};mode='review';hideStart();if(Array.isArray(manifest.fonts)&&!fontsReady){const fb=new Map();try{for(const f of manifest.fonts)fb.set(f.hash,await get('fonts/'+f.hash));await loadFontsFromSave(manifest.fonts,fb);}catch(e){console.warn('存檔字型略過',e);}}await markSaved();restoreArchive.ok=true;toast(`已載入存檔：${n.creatives.length} 組、${n.extraAssets.length} 張商品圖${report.unbound?`；${report.unbound} 個商品的圖片不在存檔內，已改為待指定素材`:''}${changed.length?'；公版已更新，請檢查位置':''}`);}
async function exportItems(items,label=''){let withSave=false,cancelled=false;const files=[],report=[];showModal('輸出中',`<div class="progress"><div id="expBar"></div></div><p id="expText" role="status">準備中…</p><p id="expName" class="muted"></p>`,'<button id="expCancel">取消</button>');const stop=()=>{cancelled=true;};$('expCancel').onclick=stop;$('closeModal').onclick=()=>{stop();closeModal();};$('dialog').addEventListener('cancel',stop,{once:true});const tick=name=>{if($('expBar')){$('expBar').style.width=(report.length/items.length*100).toFixed(1)+'%';$('expText').textContent=`已完成 ${report.length} / ${items.length}`;$('expName').textContent=name;}return nextFrame();};for(const [c,s] of items){await tick(`${creativeLabel(c)} · ${s}`);if(cancelled)break;try{const r=await R.render(c,s,state,templates,repo,{fontsReady});const hard=r.issues.filter(i=>i.hard);if(hard.length)throw Error(hard.map(i=>i.text).join('；'));const out=await R.jpeg(r.canvas);const name=C.safeFilename(c,s);files.push([name,out.blob]);report.push({creative:c.id,size:s,original:c.variants[s].originalName,output:name,bytes:out.blob.size,quality:out.quality,status:'OK',warnings:r.issues.map(i=>i.text)});}catch(e){report.push({creative:c.id,size:s,original:c.variants[s].originalName,status:'BLOCKED',reason:e.message});}status(`輸出中 ${report.length}/${items.length}`);}$('dialog').removeEventListener('cancel',stop);if(cancelled){if($('dialog').open)closeModal();toast(`已取消輸出（已處理 ${report.length} / ${items.length}，未下載任何檔案）`);return;}await tick('打包中…');if(items.length===1&&files.length===1){I.download(files[0][1],files[0][0].split('/').pop());}else if(files.length){files.push(['export-report.json',jsonBlob(report)]);if(!tutorial){const save=await buildSave();files.push([`存檔_${safeName(state.name)}_r${state.revision}.pmax-save.zip`,save.zip]);withSave=true;}I.download(await I.zipCreate(files),`PMAX_export${label?'_'+safeName(label):''}.zip`);}else I.download(jsonBlob(report),'PMAX_export-report.json');showModal('輸出結果',`<p class="note">成功 ${report.filter(r=>r.status==='OK').length} 張／阻擋 ${report.filter(r=>r.status!=='OK').length} 張。未通過的版位不會輸出。${withSave?'ZIP 內已附上一份存檔（.pmax-save.zip），下次反修可直接載入。':''}</p><table><thead><tr><th>創意 / 尺寸</th><th>結果</th></tr></thead><tbody>${report.map(r=>`<tr><td>${esc(r.creative)}<br>${r.size}</td><td class="${r.status==='OK'?'ok':'err'}">${r.status==='OK'?`${r.bytes} bytes · ${esc(r.output)}`:esc(r.reason)}</td></tr>`).join('')}</tbody></table>`);if(withSave)await markSaved();status('輸出驗證完成');}
function exportModal(){showModal('輸出 JPG',`<p class="muted">選擇要輸出的範圍。</p>`,`<button id="oneExport">目前尺寸</button><button id="groupExport">目前四尺寸</button><button id="catExport">目前分類全部（${state.creatives.filter(c=>c.category===current().category).length*sizes.length} 版位）</button><button id="allExport" class="primary">全專案 ${state.creatives.length*sizes.length} 版位</button>`);$('oneExport').onclick=()=>run(()=>exportItems([[current(),variant]]));$('groupExport').onclick=()=>run(()=>exportItems(sizes.map(s=>[current(),s])));$('catExport').onclick=()=>run(()=>exportItems(state.creatives.filter(c=>c.category===current().category).flatMap(c=>sizes.map(s=>[c,s])),current().category.split('/').pop().replace(/^\d+_/,'')));$('allExport').onclick=()=>run(()=>exportItems(state.creatives.flatMap(c=>sizes.map(s=>[c,s]))));}
async function projectModal(){const projects=await I.dbProjects(db);showModal('本機專案',`<p class="note">各專案獨立保存工單、人工配對及校準。選擇其他專案不會改動目前專案。</p><table><thead><tr><th>專案</th><th>Revision</th><th></th></tr></thead><tbody>${projects.map(p=>`<tr><td>${esc(p.name)}<br><small>${esc(p.projectId)}</small></td><td>${p.revision}</td><td><button data-open-project="${esc(p.projectId)}" ${p.projectId===state?.projectId?'disabled':''}>開啟</button></td></tr>`).join('')}</tbody></table>`);$('dialogContent').querySelectorAll('[data-open-project]').forEach(b=>b.onclick=()=>run(async()=>{if(Object.keys(draftBindings).length&&!confirm('切換會捨棄未確認的配對草稿，繼續？'))return;if(!okToLeave())return;const n=await I.dbGet(db,'projects',b.dataset.openProject),wb=await I.dbGet(db,'blobs',n.workbookHash);if(!wb)throw Error('工單檔案缺失');await I.dbPut(db,'projects','active',n.projectId);C.adoptBindings(n,catalog);C.fillPalettes(n);state=n;workbook=wb;await loadSavedMark();const h=await I.dbGet(db,'projects','history:'+n.projectId);undo=h?.undo??[];redo=h?.redo??[];active=n.creatives[0].id;draftBindings={};selected=null;mode='review';hideStart();closeModal();refresh();}));}
const SKIP_SHEET='__skip__';
function importModal(opts={}){const flow=opts.mode??'both';// 'new' = 新建專案, 'revise' = 反修工單 onto the open project, 'both' = advanced header button
 if(Object.keys(draftBindings).length&&!confirm('尚有未確認配對，開啟匯入流程？（取消匯入不會改動草稿）'))return;
 let stagedWorkbook=null,sheetsRaw=null,found=[],sheetMap={},files=[],reading=0,closed=false,showMap=false;
 showModal(flow==='new'?'新建專案':flow==='revise'?'套用反修工單':'匯入工單／素材資料夾',`<div class="import-zones"><button type="button" class="import-zone" id="dropWorkbook"><b>01　Excel 工單</b><span id="importWorkbookLabel">點擊選擇或拖曳 .xlsx</span></button><button type="button" class="import-zone" id="dropAssets"><b>02　素材資料夾（選填）</b><span id="importAssetsLabel">點擊選擇或拖曳資料夾</span></button></div><input type="file" id="flowWorkbook" accept=".xlsx" hidden><input type="file" id="flowFolder" webkitdirectory multiple hidden><p id="importDetail" class="muted"></p><div id="importMap"></div><div id="importDiff"></div><p id="importProgress" role="status" aria-live="polite"></p>`,`<button id="updateWB" class="${flow==='revise'?'primary':''}" ${flow==='new'?'hidden':''} disabled>${flow==='revise'?'套用反修':'更新目前專案'}</button><button id="newWB" class="primary" ${flow==='revise'?'hidden':''} disabled>${flow==='new'?'建立專案':'建立獨立專案'}</button>`);
 const alive=()=>!closed&&$('dialog').open&&!!$('flowWorkbook');$('dialog').addEventListener('close',()=>{closed=true;},{once:true});
 const mapState=()=>{const chosen=found.map(s=>sheetMap[s.name]),cats=chosen.filter(c=>c&&c!==SKIP_SHEET),dup=new Set(cats.filter((c,i)=>cats.indexOf(c)!==i));return {ready:!!sheetsRaw&&found.length>0&&chosen.every(Boolean)&&cats.length>0&&!dup.size,dup,cats};};
 const update=()=>{if(!alive())return;const ready=mapState().ready&&reading===0;$('newWB').disabled=!ready;$('updateWB').disabled=!ready||!state;$('importAssetsLabel').textContent=files.length?`已選擇 ${files.length} 張圖片 · ${new Set(files.map(f=>(f.webkitRelativePath||f.name).split('/').slice(0,-1).join('/'))).size} 個資料夾`:'點擊選擇或拖曳資料夾';};
 const currentMapping=()=>Object.fromEntries(found.filter(s=>sheetMap[s.name]!==SKIP_SHEET).map(s=>[s.name,sheetMap[s.name]]));
 const name=id=>esc(id.replace(/^[^/]+\//,'').replace(/^\d+_/,'').replace('/',' '));
 const renderDiff=()=>{if(!alive())return;if(!state||!mapState().ready){html('importDiff','');return;}let r;try{r=C.diffReimport(state,C.parseSheets(sheetsRaw,currentMapping())).report;}catch(e){html('importDiff',`<p class="err">${esc(e.message)}</p>`);return;}const block=(title,rows)=>rows.length?`<details open><summary>${title}（${rows.length}）</summary><ul>${rows.map(x=>`<li>${x}</li>`).join('')}</ul></details>`:'',total=r.moved.length+r.added.length+r.removed.length+r.copyChanged.length+r.productChanged.length+r.productAdded.length+r.productRemoved.length;
  html('importDiff',`<h3>「更新目前專案」會造成的變更</h3>`+(total?'':'<p class="ok">工單內容與目前專案相同，沒有變更。</p>')+block('編號變更（同一組商品，配圖與構圖跟著移動）',r.moved.map(x=>`${name(x.from)} → <b>${name(x.to)}</b>：${esc(x.main||'未填主標')}`))+block('新增組別',r.added.map(x=>`${name(x.id)}：${esc(x.main||'未填主標')}`))+block('工單已無此組（保留並標記，不會自動刪除）',r.removed.map(x=>`${name(x.id)}：${esc(x.main||'未填主標')}`))+block('文案變更（以工單為準）',r.copyChanged.map(x=>`${name(x.id)}：${esc(x.from.main)}／${esc(x.from.sub)} → <b>${esc(x.to.main)}／${esc(x.to.sub)}</b>`))+block('商品變更',r.productChanged.map(x=>`${name(x.id)} 商品 ${x.slot}：${x.linkOnly?'商品連結變更':`${esc(x.from)} → <b>${esc(x.to)}</b>`}${x.bound?'（保留原圖與構圖，需重新確認後才能下載）':'（尚未配圖）'}`))+block('新增商品',r.productAdded.map(x=>`${name(x.id)} 商品 ${x.slot}：${esc(x.name)}`))+block('移除商品（該商品的構圖設定一併移除）',r.productRemoved.map(x=>`${name(x.id)} 商品 ${x.slot}：${esc(x.name)}`))+`<p class="muted">未變更 ${r.unchanged} 組；手動新增的組別一律保留。「建立獨立專案」不受以上影響。</p>`);};
 const renderMap=()=>{if(!alive())return;renderDiff();if(!found.length){html('importMap','');return;}const m=mapState(),groups=found.filter(s=>sheetMap[s.name]&&sheetMap[s.name]!==SKIP_SHEET).reduce((n,s)=>n+s.groups,0);if(m.ready&&!showMap){html('importMap',`<p class="ok">${m.cats.length} 張分頁、${groups} 組、${groups*sizes.length} 個版位，背景已自動對應。<button type="button" class="link" id="mapShow">調整對應</button></p>`);$('mapShow').onclick=()=>{showMap=true;renderMap();};return;}html('importMap',`<table><thead><tr><th>工單分頁</th><th>組數</th><th>背景分類（assets 資料夾）</th></tr></thead><tbody>${found.map((s,i)=>{const v=sheetMap[s.name],bad=!v||m.dup.has(v);return `<tr><td>${esc(s.name)}</td><td>${s.groups}</td><td><select data-sheet="${i}" class="${bad?'invalid':''}"><option value="">— 請選擇 —</option>${categories.map(c=>`<option value="${esc(c)}" ${v===c?'selected':''}>${esc(c)}</option>`).join('')}<option value="${SKIP_SHEET}" ${v===SKIP_SHEET?'selected':''}>（不匯入此分頁）</option></select>${!v?'<div class="err">找不到對應的背景分類，請指定</div>':m.dup.has(v)?'<div class="err">此分類已被其他分頁使用</div>':''}</td></tr>`;}).join('')}</tbody></table><p class="${m.ready?'ok':'warn'}">${m.ready?`將匯入 ${m.cats.length} 張分頁、${groups} 組創意、${groups*sizes.length} 個版位。`:'每張分頁都需指定背景分類（或選擇不匯入），且分類不可重複，才能建立專案。'}</p>`);$('importMap').querySelectorAll('[data-sheet]').forEach(el=>el.onchange=()=>{sheetMap[found[Number(el.dataset.sheet)].name]=el.value||null;renderMap();update();});};
 const parse=async(f)=>{if(!alive())return;stagedWorkbook=f;sheetsRaw=null;found=[];sheetMap={};reading++;update();renderMap();$('importWorkbookLabel').textContent='解析 '+f.name+'…';try{const raw=await I.readWorkbookSheets(f);if(!alive()||stagedWorkbook!==f)return;const list=C.scanSheets(raw);if(!list.length)throw Error('找不到符合版型的分頁（第 14 列需有「尺寸」與「商品品名」表頭，第 15 列起每 4 列一組）');sheetsRaw=raw;found=list;sheetMap=C.autoSheetMap(list,categories);for(const s of list){const previous=state?.sheetMap?.[s.name];if(previous&&categories.includes(previous))sheetMap[s.name]=previous;}$('importWorkbookLabel').textContent=f.name;$('importDetail').textContent='';}catch(e){if(alive()&&stagedWorkbook===f){$('importWorkbookLabel').textContent=f.name;$('importDetail').textContent='工單無法讀取：'+e.message;}}finally{reading--;renderMap();update();}};
 const setAssets=list=>{if(!alive())return;files=list.filter(IM.isImageFile);$('importProgress').textContent=files.length?'':'資料夾內沒有可用的圖片。';update();};
 $('dropWorkbook').onclick=()=>$('flowWorkbook').click();$('dropAssets').onclick=()=>$('flowFolder').click();$('flowWorkbook').onchange=e=>{const f=e.target.files[0];if(f)void parse(f);};$('flowFolder').onchange=e=>setAssets([...e.target.files]);
 for(const id of ['dropWorkbook','dropAssets']){const zone=$(id);zone.ondragover=e=>{e.preventDefault();zone.classList.add('drag-over');};zone.ondragleave=()=>zone.classList.remove('drag-over');zone.ondrop=async e=>{e.preventDefault();zone.classList.remove('drag-over');reading++;update();try{const dropped=await IM.readDroppedFiles(e.dataTransfer);if(!alive())return;const w=dropped.filter(IM.isWorkbookFile);if(w.length>1)throw Error('請一次選擇一份 Excel 工單');if(w.length)await parse(w[0]);if(dropped.some(IM.isImageFile))setAssets(dropped);if(!w.length&&!dropped.some(IM.isImageFile))throw Error('沒有支援的工單或圖片');}catch(e){if(alive())$('importProgress').textContent=e.message;}finally{reading--;update();}};}
 let imported=[];
 async function apply(asNew){if(!mapState().ready||reading||!alive())return;if(!asNew&&!state)return;const f=stagedWorkbook,mapping=currentMapping(),cs=C.parseSheets(sheetsRaw,mapping),assets=[...files];reading++;update();const close=$('closeModal');close.disabled=true;const controls=['dropWorkbook','dropAssets','flowWorkbook','flowFolder'];for(const id of controls)$(id).disabled=true;$('importMap').querySelectorAll('select').forEach(el=>el.disabled=true);const preventCancel=e=>e.preventDefault();$('dialog').addEventListener('cancel',preventCancel);try{const n=asNew?C.initialState(cs):C.diffReimport(state,cs).next;if(asNew)n.name=f.name.replace(/\.xlsx$/i,'');n.sheetMap=mapping;n.workbookHash=await I.sha(f);await I.dbPut(db,'blobs',n.workbookHash,f);for(let i=0;i<assets.length;i++){$('importProgress').textContent=`驗證素材 ${i+1}/${assets.length} · ${assets[i].name}`;const a=await repo.importFile(assets[i]);if(!n.extraAssets.some(x=>x.hash===a.hash&&x.path===a.path))n.extraAssets.push(a);}if(asNew){await I.commitProject(db,n,0,{undo:[],redo:[]});state=n;workbook=f;undo=[];redo=[];savedRevision=null;}else await commit(n,'工單與素材整合匯入');active=state.creatives.some(c=>c.id===active)?active:state.creatives[0].id;selected=null;reviewSelected=null;draftBindings={};allCandidates=false;mode='review';hideStart();closeModal();refresh();toast(`已匯入 ${cs.length} 組創意／${assets.length} 張圖片，請確認素材配對。`);imported=state.extraAssets.slice(-assets.length||state.extraAssets.length);}catch(e){if(alive())$('importProgress').textContent='匯入未提交：'+e.message;throw e;}finally{reading--;close.disabled=false;if(alive()){for(const id of controls)$(id).disabled=false;$('importMap').querySelectorAll('select').forEach(el=>el.disabled=false);}$('dialog').removeEventListener('cancel',preventCancel);update();}}
 const afterImport=()=>{if(state&&!$('dialog').open)void importWizard();};if(opts.files?.length){const w=opts.files.filter(IM.isWorkbookFile);if(w[0])void parse(w[0]);if(opts.files.some(IM.isImageFile))setAssets(opts.files);}$('updateWB').onclick=()=>run(()=>apply(false)).then(afterImport);$('newWB').onclick=()=>{if(state&&!okToLeave())return;run(()=>apply(true)).then(afterImport);};update();
}
// Start page: nothing is preloaded. The user uploads a work order, loads a save file, or resumes this browser's last project.
const ICON={new:'<svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="6" width="24" height="32" rx="3"/><path d="M15 15h12M15 22h12M15 29h7"/><circle class="pulse" cx="35" cy="35" r="8" fill="var(--accent)" stroke="none"/><path d="M35 31v8M31 35h8" stroke="#fff"/></svg>',revise:'<svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14a3 3 0 0 1 3-3h9l4 5h13a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z"/><path class="spin" d="M30 27a6 6 0 1 1-2-4.5M30 20v3.5h-3.5" stroke="var(--accent)"/></svg>'};
// Home: exactly two ways in — 新建專案 and 專案反修. Cards react to the pointer and accept dropped files.
function showStart(inTour=false){if(tutorial&&inTour!==true){endTutorial();return;}const s=savedProject,open=!!state;$('start').hidden=false;document.body.classList.add('at-home');document.querySelector('.workspace').inert=true;if(reviewSession)finishReview('abort');
 html('startCards',`<button type="button" class="start-card" id="startImport"><span class="start-icon">${ICON.new}</span><b>新建專案</b><span>上傳 Excel 工單與商品圖資料夾，確認配圖與排版後開始製作。</span><em>點一下，或把工單與資料夾拖到這裡</em></button><button type="button" class="start-card" id="startRevise"><span class="start-icon">${ICON.revise}</span><b>專案反修</b><span>載入先前的存檔接續修改；有修改過的工單可以一併上傳，沒有可略過。</span><em>點一下，或把存檔 ZIP 拖到這裡${s?'　·　此瀏覽器有上次進度':''}</em></button>`);
 let seen=true;try{seen=localStorage.getItem('pmax-tour-seen')==='1';localStorage.setItem('pmax-tour-seen','1');}catch{}html('startExtra',`<button type="button" class="link ${seen?'':'nudge'}" id="startTour">第一次使用？看 1 分鐘教學</button>${open?`<button type="button" class="link" id="startBack">← 回到目前專案「${esc(state.name)}」</button>`:''}`);$('startTour').onclick=()=>void startTutorial();if(open)$('startBack').onclick=hideStart;
 $('startImport').onclick=()=>{if(open&&!okToLeave())return;importModal({mode:'new'});};$('startRevise').onclick=()=>reviseModal();
 for(const [id,drop] of [['startImport',files=>importModal({mode:'new',files})],['startRevise',files=>reviseModal({save:files.find(f=>/\.zip$/i.test(f.name))??null,workbook:files.find(IM.isWorkbookFile)??null})]]){const card=$(id);card.onpointermove=e=>{const r=card.getBoundingClientRect();if(!r.width)return;const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;card.style.setProperty('--mx',(x*100).toFixed(1)+'%');card.style.setProperty('--my',(y*100).toFixed(1)+'%');card.style.setProperty('--rx',((.5-y)*5).toFixed(2)+'deg');card.style.setProperty('--ry',((x-.5)*6).toFixed(2)+'deg');};card.onpointerleave=()=>{card.style.setProperty('--rx','0deg');card.style.setProperty('--ry','0deg');};card.ondragover=e=>{e.preventDefault();card.classList.add('drag-over');};card.ondragleave=()=>card.classList.remove('drag-over');card.ondrop=async e=>{e.preventDefault();card.classList.remove('drag-over');try{const files=await IM.readDroppedFiles(e.dataTransfer);if(files.length)drop(files);}catch(err){toast(err.message);}};}
 status(open?'首頁':'請選擇新建專案或專案反修');}
// 專案反修: a save file (or this browser's last session) is required; a revised work order is optional.
function reviseModal(pre={}){let save=pre.save??null,wb=pre.workbook??null;const s=savedProject;
 showModal('專案反修',`<div class="import-zones"><button type="button" class="import-zone" id="revSaveZone"><b>01　存檔</b><span id="revSaveLabel"></span></button><button type="button" class="import-zone" id="revBookZone"><b>02　反修工單（選填）</b><span id="revBookLabel"></span></button></div><input type="file" id="revSaveFile" accept=".zip" hidden><input type="file" id="revBookFile" accept=".xlsx" hidden>${s?`<p class="note">此瀏覽器保留了上次的進度：<b>${esc(s.name)}</b> · ${s.creatives.length} 組 · Rev ${s.revision}。沒有存檔時可以直接接續，但換電腦或清除瀏覽資料後就不存在。</p>`:''}<p id="revMsg" role="status" class="muted"></p>`,`${s?'<button id="revResume">繼續上次進度</button>':''}<button id="revGo" class="primary" disabled>載入存檔並開始</button>`);
 const draw=()=>{if(!$('revGo'))return;$('revSaveLabel').textContent=save?save.name:'點擊選擇或拖曳 .pmax-save.zip';$('revBookLabel').textContent=wb?wb.name:'有修改過的工單才需要；沒有可略過';$('revGo').disabled=!save;};
 const take=files=>{const z=files.find(f=>/\.zip$/i.test(f.name)),x=files.find(IM.isWorkbookFile);if(z)save=z;if(x)wb=x;$('revMsg').textContent=!z&&!x?'請選擇存檔（.zip）或工單（.xlsx）':'';draw();};
 $('revSaveZone').onclick=()=>$('revSaveFile').click();$('revBookZone').onclick=()=>$('revBookFile').click();$('revSaveFile').onchange=e=>take([...e.target.files]);$('revBookFile').onchange=e=>take([...e.target.files]);
 for(const id of ['revSaveZone','revBookZone']){const zone=$(id);zone.ondragover=e=>{e.preventDefault();zone.classList.add('drag-over');};zone.ondragleave=()=>zone.classList.remove('drag-over');zone.ondrop=async e=>{e.preventDefault();zone.classList.remove('drag-over');try{take(await IM.readDroppedFiles(e.dataTransfer));}catch(err){$('revMsg').textContent=err.message;}};}
 const then=()=>{if(!state)return;if(wb)importModal({mode:'revise',files:[wb]});else void importWizard();};
 $('revGo').onclick=()=>{const file=save;run(async()=>{closeModal();await restoreArchive(file);}).then(()=>{if(restoreArchive.ok)then();});};
 if(s)$('revResume').onclick=()=>{let ok=false;run(async()=>{closeModal();await resume(s);ok=true;}).then(()=>{if(ok)then();});};
 draw();}
function hideStart(){document.body.classList.remove('at-home');$('start').hidden=true;document.querySelector('.workspace').inert=false;}
async function resume(n){const wb=await I.dbGet(db,'blobs',n.workbookHash??('workbook:'+n.projectId));if(!wb)throw Error('上次進度的工單檔案已遺失，請重新上傳工單或載入存檔');const h=await I.dbGet(db,'projects','history:'+n.projectId);const report=C.adoptBindings(n,catalog);C.fillPalettes(n);state=n;workbook=wb;await loadSavedMark();undo=h?.undo??[];redo=h?.redo??[];active=n.creatives[0].id;selected=null;reviewSelected=null;draftBindings={};mode='review';hideStart();refresh();if(report.unbound)toast(`${report.unbound} 個商品原本使用內建商品圖，內建圖已移除，請重新上傳並指定素材。`);else status('已接續上次進度 · Rev '+state.revision);}
const needProject=fn=>()=>{if(!state){toast('請先上傳工單或載入存檔');return;}return fn();};
// ── F2 white-background cut-out ──
// Computes the cut-out of one upload in memory (nothing is stored until the user confirms).
async function computeCutout(a){const bitmap=await createImageBitmap(await repo.blob(a)),scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height)),w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale)),canvas=Object.assign(document.createElement('canvas'),{width:w,height:h}),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,w,h);bitmap.close?.();const image=ctx.getImageData(0,0,w,h),r=C.removeWhiteBackground(image.data,w,h);if(!r.bounds||r.bounds.width<4||r.bounds.height<4)throw Error('去背後沒有留下內容');image.data.set(r.data);ctx.putImageData(image,0,0);
 // crop to what is left so the product can stand on the ground line (empty margin only; no product pixel is cut)
 const b=r.bounds,out=Object.assign(document.createElement('canvas'),{width:b.width,height:b.height});out.getContext('2d').drawImage(canvas,b.x,b.y,b.width,b.height,0,0,b.width,b.height);const blob=await new Promise((res,rej)=>out.toBlob(x=>x?res(x):rej(Error('去背圖編碼失敗')),'image/png'));return {blob,hash:await I.sha(blob),bytes:blob.size,removed:r.removed};}
const whiteBackgroundAssets=async list=>{const out=[];for(const a of list){if(a.cutout)continue;try{if((await repo.get(a)).whiteBg)out.push(a);}catch{}}return out;};
// One pop-up, before/after for every candidate. Ticked = use the cut-out; unticked = keep or restore the original.
function cutoutModal(candidates,{intro='勾選要去除白底的圖片（右側是去背後的樣子）。',keepAsPhoto=()=>false}={}){return new Promise(resolve=>{const rows=candidates.map(a=>({a,want:!!a.cutout||!keepAsPhoto(a),result:null,error:null,before:null,after:null}));let closed=false,settled=false;const done=()=>{if(!settled){settled=true;resolve();}};
 showModal('白底圖去背',`<p class="muted">${esc(intro)}</p><div class="buttonrow"><button id="cutAll">全部勾選</button><button id="cutNone">全部不勾</button><span id="cutCount" class="muted"></span></div><div id="cutGrid" class="cut-grid"></div>`,'<button id="cutSkip">全部略過</button><button id="cutApply" class="primary" disabled>套用</button>');
 /* a close event queued by the previous pop-up can arrive after this one opened: ignore it while the dialog is open */const onClose=()=>{if($('dialog').open&&$('cutGrid'))return;$('dialog').removeEventListener('close',onClose);closed=true;for(const r of rows)for(const u of [r.before,r.after])if(u)URL.revokeObjectURL(u);done();};$('dialog').addEventListener('close',onClose);
 const draw=()=>{if(closed||!$('cutGrid'))return;const ready=rows.filter(r=>r.result||r.a.cutout).length,pending=rows.some(r=>!r.result&&!r.error&&!r.a.cutout);$('cutCount').textContent=pending?`處理中 ${ready}/${rows.length}…`:`共 ${rows.length} 張，已勾選 ${rows.filter(r=>r.want&&!r.error).length} 張`;$('cutApply').disabled=pending;html('cutGrid',rows.map((r,i)=>`<label class="cut-item ${r.want&&!r.error?'picked':''}"><div class="cut-head"><input type="checkbox" data-cut="${i}" ${r.want&&!r.error?'checked':''} ${r.error?'disabled':''}><span>${esc(r.a.name)}</span></div><div class="cut-pair"><figure><img ${r.before?`src="${r.before}"`:''} alt="原圖"><figcaption>原圖</figcaption></figure><figure class="cut-after">${r.error?`<div class="err">${esc(r.error)}</div>`:`<img ${r.after?`src="${r.after}"`:''} alt="去背後">`}<figcaption>去背後</figcaption></figure></div></label>`).join(''));$('cutGrid').querySelectorAll('[data-cut]').forEach(el=>el.onchange=()=>{rows[Number(el.dataset.cut)].want=el.checked;draw();});};
 $('cutAll').onclick=()=>{rows.forEach(r=>r.want=!r.error);draw();};$('cutNone').onclick=()=>{rows.forEach(r=>r.want=false);draw();};$('cutSkip').onclick=()=>closeModal();
 $('cutApply').onclick=()=>run(async()=>{const changes=new Map();for(const r of rows){const k=C.assetKey(r.a);if(r.want&&!r.error){if(!r.a.cutout&&r.result){await I.dbPut(db,'blobs',r.result.hash,r.result.blob);changes.set(k,{hash:r.result.hash,bytes:r.result.bytes});}}else if(r.a.cutout)changes.set(k,null);}if(changes.size){const {next,creatives}=C.setCutouts(state,changes);for(const id of creatives){const c=next.creatives.find(x=>x.id===id);for(const s of sizes.slice(0,3))await updateGeometry(c,s,next,true);}await commit(next,'白底圖去背');}closeModal();refresh();libraryRedraw?.();if(changes.size)toast(`已更新 ${changes.size} 張圖片的去背設定`);});
 draw();(async()=>{for(const r of rows){if(closed)return;try{r.before=URL.createObjectURL(await repo.blob(r.a));if(r.a.cutout)r.after=URL.createObjectURL(await repo.imageBlob(r.a));else{r.result=await computeCutout(r.a);r.after=URL.createObjectURL(r.result.blob);}}catch(e){r.error=e.message||String(e);r.want=false;}draw();await nextFrame();}})();});}
async function offerCutouts(assets){const white=await whiteBackgroundAssets(assets);if(white.length)await cutoutModal(white);}
// ── F5 import confirmation: pairing → white-background cut-out → size grades → over-length copy ──
// Resolves true (applied), false (step skipped) or 'abort' (the pop-up was closed: leave the wizard).
const stepModal=(title,body,actions)=>new Promise(resolve=>{let settled=false;const onClose=()=>{if($('dialog').open&&$('stepBody'))return;done('abort');},done=v=>{if(settled)return;settled=true;$('dialog').removeEventListener('close',onClose);resolve(v);};showModal(title,body,actions);$('dialog').addEventListener('close',onClose);stepModal.done=done;});
const creativeLabel=c=>`${c.category.split('/').pop().replace(/^\d+_/,'')} PMAX_${c.index}`;
async function pairingStep(n,total,demo=false){const pool=state.extraAssets.filter(R.isProduct),groups=state.creatives.map(c=>({c,...C.suggestBindings(c,pool)})).filter(g=>g.suggestions.size);if(!groups.length||!pool.length)return;const choice=new Map();for(const g of groups)for(const [id,sg] of g.suggestions)choice.set(id,sg.asset);
 const applyPairs=async()=>{const picked=new Map([...choice].filter(([,a])=>a));for(const a of new Set(picked.values()))await repo.get(a);const {next,creatives}=C.bindMany(state,picked);for(const id of creatives)await relayout(next.creatives.find(x=>x.id===id),next);if(creatives.length)await commit(next,'匯入確認：商品配圖');refresh();};
 const unsure=[...groups].some(g=>[...g.suggestions.values()].some(sg=>sg.asset&&sg.confidence!=='high'));if(!unsure&&!demo){if([...choice.values()].some(Boolean))await new Promise(done=>run(applyPairs).then(done));return true;}
 const promise=stepModal(`匯入確認 ${n}/${total}｜商品配圖`,`<div id="stepBody"><p class="muted">${demo?'已依商品品名自動配好圖片，可在這裡更換。':'以下配圖把握較低，請確認或更換。'}</p><div class="buttonrow"><label><input type="checkbox" id="pairOnly"> 顯示全部商品</label><span id="pairCount" class="muted"></span></div><div id="pairList" class="wiz-list"></div></div>`,'<button id="stepSkip">略過這一步</button><button id="stepApply" class="primary">套用配圖</button>');
 const draw=()=>{if(!$('pairList'))return;const showAll=$('pairOnly').checked;let set=0,todo=0;for(const g of groups)for(const [id,sg] of g.suggestions){const a=choice.get(id);if(a){set++;if(!(sg.asset&&C.assetKey(a)===C.assetKey(sg.asset)&&sg.confidence==='high'))todo++;}}$('pairCount').textContent=`${todo} 個請確認　·　另有 ${set-todo} 個已自動配好`;
  html('pairList',groups.map((g,gi)=>{const rows=g.c.products.filter(p=>g.suggestions.has(p.id)).map(p=>{const sg=g.suggestions.get(p.id),a=choice.get(p.id),same=a&&sg.asset&&C.assetKey(a)===C.assetKey(sg.asset),flag=!a?'<span class="err">未配</span>':same&&sg.confidence==='high'?'<span class="ok">建議</span>':same?'<span class="warn">請確認</span>':'<span class="ok">已選</span>';if(!showAll&&(!sg.asset||(same&&sg.confidence==='high')))return '';const options=[...g.candidates,...(g.narrowed?pool.filter(x=>!g.candidates.includes(x)):[])];return `<div class="wiz-row"><span class="slot">${p.slot}</span><div class="wiz-name" title="${esc(p.name)}">${esc(p.name)}</div><img data-pair-thumb="${esc(p.id)}" alt=""><select data-pair="${esc(p.id)}" data-group="${gi}"><option value="">（未配）</option>${options.map((x,i)=>`<option value="${i}" ${a&&C.assetKey(a)===C.assetKey(x)?'selected':''}>${esc(x.name)}${g.narrowed&&i>=g.candidates.length?'（其他資料夾）':''}</option>`).join('')}</select>${flag}</div>`;}).join('');return rows?`<div class="wiz-group"><h3>${esc(creativeLabel(g.c))}　<span class="muted">${esc(g.c.copy.main||'')}</span></h3>${rows}</div>`:'';}).join('')||'<p class="note">沒有找到可以自動配對的圖片。請確認已上傳素材資料夾，或勾選上方選項逐一指定。</p>');
  $('pairList').querySelectorAll('[data-pair]').forEach(el=>{const g=groups[Number(el.dataset.group)],options=[...g.candidates,...(g.narrowed?pool.filter(x=>!g.candidates.includes(x)):[])];el.onchange=()=>{choice.set(el.dataset.pair,el.value===''?null:options[Number(el.value)]);draw();};});
  $('pairList').querySelectorAll('[data-pair-thumb]').forEach(img=>{const a=choice.get(img.dataset.pairThumb);if(a)thumbURL(a).then(u=>{img.src=u;}).catch(()=>{});});};
 if(demo)$('pairOnly').checked=true;$('pairOnly').onchange=draw;$('stepSkip').onclick=()=>{stepModal.done(false);};$('stepApply').onclick=()=>run(async()=>{await applyPairs();stepModal.done(true);});draw();return promise;}
// Layout confirmation: an overview of every group as laid out automatically. Groups that look right need no action;
// clicking one opens it in the editor (cards, canvas, 連動 all work) with a bar to step through groups or return here.
// Confirming marks every product's size grade as confirmed; the adjustments themselves are saved as they are made.
let reviewSession=null,paintCount=0;const reviewThumbs=new Map();
const reviewGroups=()=>state.creatives.filter(c=>c.products.some(p=>p.binding));
const reviewKey=c=>JSON.stringify([c.products.map(p=>[p.binding?.hash,p.place,p.frame,p.manualGrade]),c.variants['1200x1200'].transforms,c.copy,state.palettes[c.category]]);
function layoutStep(n,total){if(!reviewGroups().length)return Promise.resolve(false);return new Promise(resolve=>{reviewSession={resolve,n,total,visited:new Set(),inGroup:false};openLayoutOverview();});}
function finishReview(result){const s=reviewSession;if(!s)return;reviewSession=null;$('reviewBar').hidden=true;if($('dialog').open)closeModal();s.resolve(result);}
function openLayoutOverview(){const s=reviewSession;if(!s)return;s.inGroup=false;$('reviewBar').hidden=true;const groups=reviewGroups(),unsure=c=>c.products.filter(p=>{if(!p.binding||p.manualGrade||p.gradeConfirmed)return false;const g=gradeInfo(p);return g&&!g.matches.length;}).length;
 showModal(`匯入確認 ${s.n}/${s.total}｜排版確認`,`<div id="stepBody"><p class="muted">點一下要調整的組別；都沒問題就按「全部確認」。</p><p id="revCount" class="muted"></p><div id="revGrid" class="rev-grid">${groups.map((c,i)=>{const miss=c.products.filter(p=>!p.binding).length,u=unsure(c);return `<button type="button" class="rev-item ${s.visited.has(c.id)?'visited':''}" data-rev="${i}"><span class="rev-canvas"></span><b>${esc(creativeLabel(c))}</b><small>${esc(c.copy.main||'')}</small><small class="${miss||u?'warn':'ok'}">${s.visited.has(c.id)?'已調整　':''}${miss?`缺 ${miss} 張圖　`:''}${u?`${u} 個大小為預估`:(miss?'':'自動排版')}</small></button>`;}).join('')}</div></div>`,'<button id="stepSkip">略過這一步</button><button id="stepApply" class="primary">全部確認</button>');
 $('dialog').classList.add('wide');$('revCount').textContent=`共 ${groups.length} 組已配圖；已調整 ${groups.filter(c=>s.visited.has(c.id)).length} 組`;
 const onClose=()=>{if($('dialog').open&&$('revGrid'))return;$('dialog').removeEventListener('close',onClose);if(reviewSession===s&&!s.inGroup)finishReview('abort');};$('dialog').addEventListener('close',onClose);
 $('revGrid').querySelectorAll('[data-rev]').forEach(el=>el.onclick=()=>enterReviewGroup(groups[Number(el.dataset.rev)].id));
 $('stepSkip').onclick=()=>finishReview(false);
 $('stepApply').onclick=()=>run(async()=>{const grades=new Map();for(const c of state.creatives)for(const p of c.products){if(p.gradeConfirmed||!p.binding)continue;const g=gradeInfo(p);if(g)grades.set(p.id,{grade:g.effective,auto:g.effective});}if(grades.size)await commit(C.confirmGrades(state,grades).next,'匯入確認：排版');refresh();finishReview(true);});
 // thumbnails are drawn one by one so the pop-up stays responsive with dozens of groups
 (async()=>{for(let i=0;i<groups.length;i++){if(reviewSession!==s||s.inGroup||!$('revGrid'))return;const c=groups[i],key=reviewKey(c);let thumb=reviewThumbs.get(c.id);if(!thumb||thumb.key!==key){try{const r=await R.render(c,'1200x1200',state,templates,repo,{fontsReady,draft:true}),small=Object.assign(document.createElement('canvas'),{width:300,height:300});small.getContext('2d').drawImage(r.canvas,0,0,300,300);thumb={key,canvas:small};reviewThumbs.set(c.id,thumb);}catch(e){continue;}}const host=$('revGrid')?.querySelector(`[data-rev="${i}"] .rev-canvas`);if(host&&reviewSession===s&&!s.inGroup){const copy=Object.assign(document.createElement('canvas'),{width:300,height:300});copy.getContext('2d').drawImage(thumb.canvas,0,0);host.replaceChildren(copy);}await nextFrame();}})();}
function enterReviewGroup(id){const s=reviewSession;if(!s)return;s.inGroup=true;s.visited.add(id);closeModal();active=id;variant='1200x1200';selected=null;reviewSelected=null;draftBindings={};zoom=null;mode='editor';refresh();showReviewBar();}
function showReviewBar(){const s=reviewSession;if(!s||!s.inGroup){$('reviewBar').hidden=true;return;}const groups=reviewGroups(),i=groups.findIndex(c=>c.id===active);$('reviewBar').hidden=false;$('reviewLabel').textContent=`排版確認中　${i+1} / ${groups.length}`;$('reviewPrev').disabled=i<=0;$('reviewNext').disabled=i<0||i>=groups.length-1;}
function stepReviewGroup(delta){const groups=reviewGroups(),i=groups.findIndex(c=>c.id===active),next=groups[i+delta];if(next&&!busy)enterReviewGroup(next.id);}
async function copyStep(n,total){const rows=state.creatives.filter(c=>C.copyWarnings(c.copy).length).map(c=>({c,main:c.copy.main,sub:c.copy.sub}));if(!rows.length)return;
 const promise=stepModal(`匯入確認 ${n}/${total}｜文案字數`,`<div id="stepBody"><p class="muted">以下文案超過字數上限（主標 8、副標 7），可在這裡改短。</p><div id="copyList" class="wiz-list">${rows.map((r,i)=>`<div class="wiz-group"><h3>${esc(creativeLabel(r.c))}</h3><div class="wiz-copy"><label>主標<input data-copy="${i}" data-key="main" value="${esc(r.main)}"><small class="count"></small></label><label>副標<input data-copy="${i}" data-key="sub" value="${esc(r.sub)}"><small class="count"></small></label></div></div>`).join('')}</div></div>`,'<button id="stepSkip">不修改</button><button id="stepApply" class="primary">套用文案</button>');
 $('copyList').querySelectorAll('[data-copy]').forEach(el=>{const show=()=>{const key=el.dataset.key,nn=C.copyLength(el.value),max=C.COPY_LIMITS[key],out=el.nextElementSibling;rows[Number(el.dataset.copy)][key]=el.value;out.textContent=`${nn} / ${max} 字`;out.classList.toggle('over',Math.floor(nn)>max);};el.oninput=show;show();});
 $('stepSkip').onclick=()=>stepModal.done(false);$('stepApply').onclick=()=>run(async()=>{const changed=rows.filter(r=>r.main!==r.c.copy.main||r.sub!==r.c.copy.sub);if(changed.length)await commit(C.setCopies(state,new Map(changed.map(r=>[r.c.id,{main:r.main,sub:r.sub}]))),'匯入確認：文案');refresh();stepModal.done(true);});return promise;}
let wizardRunning=false;
async function importWizard(){if(wizardRunning||!state)return;wizardRunning=true;try{const total=4;if(await pairingStep(1,total)==='abort')return;const used=C.assetUsage(state),white=await whiteBackgroundAssets(state.extraAssets.filter(a=>R.isProduct(a)&&used.has(C.assetKey(a))));if(white.length){const usedIn=new Map();for(const c of state.creatives)for(const p of c.products)if(p.binding){const k=C.assetKey(p.binding);(usedIn.get(k)??usedIn.set(k,[]).get(k)).push(c.category);}await cutoutModal(white,{intro:`匯入確認 2/${total}｜勾選要去除白底的圖片（右側是去背後的樣子）。未勾選的服飾／童裝照片會以相片框呈現。`,keepAsPhoto:a=>{const cats=usedIn.get(C.assetKey(a))??[];return cats.length>0&&cats.every(C.FRAME.auto);}});}if(await layoutStep(3,total)==='abort')return;if(await copyStep(4,total)==='abort')return;if($('dialog').open)closeModal();refresh();const left=state.creatives.reduce((n,c)=>n+c.products.filter(p=>!p.binding).length,0);toast(left?`確認完成，還有 ${left} 個商品未配圖，可從左側商品卡指定。`:'確認完成，可以開始微調。');}finally{wizardRunning=false;}}
// ── Tutorial: an animated walk through the whole flow on the real screens, using one built-in demo group
// (a tiny work order for EL/3C + three small product images). A fake cursor performs each action through the same
// handlers a real pointer uses, then stops and waits for 下一步. The demo project lives in memory only.
let tutorial=null;const TOUR_SPEED=1.25,TOUR_STOP=Symbol('tour-stop'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function tourKit(tok){
 const ok=()=>{if(!tutorial||tutorial.token!==tok)throw TOUR_STOP;},raw=async ms=>{await sleep(ms);ok();},wait=ms=>raw(ms/TOUR_SPEED);
 const idle=async()=>{for(let i=0;i<250&&busy;i++)await sleep(40);ok();};
 const painted=async from=>{for(let i=0;i<150&&paintCount===from;i++)await sleep(40);await idle();await wait(260);};
 const cursor=()=>$('tourCursor'),put=(x,y)=>{tutorial.cur={x,y};const c=cursor();if(c){c.hidden=false;c.style.transform=`translate(${x}px,${y}px)`;}};
 const glide=async(x1,y1,ms=650,each=null)=>{const {x:x0,y:y0}=tutorial.cur,n=Math.max(5,Math.round(ms/TOUR_SPEED/32));for(let i=1;i<=n;i++){const k=i/n,e=k*k*(3-2*k),x=x0+(x1-x0)*e,y=y0+(y1-y0)*e;put(x,y);each?.(x,y);await raw(32);}};
 const find=sel=>typeof sel==='string'?document.querySelector(sel):sel;
 const to=async(sel,ms)=>{const el=find(sel);if(!el)return null;el.scrollIntoView?.({block:'nearest',inline:'nearest'});const r=el.getBoundingClientRect();await glide(r.left+r.width/2,r.top+Math.min(r.height/2,60),ms);return el;};
 const press=async()=>{cursor()?.classList.add('down');await wait(190);cursor()?.classList.remove('down');await wait(140);};
 const click=async sel=>{const el=await to(sel);if(!el)return null;await press();el.click();return el;};
 const spot=sel=>{tutorial.sel=sel;placeTour();setTimeout(placeTour,140);};
 // canvas coordinates → screen, and a drag performed through the canvas' own pointer handlers
 const screenOf=(x,y)=>{const c=previewCanvas,r=c.getBoundingClientRect();return [r.left+x*r.width/c.width,r.top+y*r.height/c.height];};
 const ev=(x,y)=>({button:0,pointerId:1,clientX:x,clientY:y});
 const dragCanvas=async(from,dest,ms=1000)=>{await idle();const c=previewCanvas;if(!c)return;c.setPointerCapture=()=>{};const a=screenOf(...from);await glide(a[0],a[1],600);cursor()?.classList.add('down');c.onpointerdown(ev(...a));await wait(260);const b=screenOf(...dest);await glide(b[0],b[1],ms,(x,y)=>c.onpointermove(ev(x,y)));await wait(220);const n=paintCount;cursor()?.classList.remove('down');c.onpointerup(ev(...b));await painted(n);};
 const local=(t,lx,ly)=>{const r=t.rotation*Math.PI/180;return [t.x+lx*Math.cos(r)-ly*Math.sin(r),t.y+lx*Math.sin(r)+ly*Math.cos(r)];};
 // a drawn file / folder chip is picked up beside the pop-up and dropped on a zone; the zone's own drop handler receives the demo files
 const carry=async(kind,label,zoneSel,files,n=0)=>{const zone=find(zoneSel),host=$('tour'),box=$('dialog').getBoundingClientRect();if(!zone||!host)return;const chip=document.createElement('div');chip.className='tour-chip '+kind;chip.innerHTML=`<i></i><span>${esc(label)}</span>`;host.append(chip);const sx=Math.max(70,box.left+90+n*190),sy=box.bottom+64<=window.innerHeight-50?box.bottom+64:Math.max(50,box.top-56),at=(x,y)=>{chip.style.transform=`translate(${x}px,${y}px)`;};
  try{at(sx,sy);await wait(350);await glide(sx,sy,650);cursor()?.classList.add('down');chip.classList.add('held');await wait(260);const r=zone.getBoundingClientRect();await glide(r.left+r.width/2,r.top+r.height/2,950,(x,y)=>{at(x,y);if(x>r.left&&x<r.right&&y>r.top&&y<r.bottom)zone.ondragover?.({preventDefault(){}});});await wait(380);cursor()?.classList.remove('down');}finally{chip.remove();}
  await zone.ondrop?.({preventDefault(){},dataTransfer:{files,items:[]}});ok();await wait(450);};
 return {ok,wait,idle,painted,glide,to,press,click,spot,dragCanvas,local,find,carry};}
const tourProduct=place=>current().products.find(p=>C.placeOf(p)===place)??current().products.at(-1);
const TOUR_LAYOUT={'1200x1200':{backLift:.5,scale:1.12},'1200x628':{backLift:.5},'960x1200':{backLift:.5,scale:1.1}};
const TOUR=[
 {sel:'#startImport',title:'從「新建專案」開始',text:'每一張新工單都從這裡進來。要接續修改舊專案，則選右邊的「專案反修」。',home:true,lock:true,
  play:async k=>{await k.to('#startImport',800);await k.press();}},
 {sel:'#dialog',title:'載入工單與素材',text:'把 Excel 工單與商品圖資料夾拖進來（也可以點擊選擇）。系統會自動讀出組數並對應背景，確認後按「建立專案」。',home:true,lock:true,
  setup:async k=>{importModal({mode:'new'});await k.wait(200);},
  play:async k=>{const [wb,...imgs]=tutorial.files;await k.carry('xlsx',wb.name,'#dropWorkbook',[wb],0);for(let i=0;i<120&&$('newWB')?.disabled;i++)await k.wait(50);await k.wait(500);await k.carry('folder',`商品圖（${imgs.length} 張）`,'#dropAssets',imgs,1);await k.wait(600);await k.to('#newWB',700);await k.press();}},
 {sel:'#dialog',title:'確認配圖',text:'系統依商品品名自動配好圖片，把握不足的才會請你確認；可以在這裡更換，再按「套用配圖」。',base:'S0',lock:true,
  setup:async k=>{void pairingStep(1,4,true);await k.wait(300);},
  play:async k=>{for(const row of [...document.querySelectorAll('#pairList .wiz-row')].slice(0,3)){await k.to(row.querySelector('select')??row,420);await k.wait(320);}const n=paintCount;await k.click('#stepApply');await k.painted(n);if($('dialog').open)closeModal();k.spot('#stage');await k.wait(500);}},
 {sel:'#dialog',title:'排版確認',text:'所有組別的自動排版一次看完。點任一組可以進去調整，都沒問題就按「全部確認」。',base:'S1',lock:true,
  setup:async k=>{void layoutStep(3,4);for(let i=0;i<80&&!document.querySelector('#revGrid canvas');i++)await k.wait(50);},
  play:async k=>{await k.wait(500);const n=paintCount;await k.click('#revGrid [data-rev="0"]');await k.painted(n);k.spot('#reviewBar');await k.to('#reviewLabel',600);await k.wait(900);await k.click('#reviewBack');k.spot('#dialog');for(let i=0;i<80&&!document.querySelector('#revGrid canvas');i++)await k.wait(50);await k.wait(400);await k.click('#stepApply');await k.idle();k.spot('#stage');await k.wait(500);}},
 {sel:'#stage',title:'調整商品',text:'拖曳可移動，往前拖會自動變大；拖四個角縮放，拖上方圓點旋轉。「連動」開啟時，其他尺寸會一起調整。',base:'S2',
  play:async k=>{const id=tourProduct('C').id,t0=cv().transforms[id];await k.dragCanvas([t0.x,t0.y],[t0.x-70,t0.y+46]);await k.wait(350);let t=cv().transforms[id];const hk=viewHandle(variant),corner=k.local(t,t.w/2,-t.h/2),far=k.local(t,t.w/2*1.15,-t.h/2*1.15);await k.dragCanvas(corner,far,800);await k.wait(350);t=cv().transforms[id];const stem=t.h/2+R.ROTATE_STEM*hk,deg=8*Math.PI/180;await k.dragCanvas(k.local(t,0,-stem),[t.x+Math.sin(deg)*stem,t.y-Math.cos(deg)*stem],800);}},
 {sel:'#productCards',title:'商品卡',text:'改大中小、換站位（左前／後方／右前）、更換素材、開關相片框，都在這裡；改完會自動重新排版。',
  play:async k=>{const a=tourProduct('A').id;let n=paintCount;await k.click(`[data-card-grade="large"][data-pid="${a}"]`);await k.painted(n);await k.wait(500);const sel=await k.to(`[data-card-place="${a}"]`);if(!sel)return;await k.press();n=paintCount;sel.value='C';sel.dispatchEvent(new Event('change'));await k.painted(n);}},
 {sel:'.inspector',corner:true,title:'變更文字',text:'直接修改主標、副標，圖上會立刻更新；字數超過上限時會提醒。LOGO 顏色與影子也在這一欄。',
  play:async k=>{const input=await k.to('#mainCopy');if(!input)return;await k.press();input.focus();const text='3C新品限時折';for(let i=input.value.length;i>=0;i--){input.value=input.value.slice(0,i);input.dispatchEvent(new Event('input'));await k.wait(45);}for(let i=1;i<=text.length;i++){input.value=text.slice(0,i);input.dispatchEvent(new Event('input'));await k.wait(130);}await k.wait(300);const n=paintCount;input.dispatchEvent(new Event('change'));await k.painted(n);k.spot('#stage');await k.wait(900);k.spot('.inspector');}},
 {sel:'#previewGrid',title:'切換版型',text:'點下方縮圖切換四個尺寸。商品、文案與 LOGO 的調整已經套用到每個尺寸，600x400 只有主標文字。',
  play:async k=>{for(const s of ['1200x628','960x1200','600x400','1200x1200']){const n=paintCount;await k.click(`#thumbs [data-size="${s}"]`);await k.painted(n);await k.wait(650);}}},
 {sel:'#archive',title:'儲存存檔',text:'存檔是之後反修的依據，換電腦也靠它。做到一個段落就存一次（示範專案不會真的存檔）。',lock:true,
  play:async k=>{await k.to('#archive',800);await k.press();}},
 {sel:'#export',title:'輸出 JPG',text:'選擇要輸出的範圍後下載；有問題的版位會告訴你原因。教學到這裡結束，按「完成」回首頁。',lock:true,
  play:async k=>{await k.click('#export');await k.wait(350);k.spot('#dialog');for(const id of ['#oneExport','#groupExport','#catExport','#allExport']){await k.to(id,420);await k.wait(380);}}}];
async function startTutorial(){if(busy||tutorial)return;if(state&&!okToLeave())return;const boot=globalThis.PMAX_BOOT??{},list=boot.tutorial??[],wbPack=boot.tutorialWorkbook;if(list.length<3||!wbPack){toast('教學素材缺失，請完整解壓縮');return;}
 await run(async()=>{const prev=state?{state,workbook,undo,redo,active,savedRevision,mode,variant}:null,assets=[],files=[];
  for(const t of list){const blob=await O.loadPack(t);if(await I.sha(blob)!==t.hash)throw Error('教學素材損壞');await I.dbPut(db,'blobs',t.hash,blob);assets.push({hash:t.hash,path:'tutorial/'+t.name,name:t.name,custom:true,bytes:t.bytes});files.push(new File([blob],t.name,{type:'image/webp'}));}
  const wbBlob=await O.loadPack(wbPack);if(await I.sha(wbBlob)!==wbPack.hash)throw Error('教學工單損壞');const wbFile=new File([wbBlob],wbPack.name,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const raw=await I.readWorkbookSheets(wbFile),mapping=C.autoSheetMap(C.scanSheets(raw),categories);const S0={...C.initialState(C.parseSheets(raw,mapping),'tutorial'),name:'示範專案',sheetMap:mapping};S0.extraAssets=assets;
  /* demo-only layout: the back product stands higher and is graded large, so the group fills P the way the reference visual does. Real projects keep the defaults. */
  for(const size of sizes.slice(0,3))S0.profiles[size]={...S0.profiles[size],...TOUR_LAYOUT[size]};S0.rules=[{keyword:'筆電',grade:'large'},...S0.rules];
  // S1 = after pairing (bound and laid out); S2 = after the layout confirmation. Built with the same functions the wizard uses.
  const c0=S0.creatives[0],picks=new Map(c0.products.map(p=>[p.id,C.suggestBindings(c0,assets).suggestions.get(p.id)?.asset]).filter(([,a])=>a));for(const a of assets)await repo.get(a);
  const hold={state,active};try{const {next}=C.bindMany(S0,picks);state=next;active=next.creatives[0].id;await relayout(next.creatives[0],next);}catch(e){({state,active}=hold);throw e;}
  const S1=C.clone(state),S2=C.clone(S1);S2.creatives[0].products.forEach(p=>{p.gradeConfirmed=true;});
  tutorial={prev,wasAdvanced:advanced,step:0,token:0,sel:null,cur:{x:window.innerWidth/2,y:window.innerHeight/2},files:[wbFile,...files],S0,S1,S2,snaps:{}};
  state=null;workbook=null;undo=[];redo=[];selected=null;advanced=false;draftBindings={};document.body.classList.add('touring');try{localStorage.setItem('pmax-tour-seen','1');}catch{}});
 if(tutorial)void showTourStep(0);}
function tourClean(){drag=null;if(reviewSession)finishReview('abort');if($('dialog').open)closeModal();$('reviewBar').hidden=true;}
function tourDemo(st){state=C.clone(st);workbook=null;active=state.creatives[0].id;mode='editor';variant='1200x1200';zoom=null;compare=false;draftBindings={};selected=state.creatives[0].products.find(p=>p.binding)?.id??null;hideStart();refresh();status('示範專案 · 教學進行中');}
function endTutorial(){if(!tutorial)return;const t=tutorial;t.token++;tourClean();tutorial=null;$('tour')?.remove();window.removeEventListener('resize',placeTour);document.body.classList.remove('touring');advanced=t.wasAdvanced;if(t.prev){({state,workbook,undo,redo,active,savedRevision,mode,variant}=t.prev);}else{state=null;workbook=null;undo=[];redo=[];savedRevision=null;}selected=null;reviewSelected=null;draftBindings={};previewCanvas=null;zoom=null;if(state)refresh();else{$('canvasHost').replaceChildren();$('thumbs').replaceChildren();html('productCards','');html('navList','');html('inspector','');$('diagnostics').hidden=true;$('progress').textContent='';$('creativeTitle').textContent='';$('crumb').textContent='';refresh();}showStart();}
function drawTourBubble(playing){const host=$('tour');if(!host||!tutorial)return;const i=tutorial.step,step=TOUR[i],last=i===TOUR.length-1;host.querySelector('.tour-bubble').innerHTML=`<b>${esc(step.title)}</b><p>${esc(step.text)}</p><div class="tour-nav"><span>${i+1} / ${TOUR.length}</span><button type="button" class="link" id="tourSkip">跳過教學</button><button type="button" class="link" id="tourReplay" ${playing?'disabled':''}>${playing?'示範中…':'↻ 重播'}</button>${i?'<button type="button" id="tourPrev">上一步</button>':''}<button type="button" class="primary" id="tourNext">${last?'完成':'下一步'}</button></div>`;
 $('tourSkip').onclick=endTutorial;$('tourNext').onclick=()=>void showTourStep(tutorial.step+1);$('tourReplay').onclick=()=>void showTourStep(tutorial.step);if($('tourPrev'))$('tourPrev').onclick=()=>void showTourStep(tutorial.step-1);}
async function showTourStep(i){if(!tutorial)return;if(i>=TOUR.length){endTutorial();return;}const tok=++tutorial.token,k=tourKit(tok);tutorial.step=Math.max(0,i);tutorial.sel=null;const step=TOUR[tutorial.step];
 let host=$('tour');if(!host){host=document.createElement('div');host.id='tour';host.innerHTML='<div class="tour-block"></div><div class="tour-hole"></div><div id="tourCursor" class="tour-cursor" hidden><svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 2.5v17l4.6-4.2 3 6.7 2.9-1.3-3-6.6 6.2-.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg></div><div class="tour-bubble" role="dialog" aria-live="polite"></div>';document.body.append(host);window.addEventListener('resize',placeTour);}
 host.classList.add('lock');drawTourBubble(true);
 try{await k.idle();tourClean();
  if(step.home){state=null;selected=null;showStart(true);refresh();}
  else{const n=tutorial.step,base=tutorial.snaps[n]??(step.base?tutorial[step.base]:state??tutorial.S2);tutorial.snaps[n]=C.clone(base);undo=[];redo=[];const p=paintCount;tourDemo(base);await k.painted(p);}
  await step.setup?.(k);placeTour();await k.wait(500);await step.play?.(k);await k.idle();}
 catch(e){if(e===TOUR_STOP)return;console.error(e);}
 if(!tutorial||tutorial.token!==tok)return;host.classList.toggle('lock',!!step.lock);$('tourCursor').hidden=!step.lock;drawTourBubble(false);placeTour();}
function placeTour(){const host=$('tour');if(!host||!tutorial)return;const sel=tutorial.sel??TOUR[tutorial.step].sel,found=document.querySelector(sel),target=found&&(found.tagName!=='DIALOG'||found.open)?found:null,hole=host.querySelector('.tour-hole'),bubble=host.querySelector('.tour-bubble'),vw=window.innerWidth,vh=window.innerHeight,pad=6;
 const r=target?target.getBoundingClientRect():{left:vw/2,right:vw/2,top:vh/2,bottom:vh/2},x=Math.max(4,r.left-pad),y=Math.max(4,r.top-pad),w=Math.max(0,Math.min(vw-4,r.right+pad)-x),h=Math.max(0,Math.min(vh-4,r.bottom+pad)-y);Object.assign(hole.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
 const bw=Math.min(330,vw-24);bubble.style.width=bw+'px';const bh=bubble.offsetHeight||160,gap=14;let left,top;
 if(TOUR[tutorial.step].corner&&!tutorial.sel){left=12;top=vh-bh-44;}else if(vw-(x+w)>=bw+gap+8){left=x+w+gap;top=y+h/2-bh/2;}else if(x>=bw+gap+8){left=x-bw-gap;top=y+h/2-bh/2;}else if(vh-(y+h)>=bh+gap+8){left=x+w/2-bw/2;top=y+h+gap;}else if(y>=bh+gap+8){left=x+w/2-bw/2;top=y-bh-gap;}else{left=12;top=vh-bh-12;}
 bubble.style.left=Math.max(12,Math.min(vw-bw-12,left))+'px';bubble.style.top=Math.max(12,Math.min(vh-bh-12,top))+'px';}
// Asset library: every product image is user-uploaded and can be removed here.
function libraryModal(){const picked=new Set();
 showModal('素材庫',`<div class="lib-tools"><input id="libSearch" placeholder="搜尋檔名或資料夾"><label><input type="checkbox" id="libUnused"> 只看未使用</label><button id="libAll">全選目前清單</button><button id="libNone">取消全選</button><button id="libAddFiles">＋ 圖片</button><button id="libAddFolder">＋ 資料夾</button><button id="libCutout">去白底／還原…</button></div><p id="libCount" class="muted"></p><div id="libGrid" class="lib-grid"></div>`,'<button id="libDelete" disabled>刪除選取</button>');
 let shown=[];
 const draw=()=>{if(!$('libGrid')||!$('dialog').open){libraryRedraw=null;return;}const usage=C.assetUsage(state),all=state.extraAssets.filter(R.isProduct),term=C.normalize($('libSearch').value),unused=$('libUnused').checked;for(const k of [...picked])if(!all.some(a=>C.assetKey(a)===k))picked.delete(k);shown=all.filter(a=>(!unused||!usage.has(C.assetKey(a)))&&C.normalize(a.path).includes(term));$('libCount').textContent=`共 ${all.length} 張 · 使用中 ${all.filter(a=>usage.has(C.assetKey(a))).length} 張 · 目前顯示 ${shown.length} 張`;html('libGrid',shown.map((a,i)=>{const k=C.assetKey(a),u=usage.get(k)??[];return `<label class="lib-item ${picked.has(k)?'picked':''}" title="${esc(u.map(x=>x.label).join('\n')||'未使用')}"><input type="checkbox" data-lib="${i}" ${picked.has(k)?'checked':''}><img alt="${esc(a.name)}" loading="lazy"><div>${esc(a.name)}</div><small>${esc(a.path.split('/').slice(1,-1).join('/')||'（單張上傳）')}</small><small class="${u.length?'ok':'muted'}">${u.length?`使用中 ${u.length} 處`:'未使用'}${a.cutout?' · 已去背':''}</small></label>`;}).join('')||'<div class="note">素材庫沒有符合的圖片。請用「＋ 圖片」或「＋ 資料夾」上傳。</div>');$('libGrid').querySelectorAll('[data-lib]').forEach(el=>{const a=shown[Number(el.dataset.lib)],k=C.assetKey(a);el.onchange=()=>{if(el.checked)picked.add(k);else picked.delete(k);el.closest('.lib-item').classList.toggle('picked',el.checked);buttons();};thumbURL(a).then(u=>{const img=el.closest('.lib-item')?.querySelector('img');if(img)img.src=u;}).catch(()=>{});});buttons();};
 const buttons=()=>{$('libDelete').disabled=!picked.size;$('libDelete').textContent=picked.size?`刪除選取（${picked.size}）`:'刪除選取';};
 $('libSearch').oninput=draw;$('libUnused').onchange=draw;$('libAll').onclick=()=>{for(const a of shown)picked.add(C.assetKey(a));draw();};$('libNone').onclick=()=>{picked.clear();draw();};$('libCutout').onclick=async()=>{const all=state.extraAssets.filter(R.isProduct),list=[...all.filter(a=>a.cutout),...await whiteBackgroundAssets(all)];if(!list.length){toast('素材庫沒有白底圖，也沒有已去背的圖片');return;}await cutoutModal(list,{intro:'勾選的圖片使用去背結果，取消勾選則還原為原圖。'});if(state)libraryModal();};$('libAddFiles').onclick=()=>$('assetFile').click();$('libAddFolder').onclick=()=>$('folderFile').click();
 $('libDelete').onclick=()=>run(async()=>{const keys=[...picked],usage=C.assetUsage(state),lines=keys.flatMap(k=>(usage.get(k)??[]).map(u=>u.label));if(!confirm(`確定刪除 ${keys.length} 張素材？`+(lines.length?`\n\n以下 ${lines.length} 個商品正在使用，刪除後會回到「待指定素材」（位置與大小設定保留，可用「復原」救回）：\n${lines.slice(0,12).join('\n')}${lines.length>12?`\n…等共 ${lines.length} 個`:''}`:'')))return;const {next,affected}=C.removeAssets(state,keys);for(const [id,b] of Object.entries(draftBindings))if(b&&keys.includes(C.assetKey(b)))delete draftBindings[id];await commit(next,'刪除素材');picked.clear();refresh();draw();toast(`已刪除 ${keys.length} 張素材${affected.length?`，${affected.length} 個商品待重新指定`:''}`);});
 libraryRedraw=draw;modalReopen=libraryModal;draw();}
function bindUI(){on('navSearch','input',renderNav);on('navToggle','click',()=>{document.body.classList.toggle('nav-collapsed');$('navToggle').setAttribute('aria-expanded',String(!document.body.classList.contains('nav-collapsed')));fitCanvas();});on('projectSwitch','click',()=>run(projectModal));on('reviewMode','click',()=>{if(!busy){mode='review';refresh();}});on('editMode','click',()=>{if(!busy){if(Object.keys(draftBindings).length){toast('尚有待確認配對，請先確認');return;}mode='editor';selected=current().products[0]?.id;refresh();}});on('candidateSearch','input',()=>renderReview());on('allCandidates','click',()=>{allCandidates=!allCandidates;$('allCandidates').textContent=allCandidates?'依資料夾':'全部素材';renderReview();});on('confirmBindings','click',()=>run(confirmBindings));on('exactMatch','click',()=>{let count=0;for(const p of current().products){if(p.binding)continue;const r=C.resolveStrict(p,repo.list(state).filter(R.isProduct));if(r.status==='MATCHED'){const a=r.candidates[0];draftBindings[p.id]={hash:a.hash,path:a.path};count++;}}renderReview();toast(count?`${count} 筆精準候選，請確認整組`:'沒有唯一明確的檔案路徑，請人工核對');});on('addAssets','click',()=>$('assetFile').click());on('addFolder','click',()=>$('folderFile').click());const importAssets=event=>{let fresh=[];const reopen=modalReopen;run(async()=>{const n=C.clone(state);for(const f of event.target.files){if(!/\.(png|jpe?g|webp|avif|gif)$/i.test(f.name))continue;const a=await repo.importFile(f);if(!n.extraAssets.some(x=>x.hash===a.hash&&x.path===a.path)){n.extraAssets.push(a);fresh.push(a);}}await commit(n,'載入自訂素材');event.target.value='';refresh();libraryRedraw?.();}).then(async()=>{const white=await whiteBackgroundAssets(fresh);if(!white.length)return;await cutoutModal(white);if(reopen&&state)reopen();});};on('assetFile','change',importAssets);on('folderFile','change',importAssets);on('fontImport','click',fontModal);on('fontFile','change',()=>run(async()=>{await loadFonts([...$('fontFile').files]);$('fontFile').value='';toast('正式字型已載入');}));on('paletteOpen','click',needProject(()=>paletteModal()));on('dictOpen','click',needProject(dictionaryModal));on('fit','click',()=>{zoom=null;fitCanvas();});on('plus','click',()=>{const z=parseFloat(previewCanvas?.style.width||'0')/(previewCanvas?.width||1);zoom=Math.min(4,Math.max(.1,z+.1));fitCanvas();});on('minus','click',()=>{const z=parseFloat(previewCanvas?.style.width||'0')/(previewCanvas?.width||1);zoom=Math.max(.1,z-.1);fitCanvas();});on('compare','click',()=>{compare=!compare;renderPreviews();});on('guide','change',renderPreviews);$('link').checked=linked;on('link','change',()=>{linked=$('link').checked;try{localStorage.setItem('pmax-linked',linked?'1':'0');}catch{}toast(linked?'連動已開啟：調整會套用到同組的其他尺寸':'連動已關閉：調整只影響目前尺寸');});on('undo','click',()=>run(()=>historyMove(undo,redo)));on('redo','click',()=>run(()=>historyMove(redo,undo)));on('archive','click',needProject(()=>run(makeArchive)));on('restore','click',()=>$('archiveFile').click());on('archiveFile','change',()=>run(async()=>{if($('archiveFile').files[0])await restoreArchive($('archiveFile').files[0]);$('archiveFile').value='';}));on('export','click',needProject(exportModal));on('importWorkbook','click',importModal);on('reviewPrev','click',()=>stepReviewGroup(-1));on('reviewNext','click',()=>stepReviewGroup(1));on('reviewBack','click',()=>{if(!busy&&reviewSession)openLayoutOverview();});on('reviewDone','click',()=>{if(!busy&&reviewSession)openLayoutOverview();});on('progress','click',needProject(()=>{if(!busy&&!$('dialog').open)void importWizard();}));document.querySelector('.brand').onclick=()=>{if(!busy&&!$('dialog').open)showStart();};on('advToggle','click',()=>{if(busy)return;advanced=!advanced;try{localStorage.setItem('pmax-advanced',advanced?'1':'0');}catch{}if(state)refresh();else{document.body.classList.toggle('advanced',advanced);$('advToggle').classList.toggle('active',advanced);}});on('assetLibrary','click',needProject(libraryModal));on('groupAdd','click',()=>{if(!busy)groupAddModal();});on('groupCopy','click',()=>{if(!busy)groupCopy();});on('groupDelete','click',()=>{if(!busy)groupDelete();});document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)){e.preventDefault();run(()=>e.shiftKey?historyMove(redo,undo):historyMove(undo,redo));}});document.addEventListener('keydown',e=>{if(e.code==='Space'&&!['INPUT','TEXTAREA','BUTTON'].includes(document.activeElement?.tagName)){e.preventDefault();panMode=true;}});document.addEventListener('keyup',e=>{if(e.code==='Space')panMode=false;});window.addEventListener('blur',()=>{panMode=false;panStart=null;});$('stage').addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey)||!previewCanvas)return;e.preventDefault();const z=parseFloat(previewCanvas.style.width)/previewCanvas.width;zoom=Math.max(.1,Math.min(4,z*(e.deltaY>0?.9:1.1)));fitCanvas();},{passive:false});new ResizeObserver(()=>requestAnimationFrame(fitCanvas)).observe($('stage'));window.addEventListener('resize',fitCanvas);}
async function init(){db=await I.openDB();window.addEventListener('beforeunload',e=>{if(db.volatile&&state||isDirty()){e.preventDefault();e.returnValue='';}});if(db.volatile){alert('此瀏覽器未允許本機資料庫。仍可編輯，但關閉頁面前務必下載存檔，否則變更會遺失。');}if(!globalThis.PMAX_BOOT)throw Error('離線資料缺失，請完整解壓縮');catalog=PMAX_BOOT.catalog;fontHashes=PMAX_BOOT.fontHashes;templates=PMAX_BOOT.templates;repo=new R.AssetRepository(catalog,db);categories=C.categoriesFromCatalog(catalog);const id=await I.dbGet(db,'projects','active'),saved=id&&await I.dbGet(db,'projects',id);savedProject=saved&&saved.schema===1&&Array.isArray(saved.creatives)&&saved.creatives.length?saved:null;bindUI();showStart();refresh();window.__PMAX_TEST__={get state(){return state?C.clone(state):null;},get fontsReady(){return fontsReady;},get variant(){return variant;},get dirty(){return isDirty();}};void loadSavedFonts().catch(e=>updateFontMessage('字型載入失敗 · 可重試'));}
init().catch(e=>{console.error(e);status('初始化失敗 '+e.message);html('reviewRows',`<div class="err">${esc(e.message)}<br>請確認已完整解壓縮，並使用近期 Chrome 或 Edge 雙擊 index.html。</div>`);});

return Object.freeze({});
})();
})();
