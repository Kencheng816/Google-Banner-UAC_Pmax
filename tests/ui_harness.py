"""Disposable DOM harness for UI events. Injects local code and a test-only asset
transport into a blank Chromium page; not a file:// or IndexedDB persistence test.
"""
from pathlib import Path
import re,json,os,hashlib,uuid
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
html=re.sub(r'<script\b[^>]*>.*?</script>','',(root/'index.html').read_text(),flags=re.S)
html=re.sub(r'<link[^>]*href="style.css"[^>]*>','<style>'+ (root/'style.css').read_text()+'</style>',html)
cat=json.loads((root/'catalog.json').read_text()); keys={a['hash'] for a in cat if a['name'].endswith('.svg') or a['path'].startswith('assets/FMCG/5_Health/') or '/Q4 FMCG Banner-PMAX/A/' in a['path']}
payloads={key:(root/f'offline-data/blobs/{key}.js').read_text() for key in keys}
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']); page=b.new_page(viewport={'width':1366,'height':768});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
 page.set_content(html)
 # about:blank is an opaque test origin; supply real Python SHA-256/UUID only to the harness.
 page.expose_function('testDigest',lambda b:list(hashlib.sha256(bytes(b)).digest()))
 page.evaluate("""()=>{if(!crypto.subtle)Object.defineProperty(crypto,'subtle',{value:{digest:async(_,b)=>Uint8Array.from(await testDigest(Array.from(new Uint8Array(b)))).buffer}});if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=>self.__testUuid});}""")
 page.evaluate('(id)=>self.__testUuid=id',str(uuid.uuid4()))
 page.evaluate('''payloads=>{const append=document.head.append.bind(document.head);document.head.append=(script)=>{const m=(script.getAttribute('src')||'').match(/offline-data\\/blobs\\/([a-f0-9]{64})\\.js/);if(!m)return append(script);queueMicrotask(()=>{if(!payloads[m[1]]){script.onerror?.();return;}try{(new Function(payloads[m[1]]))();script.onload?.();}catch(e){script.onerror?.();}});};}''',payloads)
 page.evaluate('''()=>{globalThis.__fontRequests=[];globalThis.fetch=async url=>{__fontRequests.push(String(url));return {ok:false,status:404};};}''');page.evaluate('(s)=>(new Function(s))()',(root/'offline-data/boot.js').read_text());page.evaluate('(s)=>(new Function(s))()',(root/'app.bundle.js').read_text());page.wait_for_timeout(1000);print('INIT:',page.locator('#status').inner_text(),errors,flush=True);page.wait_for_function('window.__PMAX_TEST__',timeout=10000)
 state=lambda:page.evaluate('window.__PMAX_TEST__.state'); creative=lambda:next(c for c in state()['creatives'] if c['id']=='FMCG/5_Health/PMAX_1');
 def click_commit(selector):
  rev=state()['revision'];page.locator(selector).click();page.wait_for_function('r=>window.__PMAX_TEST__.state.revision>r',arg=rev,timeout=30000);page.wait_for_function('!document.body.classList.contains("busy")')
 assert len(state()['creatives'])==36;assert sum(len(c['products']) for c in state()['creatives'])==104
 page.locator('#navSearch').fill('Health');assert page.locator('.creative').count()==6;page.locator('#navSearch').fill('')
 page.locator('#navToggle').click();assert page.locator('body').evaluate("e=>e.classList.contains('nav-collapsed')");page.locator('#navToggle').click()
 page.locator('.candidate').first.wait_for();assert page.locator('.candidate').count()==3
 for i,needle in enumerate(['燕窩酸.jpg','亞尼活力','大醫生技']):
  page.locator('.productrow').nth(i).click();page.locator('.candidate').filter(has_text=needle).first.click()
 click_commit('#confirmBindings');page.locator('#canvasHost canvas').wait_for(timeout=30000)
 page.locator('summary').filter(has_text='智慧陰影 · HBN').click();page.locator('[data-shadow-key="enabled"]').wait_for()
 # Actual opaque Health product: edit the stored length setting without enabling silhouette.
 product=creative()['products'][0]['id'];old=creative()['variants']['1200x628']['transforms'];
 def select_commit(sel,value):
  rev=state()['revision'];page.locator(sel).select_option(value);page.wait_for_function('r=>window.__PMAX_TEST__.state.revision>r',arg=rev);page.wait_for_function('!document.body.classList.contains("busy")')
 click_commit('[data-shadow-length="60"]');assert creative()['variants']['1200x1200']['transforms'][product]['shadow']['lengthPercent']==60
 assert creative()['variants']['1200x628']['transforms']==old
 click_commit('#undo');assert creative()['variants']['1200x1200']['transforms'][product]['shadow']['lengthPercent']==40
 click_commit('#redo');assert creative()['variants']['1200x1200']['transforms'][product]['shadow']['lengthPercent']==60
 # Undo clears selection, select first product again before expanding inspector.
 page.locator('[data-select]').first.click();panel=page.locator('details').filter(has=page.locator('summary',has_text='智慧陰影 · HBN')).first
 if not panel.evaluate('e=>e.open'):panel.locator('summary').first.click()
 if not page.locator('.shadow-advanced').evaluate('e=>e.open'):page.locator('.shadow-advanced summary').click()
 stage=page.locator('#stage').bounding_box(); inspector=page.locator('.inspector').bounding_box();assert stage['width']>300 and stage['x']+stage['width']<=inspector['x']+1
 # New combined import modal: parsed workbook, optional folder, one revision, no binding reset.
 page.locator('#importWorkbook').click();assert page.locator('#dropWorkbook').is_visible();assert page.locator('#newWB').is_disabled()
 page.locator('#flowWorkbook').set_input_files(str(root/'Cluster Banner Ken 1120.xlsx'));page.wait_for_function('!document.querySelector("#updateWB").disabled');assert '36 組創意' in page.locator('#importDetail').inner_text()
 folder=next(p for p in (root/'assets').rglob('A') if p.is_dir() and 'Q4 FMCG Banner-PMAX' in str(p))
 page.locator('#flowFolder').set_input_files(str(folder));assert '3 張圖片' in page.locator('#importAssetsLabel').inner_text();old_binding=creative()['products'][0]['binding'];click_commit('#updateWB');assert creative()['products'][0]['binding']==old_binding;assert len(state()['extraAssets'])==3;assert all('/A/' in a['path'] for a in state()['extraAssets'])
 page.locator('#paletteOpen').click();page.wait_for_function('document.querySelector("#palSample").textContent.includes("#FFD659")');assert not page.locator('#palBg').count();page.locator('#closeModal').click()
 assert page.evaluate('__fontRequests.length')==3;assert '未載入' in page.locator('#fontStatus').inner_text();page.locator('#fontImport').click();assert page.locator('#fontRetry').is_visible();page.locator('#closeModal').click()
 print('v3.2 DOM: combined workbook/folder import, path retention, single revision, existing binding preservation, sampled Health color, font HTTP failure fallback.',flush=True)
 assert not errors,errors
 page.screenshot(path=str(root/'tests'/'ui-harness-preview.png'))
 print('DOM harness passed: workbook counts, navigation search/collapse, manual matching, HBN panel, length preset, cross-size isolation, undo/redo, visible canvas.')
 b.close()
