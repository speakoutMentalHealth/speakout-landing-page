import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_CONCEPT_ROWS,COURSE_OUTLINE_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { ACCOUNTING_CONCEPT_ROWS,ACCOUNTING_ASSESSMENT_ROWS } from '../js/community-course-accounting-data.js';
import { getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
const selected=r=>r[1]==='Accounting';
const key=r=>r.slice(0,4).join('|');
test('all 45 accounting topics, 90 linked weekly lessons and nine independent 40-mark papers',()=>{
 assert.equal(ACCOUNTING_CONCEPT_ROWS.length,45);assert.equal(ACCOUNTING_ASSESSMENT_ROWS.length,45);
 for(let c=1;c<=3;c++)for(let t=1;t<=3;t++){
  const grade='SS '+c,plan=getSubjectPlan(grade,'Accounting',t);assert.equal(plan.weeks.length,10);
  for(let w=1;w<=10;w++){const u=getSubjectWeeklyLesson(grade,'Accounting',t,w);assert(u);assert(u.explanation.length>=150);assert(u.teacherNote&&u.objective&&u.example&&u.practice&&u.answer);assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.alignment,'subject-framework-only');}
  const paper=getIndependentAssessment(grade,'Accounting',t);assert.equal(paper.questions.length,5);assert.equal(paper.totalMarks,40);assert.equal(paper.reviewStatus,'educator-review-pending');
  for(const q of paper.questions){assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Accounting',t,q.week).practice);assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Accounting',t,q.week+1).practice);}
 }
});
test('coverage is complete by exact class/subject/term/cluster with no duplicates',()=>{
 const all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
 assert.equal(new Set(all.map(key)).size,all.length);assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length);
 assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(u=>u.id)).size,SUBJECT_WEEKLY_UNITS.length);
 assert.equal(all.filter(selected).length,45);assert.equal(COURSE_OUTLINE_ROWS.length,219);
 const distinct=new Set(all.map(r=>r.slice(0,2).join('|')));assert(distinct.size>=48);
});
test('editable TSV source matches runtime rows exactly',async()=>{
 const rows=(await readFile(new URL('../docs/curriculum-expansion/accounting.tsv',import.meta.url),'utf8')).trim().split('\n').filter(l=>!l.startsWith('#')).map(l=>l.split('|'));
 for(let i=0;i<rows.length;i++){
  const [g,t,k,ex,eg,q,ans,app,res,exam,mark,obj,note]=rows[i];
  const prefix=['SS '+g,'Accounting',Number(t),Number(k)];
  assert.deepEqual(ACCOUNTING_CONCEPT_ROWS[i],[...prefix,ex,eg,q,ans,app,res,obj,note+' All amounts and entities are fictional teaching examples.']);
  assert.deepEqual(ACCOUNTING_ASSESSMENT_ROWS[i],[...prefix,exam,mark,8]);
 }
});
test('selected worked and assessment arithmetic',()=>{
 const a=(g,t,k)=>ACCOUNTING_CONCEPT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 const e=(g,t,k)=>ACCOUNTING_ASSESSMENT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 assert.equal(17000+4000-2000,19500-500);assert.match(a(1,3,2)[9],/19,000/);
 assert.equal(8*250+12*350,6200);assert.equal(8*250+2*350,2700);assert.match(e(2,1,3)[5],/2,700/);
 assert.equal(40000+25000+15000+8000-6000,82000);assert.match(e(2,2,1)[5],/82,000/);
 assert.equal(70000-10000,60000);assert.equal(10000+60000*3/5,46000);assert.match(e(2,2,4)[5],/46,000/);
 assert.equal(50000+8000-7000+3000-4000,50000);assert.match(e(3,1,4)[5],/50,000/);
 assert.equal(11340-60*180,540);assert.match(e(3,2,3)[5],/540/);
 assert.equal(60000+20000-9000-15000,56000);assert.equal(15000-3000,12000);assert.match(e(3,3,5)[5],/68,000/);
});
