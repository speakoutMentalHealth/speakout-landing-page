import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_CONCEPT_ROWS,COURSE_OUTLINE_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { GEOGRAPHY_CONCEPT_ROWS,GEOGRAPHY_ASSESSMENT_ROWS } from '../js/community-course-geography-data.js';
import { getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
const selected=r=>r[1]==='Geography';
const key=r=>r.slice(0,4).join('|');
test('all 45 geography topics, 90 linked weekly lessons and nine independent 40-mark papers',()=>{
 assert.equal(GEOGRAPHY_CONCEPT_ROWS.length,45);assert.equal(GEOGRAPHY_ASSESSMENT_ROWS.length,45);
 for(let c=1;c<=3;c++)for(let t=1;t<=3;t++){
  const grade='SS '+c,plan=getSubjectPlan(grade,'Geography',t);assert.equal(plan.weeks.length,10);
  for(let w=1;w<=10;w++){const u=getSubjectWeeklyLesson(grade,'Geography',t,w);assert(u);assert(u.explanation.length>=150);assert(u.teacherNote&&u.objective&&u.example&&u.practice&&u.answer);assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.alignment,'subject-framework-only');}
  const paper=getIndependentAssessment(grade,'Geography',t);assert.equal(paper.questions.length,5);assert.equal(paper.totalMarks,40);assert.equal(paper.reviewStatus,'educator-review-pending');
  for(const q of paper.questions){assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Geography',t,q.week).practice);assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Geography',t,q.week+1).practice);}
 }
});
test('coverage is complete by exact class/subject/term/cluster with no duplicates',()=>{
 const all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
 assert.equal(new Set(all.map(key)).size,all.length);assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length);
 assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(u=>u.id)).size,SUBJECT_WEEKLY_UNITS.length);
 assert.equal(all.filter(selected).length,45);assert.equal(COURSE_OUTLINE_ROWS.length,219);
 const distinct=new Set(all.map(r=>r.slice(0,2).join('|')));assert(distinct.size>=60);
});
test('editable TSV source matches runtime rows exactly',async()=>{
 const rows=(await readFile(new URL('../docs/curriculum-expansion/geography.tsv',import.meta.url),'utf8')).trim().split('\n').filter(l=>!l.startsWith('#')).map(l=>l.split('|'));
 for(let i=0;i<rows.length;i++){
  const [g,t,k,ex,eg,q,ans,app,res,exam,mark,obj,note]=rows[i];
  const prefix=['SS '+g,'Geography',Number(t),Number(k)];
  assert.deepEqual(GEOGRAPHY_CONCEPT_ROWS[i],[...prefix,ex,eg,q,ans,app,res,obj,note+' All map grids, quantitative datasets and exercises are illustrative or fictitious; independent educator review required.']);
  assert.deepEqual(GEOGRAPHY_ASSESSMENT_ROWS[i],[...prefix,exam,mark,8]);
 }
});
test('selected map and demographic calculations',()=>{
 const a=(g,t,k)=>GEOGRAPHY_CONCEPT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 const e=(g,t,k)=>GEOGRAPHY_ASSESSMENT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 assert.equal(5*40000/100000,2);assert.equal(6.5*40000/100000,2.6);assert.match(e(1,1,1)[5],/2.6 km/);
 assert.equal(6000/20,300);assert.equal(8000/40,200);assert.match(e(1,2,4)[5],/300/);
 assert.equal(20000+500-250+300-150,20400);assert.match(e(2,2,4)[5],/20,400/);
 assert.equal(5*20000/100,1000);assert.equal((240-160)/1000*100,8);assert.match(e(3,1,2)[5],/8%/);
 assert.equal((24+28+26+30)/4,27);assert.match(e(3,1,3)[5],/27°C/);
 assert.equal(200+(18-25)*6,158);assert.match(e(3,2,3)[5],/158/);
 assert.equal(2400/12,200);assert.match(e(3,3,5)[5],/200\/km²/);
});
