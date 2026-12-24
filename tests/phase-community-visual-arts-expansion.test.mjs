import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_CONCEPT_ROWS,COURSE_OUTLINE_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { VISUAL_ARTS_CONCEPT_ROWS,VISUAL_ARTS_ASSESSMENT_ROWS } from '../js/community-course-visual-arts-data.js';
import { getSubjectPlan,getSubjectWeeklyLesson,getIndependentAssessment,SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
const selected=r=>r[1]==='Visual Arts';
const key=r=>r.slice(0,4).join('|');
test('all 45 visual arts topics, 90 linked weekly lessons and nine independent 40-mark papers',()=>{
 assert.equal(VISUAL_ARTS_CONCEPT_ROWS.length,45);assert.equal(VISUAL_ARTS_ASSESSMENT_ROWS.length,45);
 for(let c=1;c<=3;c++)for(let t=1;t<=3;t++){
  const grade='SS '+c,plan=getSubjectPlan(grade,'Visual Arts',t);assert.equal(plan.weeks.length,10);
  for(let w=1;w<=10;w++){const u=getSubjectWeeklyLesson(grade,'Visual Arts',t,w);assert(u);assert(u.explanation.length>=150);assert(u.teacherNote&&u.objective&&u.example&&u.practice&&u.answer);assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.alignment,'subject-framework-only');}
  const paper=getIndependentAssessment(grade,'Visual Arts',t);assert.equal(paper.questions.length,5);assert.equal(paper.totalMarks,40);assert.equal(paper.reviewStatus,'educator-review-pending');
  for(const q of paper.questions){assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Visual Arts',t,q.week).practice);assert.notEqual(q.question,getSubjectWeeklyLesson(grade,'Visual Arts',t,q.week+1).practice);}
 }
});
test('coverage is complete by exact class/subject/term/cluster with no duplicates',()=>{
 const all=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
 assert.equal(new Set(all.map(key)).size,all.length);assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size,EXPANSION_ASSESSMENT_ROWS.length);
 assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(u=>u.id)).size,SUBJECT_WEEKLY_UNITS.length);
 assert.equal(all.filter(selected).length,45);assert.equal(COURSE_OUTLINE_ROWS.length,219);
 const distinct=new Set(all.map(r=>r.slice(0,2).join('|')));assert(distinct.size>=66);
});
test('editable TSV source matches runtime rows exactly',async()=>{
 const rows=(await readFile(new URL('../docs/curriculum-expansion/visual-arts.tsv',import.meta.url),'utf8')).trim().split('\n').filter(l=>!l.startsWith('#')).map(l=>l.split('|'));
 for(let i=0;i<rows.length;i++){
  const [g,t,k,ex,eg,q,ans,app,res,exam,mark,obj,note]=rows[i];
  const prefix=['SS '+g,'Visual Arts',Number(t),Number(k)];
  assert.deepEqual(VISUAL_ARTS_CONCEPT_ROWS[i],[...prefix,ex,eg,q,ans,app,res,obj,note+' Paper-only original concept studies; independent educator review required.']);
  assert.deepEqual(VISUAL_ARTS_ASSESSMENT_ROWS[i],[...prefix,exam,mark,8]);
 }
});
test('safe media, attribution, cultural provenance and selected arithmetic',()=>{
 const a=(g,t,k)=>VISUAL_ARTS_CONCEPT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 const e=(g,t,k)=>VISUAL_ARTS_ASSESSMENT_ROWS.find(r=>r[0]==='SS '+g&&r[2]===t&&r[3]===k);
 assert(VISUAL_ARTS_CONCEPT_ROWS.every(r=>r[11].includes('Paper-only original concept studies')));
 assert.match(a(1,2,3)[11],/No blades/);
 assert.match(a(2,2,1)[11],/No sharp tools/);
 assert.match(a(3,1,5)[4],/permission/);
 assert.match(a(1,3,1)[4],/Nok/);
 assert.equal(20*9-20*6,60);assert.match(e(2,3,3)[5],/60g/);
 assert.equal(new Set(VISUAL_ARTS_ASSESSMENT_ROWS.map(r=>r[4])).size,45);
});
