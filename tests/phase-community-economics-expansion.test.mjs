import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_CONCEPT_ROWS,COURSE_OUTLINE_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { ECONOMICS_CONCEPT_ROWS,ECONOMICS_ASSESSMENT_ROWS } from '../js/community-course-economics-data.js';
import { getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
const selected=r=>r[1]==='Economics';
const key=r=>r.slice(0,4).join('|');
test('all 45 economics topics, 90 linked weekly lessons and nine independent 40-mark papers',()=>{
 assert.equal(ECONOMICS_CONCEPT_ROWS.length,45);assert.equal(ECONOMICS_ASSESSMENT_ROWS.length,45);
 for(let c=1;c<=3;c++)for(let t=1;t<=3;t++){
  const grade='SS '+c,plan=getSubjectPlan(grade,'Economics',t);assert.equal(plan.weeks.length,10);
  for(let w=1;w<=10;w++){const u=getSubjectWeeklyLesson(grade,'Economics',t,w);assert(u);assert(u.explanation.length>=150);assert(u.teacherNote&&u.objective&&u.example&&u.practice&&u.answer);assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.alignment,'subject-framework-only');}
  const paper=getIndependentAssessment(grade,'Economics',t);assert.equal(paper.questions.length,5);assert.equal(paper.totalMarks,40);assert.equal(paper.reviewStatus,'educator-review-pending');
  for(const q of paper.questions){assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Economics',t,q.week).practice);assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Economics',t,q.week+1).practice);}
 }
});
test('coverage is complete by exact class/subject/term/cluster with no duplicates',()=>{
 const all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
 assert.equal(new Set(all.map(key)).size,all.length);assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length);
 assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(u=>u.id)).size,SUBJECT_WEEKLY_UNITS.length);
 assert.equal(all.filter(selected).length,45);assert.equal(COURSE_OUTLINE_ROWS.length,219);
 const distinct=new Set(all.map(r=>r.slice(0,2).join('|')));assert(distinct.size>=57);
});
test('editable TSV source matches runtime rows exactly',async()=>{
 const rows=(await readFile(new URL('../docs/curriculum-expansion/economics.tsv',import.meta.url),'utf8')).trim().split('\n').filter(l=>!l.startsWith('#')).map(l=>l.split('|'));
 for(let i=0;i<rows.length;i++){
  const [g,t,k,ex,eg,q,ans,app,res,exam,mark,obj,note]=rows[i];
  const prefix=['SS '+g,'Economics',Number(t),Number(k)];
  assert.deepEqual(ECONOMICS_CONCEPT_ROWS[i],[...prefix,ex,eg,q,ans,app,res,obj,note+' All figures and economic scenarios are fictional teaching examples.']);
  assert.deepEqual(ECONOMICS_ASSESSMENT_ROWS[i],[...prefix,exam,mark,8]);
 }
});
test('selected economics calculations and model checks',()=>{
 const a=(g,t,k)=>ECONOMICS_CONCEPT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 const e=(g,t,k)=>ECONOMICS_ASSESSMENT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 assert.equal((100-20)/20,4);assert.equal(100-10*4,60);assert.match(e(1,1,5)[5],/Q=?60/);
 assert.equal((12-8)/10,0.4);assert.equal((60-90)/75,-0.4);assert.match(e(1,2,1)[5],/magnitude 1/);
 assert.equal(120+50+60+30-40,220);assert.match(e(2,2,1)[5],/220/);
 assert.equal(150-180+15-8+10,-13);assert.match(e(2,3,3)[5],/−13/);
 assert.equal(440/125*100,352);assert.match(e(3,3,1)[5],/352/);
 assert.equal((100-20)/16,5);assert.equal(100-8*5,60);assert.match(e(3,3,4)[5],/Q60/);
 assert.equal((210-200)/200*100,5);assert.match(e(3,3,5)[5],/5%/);
});
