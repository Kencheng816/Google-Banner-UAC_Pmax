/* SP HBN shadow adapter v1.6.
 * Inspired by TicketComposer v3.6's background-tint policy and contact/ground-line
 * separation. Pure image synthesis: shadow can leave P, protected HBN content cannot
 * be darkened. The same paint() is used by DOM previews and exported Canvas PNG.
 */
export function createHbnShadowEngine(width,height){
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
