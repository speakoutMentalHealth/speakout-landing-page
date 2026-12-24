import assert from 'node:assert/strict';
import { COURSE_OUTLINE_ROWS,COURSE_CONCEPT_ROWS } from '../../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from '../../js/community-course-expansion-data.js';
import { getSubjectWeeklyLesson,getIndependentAssessment } from '../../js/community-curriculum-model.js';

const all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
const key=r=>r.slice(0,4).join('|');
assert.equal(new Set(all.map(key)).size,all.length,'Duplicate teaching cluster');
assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length,'Duplicate assessment cluster');
const rows=new Map(all.map(r=>[key(r),r]));
const complete=[],partial=[],missing=[];
let weekly=0,papers=0;
for(const [grade,subject,...terms] of COURSE_OUTLINE_ROWS){
 let clusters=0,linkedWeeks=0,independentPapers=0;
 for(let t=1;t<=3;t++){
  assert.equal(terms[t-1].length,5);
  for(let c=1;c<=5;c++){
   const r=rows.get(key([grade,subject,t,c]));
   if(r){
    assert(r.slice(4,10).every(s=>typeof s==='string'&&s.trim()),'Empty authored content');
    clusters++;
   }
  }
  for(let w=1;w<=10;w++)if(getSubjectWeeklyLesson(grade,subject,t,w))linkedWeeks++;
  const paper=getIndependentAssessment(grade,subject,t);
  if(paper){assert.equal(paper.questions.length,5);independentPapers++;}
 }
 weekly+=linkedWeeks;papers+=independentPapers;
 const entry={grade,subject,clusters,linkedWeeks,independentPapers};
 (clusters===15&&linkedWeeks===30?complete:clusters||linkedWeeks?partial:missing).push(entry);
}
assert.equal(complete.length+partial.length+missing.length,COURSE_OUTLINE_ROWS.length);
const bySubject={};
for(const row of [...partial,...missing]) (bySubject[row.subject]??=[]).push(row.grade);
const report={definitions:{complete:'15 authored clusters, 30 linked weekly units; independent assessment completeness reported separately',review:'All linked lessons are educator-review-pending, not official curriculum alignment.'},total:COURSE_OUTLINE_ROWS.length,complete:complete.length,partial:partial.length,missing:missing.length,remaining:partial.length+missing.length,linkedWeeklyUnits:weekly,totalPlannedWeeklyUnits:COURSE_OUTLINE_ROWS.length*30,independentTermPapers:papers,totalPlannedTermPapers:COURSE_OUTLINE_ROWS.length*3,remainingBySubject:bySubject,partialDetails:partial,completeWithoutThreePapers:complete.filter(x=>x.independentPapers!==3)};
console.log(JSON.stringify(report,null,2));
