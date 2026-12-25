import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_CONCEPT_ROWS,COURSE_OUTLINE_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { MARKETING_CONCEPT_ROWS,MARKETING_ASSESSMENT_ROWS } from '../js/community-course-marketing-data.js';
import { getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
const selected=r=>r[1]==='Marketing';
const key=r=>r.slice(0,4).join('|');
test('all 45 marketing topics, 90 linked weekly lessons and nine independent 40-mark papers',()=>{
 assert.equal(MARKETING_CONCEPT_ROWS.length,45);assert.equal(MARKETING_ASSESSMENT_ROWS.length,45);
 for(let c=1;c<=3;c++)for(let t=1;t<=3;t++){
  const grade='SS '+c,plan=getSubjectPlan(grade,'Marketing',t);assert.equal(plan.weeks.length,10);
  for(let w=1;w<=10;w++){const u=getSubjectWeeklyLesson(grade,'Marketing',t,w);assert(u);assert(u.explanation.length>=150);assert(u.teacherNote&&u.objective&&u.example&&u.practice&&u.answer);assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.alignment,'subject-framework-only');}
  const paper=getIndependentAssessment(grade,'Marketing',t);assert.equal(paper.questions.length,5);assert.equal(paper.totalMarks,40);assert.equal(paper.reviewStatus,'educator-review-pending');
  for(const q of paper.questions){assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Marketing',t,q.week).practice);assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Marketing',t,q.week+1).practice);}
 }
});
test('coverage is complete by exact class/subject/term/cluster with no duplicates',()=>{
 const all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
 assert.equal(new Set(all.map(key)).size,all.length);assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length);
 assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(u=>u.id)).size,SUBJECT_WEEKLY_UNITS.length);
 assert.equal(all.filter(selected).length,45);assert.equal(COURSE_OUTLINE_ROWS.length,219);
 const distinct=new Set(all.map(r=>r.slice(0,2).join('|')));assert(distinct.size>=54);
});
test('editable TSV source matches runtime rows exactly',async()=>{
 const rows=(await readFile(new URL('../docs/curriculum-expansion/marketing.tsv',import.meta.url),'utf8')).trim().split('\n').filter(l=>!l.startsWith('#')).map(l=>l.split('|'));
 for(let i=0;i<rows.length;i++){
  const [g,t,k,ex,eg,q,ans,app,res,exam,mark,obj,note]=rows[i];
  const prefix=['SS '+g,'Marketing',Number(t),Number(k)];
  assert.deepEqual(MARKETING_CONCEPT_ROWS[i],[...prefix,ex,eg,q,ans,app,res,obj,note+' All figures, examples and campaign data are fictional teaching examples.']);
  assert.deepEqual(MARKETING_ASSESSMENT_ROWS[i],[...prefix,exam,mark,8]);
 }
});
test('selected arithmetic, percentage and comparisons',()=>{
 const a=(g,t,k)=>MARKETING_CONCEPT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 const e=(g,t,k)=>MARKETING_ASSESSMENT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 assert.equal(8*180+300,1740);assert.equal(8*210,1680);assert.match(e(1,1,4)[5],/1,740/);
 assert.equal(2/25*100,8);assert.match(e(1,3,3)[5],/8%/);
 assert.equal(240*.25+240+30,330);assert.match(e(2,1,4)[5],/330/);
 assert.equal(5000/25,200);assert.equal(4500/15,300);assert.match(e(2,3,3)[5],/300/);
 assert.equal(28/80*100,35);assert.match(e(3,2,4)[5],/35%/);
 assert.equal(13500/60,225);assert.equal(60/500*100,12);assert.match(e(3,3,2)[5],/225/);
 assert.equal(20/25*100-15/25*100,20);assert.match(e(3,3,4)[5],/20 pp/);
});
