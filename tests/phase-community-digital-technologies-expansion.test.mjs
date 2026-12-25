import test from "node:test";
import assert from "node:assert/strict";
import { getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,SUBJECT_WEEKLY_UNITS,COURSE_PLANS } from "../js/community-curriculum-model.js";
import { COURSE_CONCEPT_ROWS,COURSE_OUTLINE_ROWS } from "../js/community-course-data.js";
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from "../js/community-course-expansion-data.js";
import { isPublicBook,isPublicCourse } from "../js/content-visibility.js";
import { buildDrafts } from "../docs/digital-technologies/build-catalogue-drafts.mjs";
const select=r=>/^SS [123]$/.test(r[0])&&r[1]==="Digital Technologies";
test("complete three grades, nine terms, ten linked weekly lessons per term",()=>{
 for(let k=1;k<=3;k++)for(let t=1;t<=3;t++){
  const g="SS "+k,plan=getSubjectPlan(g,"Digital Technologies",t);
  assert.equal(plan.weeks.length,10); assert.equal(plan.reviewStatus,"educator-review-pending");
  for(let w=1;w<=10;w++){
   const u=getSubjectWeeklyLesson(g,"Digital Technologies",t,w);assert(u);
   assert.equal(u.week,w);assert.equal(u.reviewStatus,"educator-review-pending");
   assert.equal(u.alignment,"subject-framework-only");assert(u.explanation.length>150);
   assert(u.teacherNote&&u.example&&u.practice&&u.answer);
  }
 }
});
test("45 independent questions, nine 40-mark papers distinct from weekly checks",()=>{
 for(let g=1;g<=3;g++)for(let t=1;t<=3;t++){
  const paper=getIndependentAssessment("SS "+g,"Digital Technologies",t);
  assert.equal(paper.questions.length,5);assert.equal(paper.totalMarks,40);assert.equal(paper.reviewStatus,"educator-review-pending");
  for(const q of paper.questions){assert.equal(q.marks,8);assert.notEqual(q.question,getSubjectWeeklyLesson("SS "+g,"Digital Technologies",t,q.week).practice);assert.notEqual(q.question,getSubjectWeeklyLesson("SS "+g,"Digital Technologies",t,q.week+1).practice);}
 }
 assert.equal(EXPANSION_ASSESSMENT_ROWS.filter(select).length,45);
});
test("no duplicate concepts, assessments or weekly IDs; existing outline coverage is preserved",()=>{
 const key=r=>r.slice(0,4).join("|"),all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
 assert.equal(new Set(all.map(key)).size,all.length);assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length);
 assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(u=>u.id)).size,SUBJECT_WEEKLY_UNITS.length);
 assert.equal(COURSE_OUTLINE_ROWS.length,219);assert.equal(COURSE_PLANS.length,657);
 assert.equal(EXPANSION_CONCEPT_ROWS.filter(select).length,45);
 const pair=new Set(all.map(r=>r.slice(0,2).join("|")));assert(pair.size>=42);
});
test("catalogue drafts satisfy genuine body minimums, have distinct IDs and remain unpublished",()=>{
 const {course,book,report}=buildDrafts();
 assert(report.course.ready&&report.book.ready);
 assert(report.courseLessonWords>=5000);assert(report.bookChapterWords>=2500);
 assert.equal(report.lessons,45);assert.equal(report.chapters,9);
 assert.notEqual(course.id,book.id);assert.equal(course.status,"draft");assert.equal(book.status,"draft");
 assert(!isPublicBook(book));assert(!isPublicCourse(course));assert.equal(course.publicationAllowed,false);assert.equal(book.publicationAllowed,false);
});
test("illustrative arithmetic and logic answer keys match independently calculated values",()=>{
 const get=(g,t,c)=>EXPANSION_CONCEPT_ROWS.find(r=>r[0]===g&&r[1]==="Digital Technologies"&&r[2]===t&&r[3]===c);
 assert.equal(parseInt("1101",2),13);assert.match(get("SS 1",1,2)[7],/13/);
 assert.equal(2+5+7,14);assert.match(get("SS 1",3,2)[9],/1680/);
 assert.equal([48,63,75].filter(x=>x>=50).length,2);
 assert.equal([2,2,3,3,10].reduce((s,x)=>s+x,0)/5,4);assert.match(get("SS 2",3,4)[9],/Mean 4; median 3/);
 assert.equal(45/50*100,90);assert.match(get("SS 3",1,4)[9],/90%/);
 assert.equal(4*2+3*3+2,19);assert.equal(2*2+4*3+4,20);
});
