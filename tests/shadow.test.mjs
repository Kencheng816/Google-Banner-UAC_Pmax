import test from 'node:test';
import assert from 'node:assert/strict';
import {createHbnShadowEngine} from '../src/hbn-shadow.mjs';
import {defaultShadow,shadowSettings,hbnGeometry,hbnOptions,protectionConfig} from '../src/shadow-adapter.mjs';
import {shadowPanel} from '../src/shadow-ui.mjs';
import {solve,DEFAULT_PROFILE,within} from '../src/core.mjs';
import fs from 'node:fs';
const engine=createHbnShadowEngine(1200,1200);
test('HBN designer anchors are exact and unseen hues valid',()=>{assert.equal(engine.calibratedDarken('#ffa200'),'#A03009');assert.equal(engine.calibratedDarken('#d0011b'),'#65000E');assert.match(engine.calibratedDarken('#4285f4'),/^#[a-f\d]{6}$/i);});
test('25/40/60 length presets and direction convention',()=>{assert.deepEqual(Object.values(engine.LENGTH_PRESETS),[.25,.4,.6]);for(const n of [25,40,60])assert.equal(engine.effectiveLengthFraction(hbnOptions({...defaultShadow(true),lengthPercent:n}),{}),n/100);assert.deepEqual(engine.lightDirection(0),{x:-0,y:1});});
test('PMAX center converts to HBN bottom baseline without changing image dimensions',()=>{assert.deepEqual(hbnGeometry({x:330,y:740,w:120,h:200,rotation:15}),{x:330,y:840,w:120,h:200,rotation:15});});
test('legacy manual shadows preserve values; every product has a shadow by default, cast to the upper right',()=>{assert.equal(defaultShadow(false).enabled,true);assert.equal(defaultShadow(true).enabled,true);assert.equal(defaultShadow().lightAngle,-135);const old={enabled:true,angle:90,length:18,blur:12,color:'#102030',opacity:.28};const s=shadowSettings(old,true);assert.equal(s.mode,'card');assert.equal(s.colorMode,'manual');for(const [k,v] of Object.entries(old))assert.equal(s[k],v);});
test('solver preserves shadow locks, identity and original aspect; grades still filename-derived upstream',()=>{const t=JSON.parse(fs.readFileSync(new URL('../templates/PMAX_1200x628.json',import.meta.url)));const products=[{id:'a',slot:'A',grade:'large',meta:{width:200,height:300,silhouette:true}},{id:'b',slot:'B',grade:'small',meta:{width:300,height:300,silhouette:false}}];const s=solve(t,products,DEFAULT_PROFILE);assert(s.ok);assert.equal(s.transforms.a.shadow.mode,'smart');assert.equal(s.transforms.b.shadow.enabled,true);/* box-shaped (no transparent margin) products get a shadow too */s.transforms.a.shadow.lengthPercent=60;s.transforms.a.locks.shadow=true;const next=solve(t,products,{...DEFAULT_PROFILE,medium:.33},s.transforms);assert(next.ok);assert.deepEqual(next.transforms.a.shadow,s.transforms.a.shadow);assert(Math.abs(next.transforms.a.h/next.transforms.a.w-1.5)<1e-9);assert(Object.values(next.transforms).every(x=>within(x,t.layers['P_範圍'])));});
test('protection uses independent text overrides and hides unused date',()=>{const t=JSON.parse(fs.readFileSync(new URL('../templates/PMAX_1200x1200.json',import.meta.url)));const c=protectionConfig(t,{text:{'主標':{x:200,y:100,w:120,h:50}}},false);assert.deepEqual(c.title,{x:140,y:75,width:120,height:50});assert.equal(c.legal,null);assert(protectionConfig(t,{text:{}},true).legal);});
test('shadow UI has direction controls, three presets, manual color and legacy card mode',()=>{const ui=shadowPanel(defaultShadow(true));assert.equal((ui.match(/data-shadow-direction=/g)||[]).length,8);for(const n of [25,40,60])assert(ui.includes(`data-shadow-length="${n}"`));assert(ui.includes('進階成像參數'));assert(shadowPanel({enabled:true,angle:90,length:18,color:'#000000'}).includes('矩形卡片'));});

import {effectiveShadow} from '../src/shadow-adapter.mjs';
test('drawn shadow: hand-set and legacy settings are kept; untouched ones follow the current default',()=>{
 assert.deepEqual(effectiveShadow({shadow:{enabled:false,mode:'smart',lightAngle:0},locks:{}}),defaultShadow());// stored old default, never touched → new default (on, upper right)
 assert.deepEqual(effectiveShadow({}),defaultShadow());assert.deepEqual(effectiveShadow(undefined),defaultShadow());
 const mine=effectiveShadow({shadow:{enabled:false,mode:'smart',lightAngle:0,lengthPercent:60},locks:{shadow:true}});assert.equal(mine.enabled,false);assert.equal(mine.lightAngle,0);assert.equal(mine.lengthPercent,60);
 const legacy=effectiveShadow({shadow:{enabled:true,angle:90,length:18,color:'#102030'},locks:{}});assert.equal(legacy.mode,'card');assert.equal(legacy.color,'#102030');
});
