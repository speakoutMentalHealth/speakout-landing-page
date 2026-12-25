import assert from 'node:assert/strict';
import {COURSE_OUTLINE_ROWS,COURSE_CONCEPT_ROWS} from '../../js/community-course-data.js';
import {EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS} from '../../js/community-course-expansion-data.js';
import {PATHWAY_DATA} from '../../js/community-course-pathway-data.js';
import {getSubjectPathways,getSubjectWeeklyLesson,getIndependentAssessment,PATHWAY_WEEKLY_UNITS,PATHWAY_COURSE_PLANS,SUBJECT_WEEKLY_UNITS,LESSONS} from '../../js/community-curriculum-model.js';

const all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
const key=r=>r.slice(0,4).join('|');
assert.equal(new Set(all.map(key)).size,all.length,'Duplicate teaching cluster');
assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length,'Duplicate assessment cluster');
const rows=new Map(all.map(r=>[key(r),r]));
const pathwayRows=new Map();
for(const entry of PATHWAY_DATA){
 assert(!pathwayRows.has(entry.id),'Duplicate track');
 assert.equal(new Set(entry.concepts.map(key)).size,entry.concepts.length,'Duplicate pathway teaching cluster');
 assert.equal(new Set(entry.assessments.map(key)).size,entry.assessments.length,'Duplicate pathway assessment cluster');
 pathwayRows.set(entry.id,new Map(entry.concepts.map(r=>[key(r),r])));
}
const expectedTracks={
 'One Nigerian language':['hausa','igbo','yoruba'],
 'Christian Religious Studies or Islamic Studies (as applicable)':['christian-religious-studies','islamic-studies']
};
const complete=[],partial=[],missing=[],trackCoverage={};
let weekly=0,papers=0,actualWeekly=0,actualPapers=0,combinedKeys=0,completeCombinedKeys=0;
function verifySelection(grade,subject,pathway,terms){
 let clusters=0,linkedWeeks=0,independentPapers=0;
 const source=pathway?pathwayRows.get(pathway):rows;
 for(let t=1;t<=3;t++){
  assert.equal(terms[t-1].length,5);
  for(let c=1;c<=5;c++){
   const r=source?.get(key([grade,subject,t,c]));
   if(r){
    assert(r.slice(4,10).every(s=>typeof s==='string'&&s.trim()),'Empty authored content');
    clusters++;
   }
  }
  for(let w=1;w<=10;w++){
   const unit=getSubjectWeeklyLesson(grade,subject,t,w,pathway);
   if(unit){assert.equal(unit.pathway||null,pathway);assert.equal(unit.subject,subject);assert.equal(unit.grade,grade);assert.equal(unit.week,w);linkedWeeks++;}
  }
  const paper=getIndependentAssessment(grade,subject,t,pathway);
  if(paper){
   assert.equal(paper.questions.length,5);
   assert.equal(paper.pathway||null,pathway);
   for(const q of paper.questions)assert.equal(q.id,getSubjectWeeklyLesson(grade,subject,t,q.week,pathway)?.id,'Independent paper linked to wrong lesson');
   independentPapers++;
  }
 }
 actualWeekly+=linkedWeeks;actualPapers+=independentPapers;
 return {clusters,linkedWeeks,independentPapers};
}
for(const [grade,subject,...terms] of COURSE_OUTLINE_ROWS){
 const required=Object.hasOwn(expectedTracks,subject)?expectedTracks[subject]:[];
 assert.deepEqual(getSubjectPathways(grade,subject).map(x=>x.id),required,'Missing or unexpected choice '+grade+' '+subject);
 const alternatives=required.length?required:[null];
 if(required.length)combinedKeys++;
 const results=alternatives.map(pathway=>{
  const r=verifySelection(grade,subject,pathway,terms);
  if(pathway){const totals=trackCoverage[pathway]??={combinations:0,complete:0,linkedWeeklyUnits:0,independentTermPapers:0};totals.combinations++;totals.complete+=Number(r.clusters===15&&r.linkedWeeks===30&&r.independentPapers===3);totals.linkedWeeklyUnits+=r.linkedWeeks;totals.independentTermPapers+=r.independentPapers;}
  return r;
 });
 // An alternative counts toward its original key only when EVERY required track
 // supplies the material. Never aggregate the variants into the baseline denominator.
 const clusters=Math.min(...results.map(r=>r.clusters)),linkedWeeks=Math.min(...results.map(r=>r.linkedWeeks)),independentPapers=Math.min(...results.map(r=>r.independentPapers));
 weekly+=linkedWeeks;papers+=independentPapers;
 const entry={grade,subject,clusters,linkedWeeks,independentPapers};
 if(required.length&&clusters===15&&linkedWeeks===30&&independentPapers===3)completeCombinedKeys++;
 (clusters===15&&linkedWeeks===30?complete:results.some(r=>r.clusters||r.linkedWeeks)?partial:missing).push(entry);
}
assert.equal(complete.length+partial.length+missing.length,COURSE_OUTLINE_ROWS.length);
assert.equal(actualWeekly,SUBJECT_WEEKLY_UNITS.length+PATHWAY_WEEKLY_UNITS.length);
assert.equal(new Set(LESSONS.map(x=>x.id)).size,LESSONS.length,'Duplicate lesson ID');
assert.equal(PATHWAY_COURSE_PLANS.length,Object.values(trackCoverage).reduce((n,x)=>n+x.combinations*3,0));
const bySubject={};
for(const row of [...partial,...missing]) (bySubject[row.subject]??=[]).push(row.grade);
const report={definitions:{complete:'15 authored clusters, 30 linked weekly units per required pathway (all alternatives must pass); independent assessment coverage separate. Baseline remains 219; physical variants are reported separately.',review:'All linked lessons are educator-review-pending, not official curriculum alignment.'},total:COURSE_OUTLINE_ROWS.length,complete:complete.length,partial:partial.length,missing:missing.length,remaining:partial.length+missing.length,linkedWeeklyUnits:weekly,totalPlannedWeeklyUnits:COURSE_OUTLINE_ROWS.length*30,independentTermPapers:papers,totalPlannedTermPapers:COURSE_OUTLINE_ROWS.length*3,combinedKeys,completeCombinedKeys,physicalLinkedWeeklyUnits:actualWeekly,physicalIndependentTermPapers:actualPapers,trackCoverage,remainingBySubject:bySubject,partialDetails:partial,completeWithoutThreePapers:complete.filter(x=>x.independentPapers!==3)};
console.log(JSON.stringify(report,null,2));
