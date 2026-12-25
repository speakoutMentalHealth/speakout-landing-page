import test from "node:test";
import assert from "node:assert/strict";
import { getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,SUBJECT_WEEKLY_UNITS,COURSE_PLANS } from "../js/community-curriculum-model.js";
import { COURSE_CONCEPT_ROWS,COURSE_OUTLINE_ROWS } from "../js/community-course-data.js";
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from "../js/community-course-expansion-data.js";
import { isPublicBook,isPublicCourse } from "../js/content-visibility.js";
import { buildDrafts } from "../docs/pre-vocational/build-catalogue-drafts.mjs";
const select=r=>/^Primary [456]$/.test(r[0])&&r[1]==="Pre-vocational Studies";
test("complete three grades, nine terms, ten linked weekly lessons per term",()=>{
 for(let k=4;k<=6;k++)for(let t=1;t<=3;t++){
  const g="Primary "+k,plan=getSubjectPlan(g,"Pre-vocational Studies",t);
  assert.equal(plan.weeks.length,10); assert.equal(plan.reviewStatus,"educator-review-pending");
  for(let w=1;w<=10;w++){
   const u=getSubjectWeeklyLesson(g,"Pre-vocational Studies",t,w);assert(u);
   assert.equal(u.week,w);assert.equal(u.reviewStatus,"educator-review-pending");
   assert.equal(u.alignment,"subject-framework-only");assert(u.explanation.length>150);
   assert(u.teacherNote&&u.example&&u.practice&&u.answer);
  }
 }
});
test("45 independent questions, nine 25-mark papers distinct from weekly checks",()=>{
 for(let g=4;g<=6;g++)for(let t=1;t<=3;t++){
  const paper=getIndependentAssessment("Primary "+g,"Pre-vocational Studies",t);
  assert.equal(paper.questions.length,5);assert.equal(paper.totalMarks,25);assert.equal(paper.reviewStatus,"educator-review-pending");
  for(const q of paper.questions){assert.equal(q.marks,5);assert.notEqual(q.question,getSubjectWeeklyLesson("Primary "+g,"Pre-vocational Studies",t,q.week).practice);assert.notEqual(q.question,getSubjectWeeklyLesson("Primary "+g,"Pre-vocational Studies",t,q.week+1).practice);}
 }
 assert.equal(EXPANSION_ASSESSMENT_ROWS.filter(select).length,45);
});
test("no duplicate concepts, assessments or weekly IDs; existing outline coverage is preserved",()=>{
 const key=r=>r.slice(0,4).join("|"),all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
 assert.equal(new Set(all.map(key)).size,all.length);assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length);
 assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(u=>u.id)).size,SUBJECT_WEEKLY_UNITS.length);
 assert.equal(COURSE_OUTLINE_ROWS.length,219);assert.equal(COURSE_PLANS.length,657);
 assert.equal(EXPANSION_CONCEPT_ROWS.filter(select).length,45);
 const pair=new Set(all.map(r=>r.slice(0,2).join("|")));assert(pair.size>=45);
});
test("catalogue drafts satisfy genuine body minimums, have distinct IDs and remain unpublished",()=>{
 const {course,book,report}=buildDrafts();
 assert(report.course.ready&&report.book.ready);
 assert(report.courseLessonWords>=5000);assert(report.bookChapterWords>=2500);
 assert.equal(report.lessons,45);assert.equal(report.chapters,9);
 assert.notEqual(course.id,book.id);assert.equal(course.status,"draft");assert.equal(book.status,"draft");
 assert(!isPublicBook(book));assert(!isPublicCourse(course));assert.equal(course.publicationAllowed,false);assert.equal(book.publicationAllowed,false);
});
test("fictional budget, costing and stock checks are accurate",()=>{
 const get=(g,t,c)=>EXPANSION_CONCEPT_ROWS.find(r=>r[0]===g&&r[1]==="Pre-vocational Studies"&&r[2]===t&&r[3]===c);
 assert.equal(2*100+5*40,400);assert.match(get("Primary 4",2,5)[9],/400/);
 assert.equal(4*90+2*40+50,490);assert.match(get("Primary 5",2,5)[9],/490/);
 assert.equal(6*90-400,140);assert.match(get("Primary 5",3,3)[9],/140/);
 assert.equal(Math.floor((800-200)/50),12);assert.match(get("Primary 6",3,2)[9],/12 cards/);
 assert.equal(20+6-8-1,17);assert.match(get("Primary 6",3,4)[9],/17/);
});
