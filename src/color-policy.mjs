// One shared typography policy; the 600×400 fill is derived from immutable KV backgrounds.
const PRODUCT_SIZES=['1200x1200','1200x628','960x1200'];
const HEX=/^#[0-9a-f]{6}$/i;
export function textColors(category,state,templates){
 const palette=state.palettes[category],square=templates['1200x1200'],main=palette?.main??square.layers['主標']?.color??'#516379';
 // date falls back to the main colour (the rule before a separate date colour existed); bg is null when it should be sampled
 const sub=palette?.sub??square.layers['副標']?.color??'#366093';
 // small = colour of the 600×400 copy: the category's main or subtitle colour, whichever reads better on its flat background
 return {confirmed:!!palette&&HEX.test(palette.main)&&HEX.test(palette.sub),main,sub,date:HEX.test(palette?.date??'')?palette.date:main,bg:HEX.test(palette?.bg??'')?palette.bg.toLowerCase():null,small:palette?.text600==='sub'?sub:main};
}
export function cornerMode(rgba){
 const counts=new Map();for(let i=0;i<rgba.length;i+=4){if(rgba[i+3]!==255)continue;const hex='#'+[rgba[i],rgba[i+1],rgba[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');counts.set(hex,(counts.get(hex)||0)+1);}
 if(!counts.size)throw Error('背景左上角沒有不透明像素');
 return [...counts.entries()].sort((a,b)=>b[1]-a[1])[0][0];
}
export function chooseCorner(samples){
 if(samples.length!==3||samples.some(s=>!/^#[0-9a-f]{6}$/i.test(s)))throw Error('需要三尺寸有效背景樣本');
 const colors=samples.map(s=>s.toLowerCase());const majority=colors.find(s=>colors.filter(v=>v===s).length>=2);
 return {color:majority??colors[0],samples:Object.fromEntries(PRODUCT_SIZES.map((s,i)=>[s,colors[i]])),policy:majority?(colors.every(v=>v===majority)?'一致':'多數決'):'三者不同，採方形'};
}
const cache=new WeakMap();
export async function backgroundColor(category,repo){
 const assets=PRODUCT_SIZES.map(s=>repo.catalog.find(a=>a.path===`assets/${category}/PMAX_${s}/KV_BG.png`));
 if(assets.some(a=>!a))throw Error('缺少對應三尺寸 KV_BG');
 let entries=cache.get(repo);if(!entries){entries=new Map();cache.set(repo,entries);}const key=assets.map(a=>a.hash).join('|');
 if(!entries.has(key)){const promise=(async()=>{
  const colors=[];for(let i=0;i<assets.length;i++){const m=await repo.get(assets[i]);const [w,h]=PRODUCT_SIZES[i].split('x').map(Number);if(m.width!==w||m.height!==h)throw Error('背景尺寸不符 '+PRODUCT_SIZES[i]);const c=document.createElement('canvas');c.width=c.height=12;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(m.bitmap,0,0,12,12,0,0,12,12);colors.push(cornerMode(ctx.getImageData(0,0,12,12).data));}return chooseCorner(colors);
 })();entries.set(key,promise);promise.catch(()=>entries.delete(key));}return entries.get(key);
}
