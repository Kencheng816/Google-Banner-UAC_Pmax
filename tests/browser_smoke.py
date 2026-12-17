"""Run only in a browser environment permitting local navigation.
Double-click mode by default. Use PMAX_TEST_URL for an HTTPS deployment.
Set PMAX_ORIGINAL_ZIP to your original asset ZIP for verified fonts.
The browser context is disposable. Palette and bindings are test-only.
"""
from pathlib import Path
import os, zipfile, io, json
from playwright.sync_api import sync_playwright
BASE=os.environ.get('PMAX_TEST_URL',(Path(__file__).resolve().parents[1]/'index.html').as_uri())
with sync_playwright() as p:
    options={'headless':True}
    if os.environ.get('CHROMIUM_PATH'):options['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**options)
    page=browser.new_page(viewport={'width':1366,'height':768},accept_downloads=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE);page.wait_for_function('window.__PMAX_TEST__')
    state=lambda:page.evaluate('window.__PMAX_TEST__.state')
    assert len(state()['creatives'])==36
    assert sum(len(c['products']) for c in state()['creatives'])==104
    assert page.locator('.candidate').count()==3
    if not page.evaluate('window.__PMAX_TEST__.fontsReady'):
        original=os.environ.get('PMAX_ORIGINAL_ZIP')
        if not original: raise RuntimeError('Set PMAX_ORIGINAL_ZIP for user-owned original fonts')
        page.locator('#fontFile').set_input_files(original)
        page.wait_for_function('window.__PMAX_TEST__.fontsReady',timeout=60000)
    # Test-only mapping with exact names, not an automatic production mapping.
    for i,needle in enumerate(['燕窩酸.jpg','亞尼活力','大醫生技']):
        page.locator('.productrow').nth(i).click()
        page.locator('.candidate').filter(has_text=needle).first.click()
    page.locator('#confirmBindings').click()
    page.wait_for_function('window.__PMAX_TEST__.state.revision>=1')
    page.locator('#canvasHost canvas').wait_for()
    c=next(c for c in state()['creatives'] if c['id']=='FMCG/5_Health/PMAX_1')
    assert all(p['binding'] for p in c['products'])
    old=c['variants']['1200x628']['transforms']
    rev=state()['revision'];page.locator('#tw').fill('220');page.locator('#tw').press('Tab')
    page.wait_for_function('r=>window.__PMAX_TEST__.state.revision>r',arg=rev)
    c=next(c for c in state()['creatives'] if c['id']=='FMCG/5_Health/PMAX_1')
    assert c['variants']['1200x628']['transforms']==old
    page.locator('#undo').click();page.wait_for_timeout(300)
    page.locator('#paletteOpen').click()
    # Synthetic test-only palette, never approved for production.
    for id,color in [('palMain','#516379'),('palSub','#366093')]:page.locator('#'+id).fill(color)
    page.locator('#savePalette').click();page.wait_for_timeout(400)
    page.locator('#export').click()
    with page.expect_download(timeout=60000) as d:page.locator('#groupExport').click()
    file=Path(d.value.path());z=zipfile.ZipFile(file);report=json.loads(z.read('export-report.json'))
    assert len(report)==4
    for r in report:
        if r['status']=='OK':assert r['bytes']<200000
    assert all(r['status']=='OK' for r in report),report
    assert not errors,errors
    page.locator('#closeModal').click()
    page.screenshot(path=str(Path(__file__).parent/'browser-editor.png'))
    print('Browser smoke passed: import, binding, preview, isolation, undo and four-size JPG export')
    browser.close()
