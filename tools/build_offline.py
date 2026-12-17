"""Developer-only: regenerate offline package after source edits. End users need no Python."""
from pathlib import Path
import base64, hashlib, json, re
ROOT=Path(__file__).resolve().parents[1]
def read_json(path):return json.loads((ROOT/path).read_text(encoding='utf-8'))
def compact(data):return json.dumps(data,ensure_ascii=True,separators=(',',':'))
DATA=ROOT/'offline-data';BLOBS=DATA/'blobs';BLOBS.mkdir(parents=True,exist_ok=True)
cat=read_json('catalog.json');expected=set()
for a in cat:
    b=(ROOT/a['path']).read_bytes();h=hashlib.sha256(b).hexdigest()
    if h!=a['hash'] or len(b)!=a['bytes']:raise ValueError('Source differs from catalog: '+a['path'])
    expected.add(h+'.js');(BLOBS/(h+'.js')).write_text('globalThis.PMAXOfflineData.receive('+compact(h)+','+compact(base64.b64encode(b).decode('ascii'))+');\n',encoding='utf-8')
# Fallback fonts: the original TTFs in fonts/ (verified against font-hashes.json). Loaded only when the URL source fails.
fonts=[]
for name,h in read_json('font-hashes.json').items():
    f=ROOT/'fonts'/name
    if not f.exists():continue
    b=f.read_bytes()
    if hashlib.sha256(b).hexdigest()!=h:raise ValueError('Font differs from font-hashes.json: '+name)
    weight='700' if 'Bold' in name else '500' if 'Medium' in name else '400'
    expected.add(h+'.js');fonts.append({'name':name,'hash':h,'bytes':len(b),'weight':weight})
    (BLOBS/(h+'.js')).write_text('globalThis.PMAXOfflineData.receive('+compact(h)+','+compact(base64.b64encode(b).decode('ascii'))+');\n',encoding='utf-8')
# Tutorial demo images (small WebP files in assets/教學): shipped as lazy payloads, listed in boot, never in the asset catalog.
tutorial=[]
for f in sorted((ROOT/'assets'/'教學').glob('*.webp')) if (ROOT/'assets'/'教學').exists() else []:
    b=f.read_bytes();h=hashlib.sha256(b).hexdigest();expected.add(h+'.js');tutorial.append({'name':f.name,'hash':h,'bytes':len(b)})
    (BLOBS/(h+'.js')).write_text('globalThis.PMAXOfflineData.receive('+compact(h)+','+compact(base64.b64encode(b).decode('ascii'))+');\n',encoding='utf-8')
tutorial_wb=None
f=ROOT/'assets'/'教學'/'示範工單.xlsx'
if f.exists():
    b=f.read_bytes();h=hashlib.sha256(b).hexdigest();expected.add(h+'.js');tutorial_wb={'name':f.name,'hash':h,'bytes':len(b)}
    (BLOBS/(h+'.js')).write_text('globalThis.PMAXOfflineData.receive('+compact(h)+','+compact(base64.b64encode(b).decode('ascii'))+');\n',encoding='utf-8')
for f in BLOBS.glob('*.js'):
    if f.name not in expected:f.unlink()
boot={'tutorialWorkbook':tutorial_wb,'tutorial':tutorial,'fonts':fonts,'catalog':cat,'fontHashes':read_json('font-hashes.json'),'templates':{s:read_json('templates/PMAX_'+s+'.json') for s in ['1200x1200','1200x628','960x1200','600x400']}}
# v3.3: no work order is embedded; users upload their own or load a save file.
# Each independent source module is scoped in its own IIFE. Imports bind known namespace exports.
(DATA/'boot.js').write_text('globalThis.PMAX_BOOT = '+compact(boot)+';\n',encoding='utf-8')
modules={'offline':'O','hbn-shadow':'HBN','shadow-adapter':'SH','shadow-ui':'SU','core':'C','io':'I','color-policy':'COL','fonts':'F','import-flow':'IM','render':'R','app':'APP'}
output=['/* Generated from src/*.mjs by tools/build_offline.py. Do not edit directly. */','(()=>{\n"use strict";']
for mod,ns in modules.items():
    s=(ROOT/'src'/f'{mod}.mjs').read_text(encoding='utf-8');names=re.findall(r'^export\s+(?:async\s+)?(?:const|function|class)\s+(\w+)',s,re.M)
    def imp(m):
        decl,frommod=m.groups();fromns=modules[frommod]
        if decl.startswith('* as '):
            alias=decl[5:];return '\n' if alias==fromns else f'const {alias}={fromns};\n'
        return f'const {decl}={fromns};\n'
    s=re.sub(r"^import\s+(.*?)\s+from\s+'\./([\w-]+)\.mjs';\s*",imp,s,flags=re.M)
    s=re.sub(r'^export\s+','',s,flags=re.M)
    if re.search(r'^\s*(?:import|export)\s',s,re.M):raise ValueError('Unsupported import/export '+mod)
    output.append(f'const {ns}=(()=>{{\n{s}\nreturn Object.freeze({{{",".join(names)}}});\n}})();')
output.append('})();\n');(ROOT/'app.bundle.js').write_text('\n'.join(output),encoding='utf-8')
print(f'Generated {len(expected)} asset payloads, templates and classic bundle.')
