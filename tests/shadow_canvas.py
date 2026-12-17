"""Actual Chromium Canvas pixel tests, isolated from file:// navigation.
Use HBN_SOURCE_ZIP to select the supplied original DEMO for parity testing.
This is not a full offline browser E2E test; no network/navigation is used.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json,base64,zipfile
root=Path(__file__).resolve().parents[1]
archive=Path(os.getenv('HBN_SOURCE_ZIP',str(root.parent/'SP_HBN_Warmup_Editor_DEMO_v1.6.zip')))
with zipfile.ZipFile(archive) as z:
    raw=z.read(next(n for n in z.namelist() if n.endswith('/assets/shadow-engine.js'))).decode()
    fixtures={name:base64.b64encode(z.read(next(n for n in z.namelist() if n.endswith('/assets/hbn/'+name)))).decode() for name in ['fridge_cropped.png','dehum_cropped.png','tv_cropped.png']}
bundle=(root/'app.bundle.js').read_text().split('const APP=(()=>{',1)[0]+'globalThis.T={HBN,SH,C,R};})();'
cat=json.loads((root/'catalog.json').read_text()); sizes=['1200x1200','1200x628','960x1200','600x400']; templates={s:json.loads((root/f'templates/PMAX_{s}.json').read_text()) for s in sizes}
# Actual shipped backgrounds/logos, not mocked images; fixture bindings are test-only.
assets=[]
for a in cat:
    if a['path'].startswith('assets/FMCG/5_Health/') and a['name']=='KV_BG.png' or a['name'].endswith('.svg'):
        assets.append({**a,'b64':base64.b64encode((root/a['path']).read_bytes()).decode()})
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']); page=b.new_page()
    page.evaluate('(s)=>{(new Function(s))()}',bundle);page.evaluate('(s)=>{(new Function(s))()}',raw)
    result=page.evaluate('''async ({fixtures,assets,templates,sizes})=>{
      const {HBN,SH,C,R}=T;const results=[];const check=(name,ok,details)=>{results.push({name,ok:!!ok,details});if(!ok)throw Error(name+': '+JSON.stringify(details))};
      const can=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
      const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
      const alphaStats=c=>{const d=rgba(c);let count=0,soft=0,sx=0,sy=0;for(let i=3;i<d.length;i+=4)if(d[i]>3){count++;if(d[i]<250)soft++;sx+=((i-3)/4)%c.width;sy+=Math.floor((i-3)/4/c.width);}return {count,soft,x:sx/count,y:sy/count}};
      const blob=(b64,type='image/png')=>new Blob([Uint8Array.from(atob(b64),v=>v.charCodeAt(0))],{type});
      const source=can(160,220),sc=source.getContext('2d');sc.fillStyle='#fff';sc.fillRect(35,25,90,165);sc.fillRect(48,190,20,8);sc.fillRect(92,190,20,8);const before=rgba(source).slice();
      const bg=can(1200,360);bg.getContext('2d').fillStyle='#FFA200';bg.getContext('2d').fillRect(0,0,1200,360);
      const old=window.SPShadow,newEngine=HBN.createHbnShadowEngine(1200,360),oldCan=can(1200,360),newCan=can(1200,360);
      const raw=SH.hbnOptions({...SH.defaultShadow(true),lightAngle:0,lengthPercent:60}),g={x:600,y:220,w:150,h:206.25,rotation:0},cfg={title:{x:500,y:10,width:120,height:40}};
      const src=source.toDataURL();await old.prepareBackground(bg.toDataURL());await old.prepareAsset(src);newEngine.setBackground(bg,'orange');newEngine.prepareBitmap('fixture',source);old.paint(oldCan.getContext('2d'),g,raw,cfg,src,{});newEngine.paint(newCan.getContext('2d'),g,raw,cfg,'fixture',{});
      check('HBN original vs adapted 1200×360 pixel parity',equal(rgba(oldCan),rgba(newCan)),alphaStats(newCan));
      check('original alpha/source pixels unchanged',equal(before,rgba(source)),{});
      for(const size of sizes.slice(0,3)){const [w,h]=size.split('x').map(Number),e=HBN.createHbnShadowEngine(w,h),b=can(w,h);b.getContext('2d').fillStyle='#FFA200';b.getContext('2d').fillRect(0,0,w,h);e.setBackground(b,'orange');e.prepareBitmap('fixture',source);const geo={x:w*.5,y:h*.56,w:150,h:206.25,rotation:0},p={title:{x:w*.5-30,y:h*.56+10,width:60,height:20}};const stats=[];for(const lengthPercent of [25,40,60]){const c=can(w,h);e.paint(c.getContext('2d'),geo,SH.hbnOptions({...SH.defaultShadow(true),lengthPercent}),p,'fixture',{});stats.push(alphaStats(c));const masked=c.getContext('2d').getImageData(Math.floor(p.title.x+2),Math.floor(p.title.y+2),50,10).data;check(size+' protected mask '+lengthPercent,masked.every((v,i)=>i%4!==3||v===0),{});}check(size+' cast length increases and forward soft alpha',stats[0].count<stats[2].count&&stats[2].soft>0,stats);const right=can(w,h),left=can(w,h);e.paint(right.getContext('2d'),geo,SH.hbnOptions({...SH.defaultShadow(true),lightAngle:-90,lengthPercent:60}),{},'fixture',{});e.paint(left.getContext('2d'),geo,SH.hbnOptions({...SH.defaultShadow(true),lightAngle:90,lengthPercent:60}),{},'fixture',{});check(size+' directional projection',alphaStats(right).x>alphaStats(left).x,{left:alphaStats(left),right:alphaStats(right)});check(size+' background anchor orange',e.resolvedColor(geo,raw)==='#A03009',e.resolvedColor(geo,raw));b.getContext('2d').fillStyle='#D0011B';b.getContext('2d').fillRect(0,0,w,h);e.setBackground(b,'red');check(size+' background anchor red and cache invalidation',e.resolvedColor(geo,raw)==='#65000E',e.resolvedColor(geo,raw));}
      const products=[];for(const [i,[name,b64]] of Object.entries(Object.entries(fixtures))){const bitmap=await createImageBitmap(blob(b64));products.push({id:'test-'+i,cell:'fixture-'+i,slot:'ABC'[i],grade:['large','medium','medium'][i],asset:{hash:'hbn-fixture-'+i},meta:{bitmap,width:bitmap.width,height:bitmap.height,silhouette:true}});}
      const repo={catalog:assets,async get(a){const bitmap=await createImageBitmap(blob(a.b64));return {bitmap,width:bitmap.width,height:bitmap.height};},async blob(a){return blob(a.b64,'image/svg+xml')},async product(p){return p;}};
      const st={palettes:{'FMCG/5_Health':{main:'#516379',sub:'#366093',bg:'#c7d2df'}},profiles:Object.fromEntries(sizes.slice(0,3).map(s=>[s,C.DEFAULT_PROFILE]))};const c={id:'test',category:'FMCG/5_Health',copy:{main:'測試主標',sub:'測試副標'},products,variants:{}};
      for(const size of sizes){const t=templates[size],solution=C.solve(t,products,C.DEFAULT_PROFILE);check(size+' actual fixture geometry',solution.ok,solution.reason);c.variants[size]={transforms:solution.transforms,text:{},logo:'auto',dateText:'',note:'',dateRequired:false};const render=await R.render(c,size,st,templates,repo,{fontsReady:true});check(size+' full renderer with HBN fixtures',!render.issues.some(i=>i.hard),render.issues);if(size==='600x400'){const pixel=rgba(render.canvas).slice(0,4);check('600x400 actual sampled Health fill',render.backgroundSample.color==='#ffd659'&&equal(pixel,new Uint8ClampedArray([255,214,89,255])),render.backgroundSample);}const jpeg=await R.jpeg(render.canvas);check(size+' JPG output <200000 bytes',jpeg.blob.size<200000&&jpeg.blob.type==='image/jpeg',jpeg.blob.size);}
      return results;
    }''',{'fixtures':fixtures,'assets':assets,'templates':templates,'sizes':sizes})
    print(json.dumps(result,ensure_ascii=False,indent=2));print(f'{len(result)} real Canvas checks passed.');b.close()
