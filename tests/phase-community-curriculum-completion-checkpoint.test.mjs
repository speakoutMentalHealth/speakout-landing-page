import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,readdir } from 'node:fs/promises';
import { report } from '../docs/curriculum-expansion/audit-pathway-drafts.mjs';
import { COURSE_OUTLINE_ROWS } from '../js/community-course-data.js';
import { getSubjectWeeklyLesson,getIndependentAssessment } from '../js/community-curriculum-model.js';

test('all 54 separate pathway variants are authored without inflating the 219-key outline',async()=>{
 const expected={hausa:12,igbo:12,yoruba:12,'christian-religious-studies':9,'islamic-studies':9};
 assert.equal(COURSE_OUTLINE_ROWS.length,219);
 assert.equal(report.originalCombinedBaselineKeys,21);
 assert.equal(report.baselineKeysWithAllAlternativeDrafts,21);
 assert.equal(report.byTrack.reduce((s,r)=>s+r.authoredCombinations,0),54);
 assert.equal(report.byTrack.reduce((s,r)=>s+r.draftWeeklyUnitTargets,0),1620);
 assert.equal(report.byTrack.reduce((s,r)=>s+r.draftTermPapers,0),162);
 let n=0;
 for(const entry of report.byTrack){
  assert.equal(entry.authoredCombinations,expected[entry.track]);
  const dir=new URL('../docs/curriculum-expansion/pathway-drafts/'+entry.track+'/',import.meta.url);
  for(const filename of (await readdir(dir)).filter(n=>n.endsWith('.tsv'))){
   const lines=(await readFile(new URL(filename,dir),'utf8')).split(/\r?\n/u).filter(s=>s.trim()&&!s.startsWith('#'));
   for(const line of lines){
    const [grade,term,cluster,,,,,,,,guide]=line.split('|');
    assert.match(guide,/^8 marks:/u);
    const slots=[...guide.matchAll(/\s([1-8])(?=,|\.$|$)/gu)].map(m=>Number(m[1]));
    let total=slots.reduce((s,n)=>s+n,0);
    // One authored Hausa question expressly asks for two details, each worth 2.
    if(entry.track==='hausa'&&grade==='SS 2'&&term==='2'&&cluster==='2'){
      assert.match(line,/two distinct text details/u);assert.match(guide,/each detail 2/u);total+=2;
    }
    assert.equal(total,8,entry.track+' '+grade+' '+term+' '+cluster);
    n++;
   }
  }
 }
 assert.equal(n,810);
});
test('every currently linked 30-week course has three independently linked term papers',()=>{
 let complete=0,weeks=0,papers=0;
 for(const [grade,subject] of COURSE_OUTLINE_ROWS){
  let linked=0,independent=0;
  for(let term=1;term<=3;term++){
   for(let week=1;week<=10;week++)if(getSubjectWeeklyLesson(grade,subject,term,week))linked++;
   const paper=getIndependentAssessment(grade,subject,term);
   if(paper){assert.equal(paper.questions.length,5);independent++;}
  }
  assert([0,30].includes(linked),grade+' '+subject+' partial runtime coverage');
  if(linked===30){assert.equal(independent,3,grade+' '+subject);complete++;}
  else assert.equal(independent,0);
  weeks+=linked;papers+=independent;
 }
 assert(complete>=198);
 assert.equal(weeks,complete*30);
 assert.equal(papers,complete*3);
});
