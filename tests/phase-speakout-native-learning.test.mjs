import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
import * as native from '../apps/community-mobile/src/learning-public.ts';
import {BROWSER_SERVICES} from '../apps/community-mobile/src/department-workspaces.ts';
import * as study from '../js/guided-study-model.js';
import * as labs from '../js/virtual-labs-model.js';
import {planCommunity} from '../js/community-planner-model.js';
const json=JSON.parse(readFileSync(new URL('../data/home-learning-catalog.json',import.meta.url),'utf8'));
test('native supplementary examples and all answers preserve the existing public web examples',()=>{
 assert.deepEqual(native.LESSONS,study.LESSONS.map(({link,...x})=>x));
 assert.deepEqual(native.LABS,labs.LABS.map(({topic,...x})=>x));
 for(const l of study.LESSONS)for(let i=0;i<l.choices.length;i++)assert.deepEqual(native.practice(l.id,i),study.practice(l.id,i));
 for(const l of labs.LABS)for(let i=0;i<l.choices.length;i++)assert.deepEqual(native.checkUnderstanding(l.id,i),labs.checkUnderstanding(l.id,i));
});
test('native interactive laboratory and session-planning formulas match their web counterparts',()=>{
 for(let p=2;p<=12;p++)for(let s=0;s<=p;s++)assert.deepEqual(native.fractionModel(p,s),labs.fractionModel(p,s));
 for(const a of [1,3,10])for(const b of [1,3,5])for(const c of [1,5,10])for(const d of [1,4,5])assert.deepEqual(native.balanceModel(a,b,c,d),labs.balanceModel(a,b,c,d));
 for(const v of [1,6,12])for(const r of [1,3,12])for(const c of [true,false])assert.deepEqual(native.circuitModel(v,r,c),labs.circuitModel(v,r,c));
 for(const g of ['AND','OR','XOR','NOT'])for(const a of [0,1])for(const b of [0,1])assert.deepEqual(native.logicModel(g,a,b),labs.logicModel(g,a,b));
 for(const groups of [1,6,12])for(const minutes of [60,180,480])assert.deepEqual(native.planCommunity({...native.DEFAULT_PLAN,groups,minutes}),planCommunity({...native.DEFAULT_PLAN,groups,minutes}));
});
test('native resource index retains real source IDs, URLs and review state; same-origin service paths exist',()=>{
 assert.deepEqual(native.RESOURCE_INDEX,json.resources.filter(x=>x.review_status==='unreviewed').map(({id,level,subject,topic,resource_url,review_status})=>({id,level,subject,topic,resource_url,review_status})));
 for(const r of native.RESOURCE_INDEX)assert.ok(existsSync(new URL('../'+r.resource_url,import.meta.url)),r.resource_url);
 for(const {url} of Object.values(BROWSER_SERVICES)){const loc=new URL(url);if(loc.hostname==='speakoutmentalhealth.org')assert.ok(existsSync(new URL('..'+loc.pathname,import.meta.url)),loc.pathname);}
});

test('native offline reader is generated from the same eight public browser-cache learning pages',async()=>{
 const {execFileSync}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 const {OFFLINE_PACKS}=await import('../apps/community-mobile/src/offline-packs.ts');
 const generator=fileURLToPath(new URL('../apps/community-mobile/scripts/generate-offline-packs.mjs',import.meta.url));
 assert.match(execFileSync(process.execPath,[generator,'--check'],{encoding:'utf8'}),/46 exact rendered variants across 8 source pages/);
 const browser=readFileSync(new URL('../community-offline.html',import.meta.url),'utf8');
 const serviceWorker=readFileSync(new URL('../community-sw.js',import.meta.url),'utf8');
 for(const path of new Set(OFFLINE_PACKS.map(p=>p.source))){
  assert.ok(browser.includes('href="'+path+'"'),path+' absent from public browser learning hub');
  assert.ok(serviceWorker.includes("'"+path+"'"),path+' absent from the web public cache');
 }
});

test('public browser presentation and native reader have identical learning IDs, content, filtering and notices',async()=>{
 const {PACKS,searchPacks,isAnswerGuide:browserGuide}=await import('../js/community-access.js');
 const {OFFLINE_PACKS,filterOfflinePacks,isAnswerGuide}=await import('../apps/community-mobile/src/offline-packs.ts');
 assert.equal(PACKS.length,46);
 for(const native of OFFLINE_PACKS){
  const web=PACKS.find(p=>p.id===native.id);assert.ok(web);
  for(const key of ['id','stage','className','subject','title','sections','notice','source','reviewStatus'])assert.deepEqual(web[key],native[key]);
  assert.deepEqual(web.sections.filter(browserGuide),native.sections.filter(isAnswerGuide));
 }
 for(const query of ['','Mathematics','quADRatic','Primary 3','safe observation','not found'])for(const stage of ['All','Nursery','Primary 1–3','Primary 4–6','JSS 1–3','SS 1–3'])assert.deepEqual(searchPacks(query,stage).map(p=>p.id),filterOfflinePacks(query,stage).map(p=>p.id));
 const html=readFileSync(new URL('../community-access.html',import.meta.url),'utf8');
 const client=readFileSync(new URL('../js/community-access.js',import.meta.url),'utf8');
 assert.doesNotMatch(html,/<script[^>]*(?:account|firebase)|type="password"|data-account-slot/);
 assert.doesNotMatch(client,/(?:fetch|localStorage|sessionStorage|indexedDB|XMLHttpRequest|innerHTML)/);
 assert.match(html,/does not sign you out/);assert.match(html,/connect-src 'none'/);assert.match(html,/form-action 'none'/);
});
