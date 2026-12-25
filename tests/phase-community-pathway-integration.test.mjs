import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPathwayModules} from '../docs/curriculum-expansion/build-pathway-modules.mjs';
import {PATHWAY_DATA} from '../js/community-course-pathway-data.js';
import {LESSONS,COURSE_PLANS,PATHWAY_COURSE_PLANS,PATHWAY_WEEKLY_UNITS,getSubjectPathways,getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,getAssessmentDraft,getSubjectReview,getSubjectTerm,getLesson,filterLessons,countSubject} from '../js/community-curriculum-model.js';
import {PLAN_INDEX,LESSON_SLOT} from '../js/community-study-progress-model.js';

test('deterministic separate runtime registry matches all 18 source batches',async()=>{
 assert.equal((await buildPathwayModules({check:true})).length,19);
 assert.equal(PATHWAY_DATA.length,5);assert.equal(PATHWAY_COURSE_PLANS.length,162);
 assert.equal(PATHWAY_WEEKLY_UNITS.length,1620);assert.equal(COURSE_PLANS.length,657);
 assert.equal(new Set(LESSONS.map(x=>x.id)).size,LESSONS.length);
 assert.equal(PATHWAY_DATA.reduce((n,p)=>n+p.concepts.length,0),810);
});
test('each track has exact independent weeks, review, practice and marking; no implicit selection or cross-track results',()=>{
 const questions=new Set(), concepts=new Set(), explanations=new Set();
 for(const p of PATHWAY_COURSE_PLANS){
  const {grade,subject,term,pathway}=p;
  assert.equal(getSubjectPlan(grade,subject,term,pathway),p);
  assert.ok(getSubjectPathways(grade,subject).some(c=>c.id===pathway));
  assert.equal(getSubjectPlan(grade,subject,term,'invalid'),undefined);
  assert.equal(getIndependentAssessment(grade,subject,term,'invalid'),null);
  assert.equal(getIndependentAssessment(grade,subject,term),null);
  assert.equal(getSubjectWeeklyLesson(grade,subject,term,1),undefined);
  assert.equal(getAssessmentDraft(grade,subject,term),null);
  assert.equal(getSubjectReview(grade,subject,term).length,0);
  const items=getSubjectTerm(grade,subject,term,pathway);
  assert.equal(items.length,10);
  assert.equal(countSubject(grade,subject,pathway),30);
  assert.deepEqual(filterLessons({grade,subject,term,pathway}),items);
  assert.ok(filterLessons({grade}).every(x=>!x.pathway));
  assert.equal(filterLessons({grade,subject:'Mathematics',term,pathway}).length,0);
  const review=getSubjectReview(grade,subject,term,pathway),paper=getIndependentAssessment(grade,subject,term,pathway);
  assert.equal(review.length,10);assert.equal(paper.questions.length,5);
  assert.equal(paper.totalMarks,40);assert.equal(paper.reviewStatus,'educator-review-pending');
  assert.equal(getAssessmentDraft(grade,subject,term,pathway).questions.length,10);
  for(const w of p.weeks){
   const u=getSubjectWeeklyLesson(grade,subject,term,w.week,pathway);
   assert.equal(u.id,w.lessonId);assert.equal(u.pathway,pathway);assert.equal(getLesson(u.id),u);
   assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.alignment,'subject-framework-only');
   assert.ok(u.explanation.length>=100&&u.teacherNote.length>=80&&u.objective.length>=20);
   assert.equal(LESSON_SLOT.has(u.id),false);assert.equal(review[w.week-1].id,u.id);
   if(w.week%2){assert.ok(!concepts.has(u.conceptId));concepts.add(u.conceptId);assert.ok(!explanations.has(u.explanation));explanations.add(u.explanation);}
   else{const prior=getLesson(u.relatedLesson);assert.equal(prior.pathway,pathway);assert.equal(prior.conceptId,u.conceptId);assert.notEqual(prior.practice,u.practice);assert.notEqual(prior.answer,u.answer);}
  }
  for(const q of paper.questions){
   assert.equal(q.pathway,pathway);assert.equal(q.marks,8);assert.match(q.answer,/^8 marks:/);
   assert.equal(q.id,getSubjectWeeklyLesson(grade,subject,term,q.week,pathway).id);
   assert.ok(!review.some(r=>r.question===q.question));assert.ok(!questions.has(q.question));questions.add(q.question);
  }
 }
 assert.equal(questions.size,810);assert.equal(concepts.size,810);assert.equal(explanations.size,810);
 assert.equal(PLAN_INDEX.size,702);
});
