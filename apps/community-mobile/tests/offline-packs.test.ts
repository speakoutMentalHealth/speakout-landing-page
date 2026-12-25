import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {OFFLINE_PACKS,OFFLINE_STAGES,offlinePack,offlineStages,filterOfflinePacks,isAnswerGuide} from '../src/offline-packs.ts';
import {parseDepartmentLink} from '../src/community.ts';

test('bundled native pack text and safeguards match all eight original public browser sources byte-for-byte through deterministic extraction',()=>{
 const generator=fileURLToPath(new URL('../scripts/generate-offline-packs.mjs',import.meta.url));
 assert.match(execFileSync(process.execPath,[generator,'--check'],{encoding:'utf8'}),/46 exact rendered variants across 8 source pages/);
 assert.equal(OFFLINE_PACKS.length,46);
 assert.equal(new Set(OFFLINE_PACKS.map(p=>p.id)).size,46);
 assert.equal(new Set(OFFLINE_PACKS.map(p=>p.source)).size,8);
 for(const pack of OFFLINE_PACKS){
  assert.equal(pack.reviewStatus,'unreviewed');
  assert.match(pack.sourceSha256,/^[a-f0-9]{64}$/);
  assert.ok(pack.notice&&pack.intro&&pack.title);
  assert.ok(OFFLINE_STAGES.includes(pack.stage));
  assert.ok(pack.sections.length>=3);
  for(const section of pack.sections)for(const block of section.blocks){
   assert.ok(['paragraph','list'].includes(block.kind));
   assert.ok(block.items.length>0&&block.items.every(i=>typeof i==='string'&&i.trim()===i&&i.length>0&&!/<\/?[a-z][^>]*>/i.test(i)));
  }
 }
 assert.equal(OFFLINE_PACKS.filter(p=>p.sections.some(isAnswerGuide)).length,45);
 assert.match(offlinePack('early-years-counting')!.notice,/Adult supervision required/);
 assert.match(offlinePack('primary-science-home-learning-packs-1')!.notice,/Do not taste unknown materials, handle electricity/);
 assert.match(offlinePack('secondary-science-home-learning-packs-ss-1')!.notice,/No laboratory chemicals, electrical experiments/);
 const math=offlinePack('primary-home-learning-packs-1-math')!;
 assert.equal(math.sections.find(isAnswerGuide)?.blocks[0].items.join(','),'8,9,13');
 assert.equal(math.sections.find(s=>s.title==='Weekly teaching plan')?.blocks[0].items.length,5);
});
test('offline search supports stage, class, title and topic with explicit guardian scope',()=>{
 assert.equal(filterOfflinePacks('','All').length,46);
 assert.equal(filterOfflinePacks('Mathematics').length,12);
 assert.equal(filterOfflinePacks('quadratic').length,1);
 assert.equal(filterOfflinePacks('  QUADRATIC  expressions ').length,1);
 assert.equal(filterOfflinePacks('no-such-topic-123').length,0);
 assert.equal(filterOfflinePacks('','Nursery').length,1);
 assert.deepEqual(offlineStages(true),['Nursery','Primary 1–3']);
 assert.equal(filterOfflinePacks('','All',true).length,13);
 assert.equal(filterOfflinePacks('','SS 1–3',true).length,0);
 assert.equal(filterOfflinePacks('quadratic','All',true).length,0);
 for(const pack of OFFLINE_PACKS)assert.equal(!!offlinePack(pack.id,true),['Nursery','Primary 1–3'].includes(pack.stage));
 assert.equal(offlinePack('constructor'),undefined);
});
test('offline reader deep links allow only published public draft IDs and never bypass guardian department constraints',()=>{
 for(const pack of OFFLINE_PACKS){
  for(const department of ['academy','library','children','wellbeing','admin']){
   const allowed=['academy','library'].includes(department)||(department==='children'&&!!offlinePack(pack.id,true));
   const url='speakout-community-dev://department/'+department+'/activity/learning-catalog/pack/'+pack.id;
   assert.deepEqual(parseDepartmentLink(url),allowed?{tab:'explore',department,activity:'learning-catalog',pack:pack.id}:null);
  }
 }
 const base='speakout-community-dev://department/academy/activity/learning-catalog/pack/';
 for(const bad of ['unknown','early-years-counting?token=secret','early-years-counting#test','early-years-counting/','%65arly-years-counting','../early-years-counting','__proto__','https://example.com']){
  assert.equal(parseDepartmentLink(base+bad),null);
 }
});
