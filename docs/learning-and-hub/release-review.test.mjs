import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {makePacket,reviewRecord,reviewerSheet,readingCopy} from './release-review.mjs';
const {payloads,manifest}=await makePacket();
const current=JSON.parse(await readFile(new URL('release-review-manifest.json',import.meta.url)));
test('six unique exact frozen candidates, pinned substantive words, all withheld',()=>{
 assert.deepEqual(manifest,current);assert.equal(manifest.candidates.length,6);
 assert.deepEqual(manifest.candidates.map(r=>r.substantiveWords),[5971,7848,5641,8619,3042,5977]);
 assert.deepEqual(manifest.candidates.map(r=>r.units),[9,45,9,45,6,10]);
 for(const r of manifest.candidates){
  assert.equal(r.publicationAllowed,false);assert.equal(r.reviewDecision,null);assert.equal(r.releaseEvidence,null);
  assert.equal(createHash('sha256').update(payloads.find(p=>p.id===r.id).bytes).digest('hex'),r.artifactSha256);
 }
});
test('mutated publication, approval, version, markup or duplicated/incomplete lesson is refused',()=>{
 const r=manifest.candidates[0],p=payloads[0],source=p.bytes;
 const spec=[r.id,r.kind,r.source,r.units,r.audience,r.requiredReviews];
 for(const fn of [x=>x.status='active',x=>x.publicationAllowed=true,x=>x.reviewStatus='approved',x=>x.contentVersion='2.0',x=>x.readOnline=true,x=>x.chapters[0].content+='<img src=x onerror=alert(1)>',x=>x.chapters[0].content='',x=>x.chapters[1].content=x.chapters[0].content]){
  const item=JSON.parse(p.bytes.toString('utf8'));fn(item);assert.throws(()=>reviewRecord(item,spec,Buffer.from(JSON.stringify(item)),source));
 }
});
test('reviewer sheet and reading copies carry exact artifact digest and preserve full learning and assessment content',()=>{
 const checklist=reviewerSheet(manifest);assert.match(checklist,/NOT AUTHORIZATION FOR PUBLICATION/);
 for(const r of manifest.candidates){
  const item=JSON.parse(payloads.find(p=>p.id===r.id).bytes.toString('utf8'));
  const copy=readingCopy(item,r);assert.match(copy,/DRAFT — INDEPENDENT REVIEW REQUIRED/);
  assert.ok(checklist.includes(r.artifactSha256));assert.ok(copy.includes(r.artifactSha256));
  for(const unit of r.kind==='book'?item.chapters:item.modules.flatMap(m=>m.lessons))assert.ok(copy.includes(unit.title));
  if(r.kind==='course'&&item.finalAssessment.questions)for(const q of item.finalAssessment.questions)assert.ok(copy.includes(q.answer));
 }
});
