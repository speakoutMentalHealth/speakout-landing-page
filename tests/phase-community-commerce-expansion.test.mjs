import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_CONCEPT_ROWS,COURSE_OUTLINE_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { COMMERCE_CONCEPT_ROWS,COMMERCE_ASSESSMENT_ROWS } from '../js/community-course-commerce-data.js';
import { getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
const selected=r=>r[1]==='Commerce';
const key=r=>r.slice(0,4).join('|');
test('all 45 commerce topics, 90 linked weekly lessons and nine independent 40-mark papers',()=>{
 assert.equal(COMMERCE_CONCEPT_ROWS.length,45);assert.equal(COMMERCE_ASSESSMENT_ROWS.length,45);
 for(let c=1;c<=3;c++)for(let t=1;t<=3;t++){
  const grade='SS '+c,plan=getSubjectPlan(grade,'Commerce',t);assert.equal(plan.weeks.length,10);
  for(let w=1;w<=10;w++){const u=getSubjectWeeklyLesson(grade,'Commerce',t,w);assert(u);assert(u.explanation.length>=150);assert(u.teacherNote&&u.objective&&u.example&&u.practice&&u.answer);assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.alignment,'subject-framework-only');}
  const paper=getIndependentAssessment(grade,'Commerce',t);assert.equal(paper.questions.length,5);assert.equal(paper.totalMarks,40);assert.equal(paper.reviewStatus,'educator-review-pending');
  for(const q of paper.questions){assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Commerce',t,q.week).practice);assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Commerce',t,q.week+1).practice);}
 }
});
test('coverage is complete by exact class/subject/term/cluster with no duplicates',()=>{
 const all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
 assert.equal(new Set(all.map(key)).size,all.length);assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length);
 assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(u=>u.id)).size,SUBJECT_WEEKLY_UNITS.length);
 assert.equal(all.filter(selected).length,45);assert.equal(COURSE_OUTLINE_ROWS.length,219);
 const distinct=new Set(all.map(r=>r.slice(0,2).join('|')));assert(distinct.size>=51);
});
test('editable TSV source matches runtime rows exactly',async()=>{
 const rows=(await readFile(new URL('../docs/curriculum-expansion/commerce.tsv',import.meta.url),'utf8')).trim().split('\n').filter(l=>!l.startsWith('#')).map(l=>l.split('|'));
 for(let i=0;i<rows.length;i++){
  const [g,t,k,ex,eg,q,ans,app,res,exam,mark,obj,note]=rows[i];
  const prefix=['SS '+g,'Commerce',Number(t),Number(k)];
  assert.deepEqual(COMMERCE_CONCEPT_ROWS[i],[...prefix,ex,eg,q,ans,app,res,obj,note+' All transactions and amounts are hypothetical teaching examples.']);
  assert.deepEqual(COMMERCE_ASSESSMENT_ROWS[i],[...prefix,exam,mark,8]);
 }
});
test('selected independent arithmetic checks',()=>{
 const a=(g,t,k)=>COMMERCE_CONCEPT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 const e=(g,t,k)=>COMMERCE_ASSESSMENT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 assert.equal(24*250+900,6900);assert.match(e(1,3,5)[5],/6,900/);
 assert.equal(60*150-56*150,600);assert.match(e(2,1,4)[5],/600/);
 assert.equal(60000*0.08+60000+3000,67800);assert.match(e(2,3,2)[5],/67,800/);
 assert.equal(120*100-(9000+120*20),600);assert.match(e(3,2,1)[5],/600/);
 assert.equal(150*(30-22),1200);assert.match(e(3,2,5)[5],/1,200/);
 assert.equal(6000/(90-30),100);assert.match(e(3,3,2)[5],/100/);
 assert.equal(60*120-(60*50+2400),1800);assert.match(e(3,3,4)[5],/1,800/);
 assert.equal(80*90+800,8000);assert.match(a(3,3,5)[9],/8,000/);
});
