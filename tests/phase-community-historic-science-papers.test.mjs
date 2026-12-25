import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseAssessmentBatch, assessmentModule } from '../docs/curriculum-expansion/build-assessment-batch.mjs';
import { COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { getIndependentAssessment, getSubjectWeeklyLesson } from '../js/community-curriculum-model.js';

const batches=[
 ['Basic Science','basic-science-primary-1-3','BASIC_SCIENCE_PRIMARY_1_3_HISTORIC',['Primary 1','Primary 2','Primary 3']],
 ['Basic Science and Technology','basic-science-technology-primary-4-6','BASIC_SCIENCE_TECHNOLOGY_PRIMARY_4_6_HISTORIC',['Primary 4','Primary 5','Primary 6']],
];
const key=r=>r.slice(0,4).join('|');
for(const [subject,slug,prefix,grades] of batches){
 test(subject+' historic teaching retained, nine independent 40-mark papers linked',async()=>{
  const sourcePath='docs/curriculum-expansion/'+slug+'-assessments.tsv';
  const source=await readFile(new URL('../'+sourcePath,import.meta.url),'utf8');
  const rows=parseAssessmentBatch(source,{subject});
  const code=await readFile(new URL('../js/community-course-'+slug+'-assessments-data.js',import.meta.url),'utf8');
  assert.equal(code,assessmentModule(rows,{prefix,sourcePath}));
  assert.equal(rows.length,45);assert.equal(new Set(rows.map(key)).size,45);
  assert.equal(new Set(rows.map(r=>r[4])).size,45);
  assert.deepEqual(EXPANSION_ASSESSMENT_ROWS.filter(r=>r[1]===subject&&grades.includes(r[0])),rows);
  for(const grade of grades) for(let term=1;term<=3;term++){
   const paper=getIndependentAssessment(grade,subject,term);
   assert.equal(paper.reviewStatus,'educator-review-pending');assert.equal(paper.totalMarks,40);
   assert.equal(paper.questions.length,5);
   assert.deepEqual(paper.questions.map(q=>q.number),[1,2,3,4,5]);
   assert.equal(COURSE_CONCEPT_ROWS.filter(r=>r[0]===grade&&r[1]===subject&&r[2]===term).length,5);
   for(const q of paper.questions){
    const odd=getSubjectWeeklyLesson(grade,subject,term,q.week),even=getSubjectWeeklyLesson(grade,subject,term,q.week+1);
    assert(odd&&even);assert.equal(odd.id,q.id);
    assert.notEqual(q.question,odd.practice);assert.notEqual(q.question,even.practice);
    assert.equal(q.marks,8);
   }
  }
 });
}
test('assessment-only compilation rejects missing, duplicated or over-marked source',async()=>{
 const [subject,slug]=batches[0];
 const source=await readFile(new URL('../docs/curriculum-expansion/'+slug+'-assessments.tsv',import.meta.url),'utf8');
 const lines=source.trim().split('\n').filter(s=>!s.startsWith('#'));
 assert.throws(()=>parseAssessmentBatch(lines.slice(1).join('\n'),{subject}));
 assert.throws(()=>parseAssessmentBatch(source+'\n'+lines[0],{subject}),/Duplicate/);
 assert.throws(()=>parseAssessmentBatch(source.replace('(2)','(3)'),{subject}),/sum to eight/);
 assert.throws(()=>parseAssessmentBatch(source.replace('Primary 1','Unknown'),{subject}),/No matching/);
});
test('primary basic science arithmetic matches answers',()=>{
 const q=(grade,term,cluster)=>EXPANSION_ASSESSMENT_ROWS.find(r=>r[0]==='Primary '+grade&&r[1]==='Basic Science'&&r[2]===term&&r[3]===cluster)[5];
 assert.equal(6-4,2);assert.match(q(2,1,5),/2 more leaves/);
 assert.equal(5+3,8);assert.match(q(2,2,3),/8 \(2\)/);
 assert.equal(70-30,40);assert.match(q(2,3,3),/40 cm/);
 assert.equal(8-5,3);assert.match(q(3,1,5),/decrease of 3/);
 assert.equal(6-3-2,1);assert.match(q(3,2,5),/1 box/);
 assert.equal((40+42+41)/3,41);assert.match(q(3,3,5),/41 cm/);
});
test('primary science and technology arithmetic matches answers',()=>{
 const q=(grade,term,cluster)=>EXPANSION_ASSESSMENT_ROWS.find(r=>r[0]==='Primary '+grade&&r[1]==='Basic Science and Technology'&&r[2]===term&&r[3]===cluster)[5];
 assert.equal(14-2,12);assert.match(q(4,2,5),/12 cm/);
 assert.equal(58-34,24);assert.match(q(4,3,1),/24 cm/);
 assert.equal(50+4,54);assert.match(q(5,2,4),/54 g/);
 assert.equal(36/12,3);assert.match(q(5,3,3),/ratio 3/);
 assert.equal(72-24,48);assert.equal(((72-24)/72*100).toFixed(1),'66.7');assert.match(q(6,1,4),/66.7%/);
 assert.equal((15-6)/(5-1),2.25);assert.match(q(6,2,5),/2.25 cm/);
 assert.equal(14-9,5);assert.match(q(6,3,3),/5 N/);
});
