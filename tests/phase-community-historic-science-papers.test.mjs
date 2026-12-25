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
 ['Intermediate Science','intermediate-science-jss-1-3','INTERMEDIATE_SCIENCE_JSS_1_3_HISTORIC',['JSS 1','JSS 2','JSS 3']],
 ['Biology','biology-ss-1-3','BIOLOGY_SS_1_3_HISTORIC',['SS 1','SS 2','SS 3']],
 ['Chemistry','chemistry-ss-1-3','CHEMISTRY_SS_1_3_HISTORIC',['SS 1','SS 2','SS 3']],
 ['Physics','physics-ss-1-3','PHYSICS_SS_1_3_HISTORIC',['SS 1','SS 2','SS 3']],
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
test('intermediate science calculations agree with paper marking',()=>{
 const q=(grade,term,cluster)=>EXPANSION_ASSESSMENT_ROWS.find(r=>r[0]==='JSS '+grade&&r[1]==='Intermediate Science'&&r[2]===term&&r[3]===cluster)[5];
 assert.equal(960/8000*100,12);assert.match(q(1,2,3),/12%/);
 assert.equal(4*10,40);assert.equal(4*4,16);assert.match(q(1,3,2),/40 N.*16 N/);
 assert.equal((150+90)/(25+15+20),4);assert.match(q(2,3,1),/4 m\/s/);
 assert.equal(15*4/3,20);assert.match(q(2,3,2),/20 W/);
 assert.equal(1/(1/4+1/12),3);assert.match(q(2,3,5),/3 ohms/);
 assert.equal(37-17,20);assert.match(q(3,2,1),/20 neutrons/);
 assert.equal(3*(1+1+3),15);assert.equal(2*(1+3),8);assert.match(q(3,2,3),/15 and 8/);
 assert.equal((20-8)/3,4);assert.match(q(3,3,1),/4 m\/s²/);
 assert.equal(18/9,2);assert.match(q(3,3,2),/2 m/);
 assert.equal(6*2*10,120);assert.match(q(3,3,3),/120 J/);
 assert.equal((9.8+10+10.2+10)/4,10);assert.match(q(3,3,5),/10.0 cm/);
});
const senior=(subject,grade,term,cluster)=>EXPANSION_ASSESSMENT_ROWS.find(r=>r[0]==='SS '+grade&&r[1]===subject&&r[2]===term&&r[3]===cluster)[5];
test('senior Biology calculation and inheritance marking checks',()=>{
 const q=(g,t,c)=>senior('Biology',g,t,c);
 assert.equal(48/0.12,400);assert.match(q(1,1,5),/x400/);
 assert.equal(0.12*1000,120);assert.match(q(1,1,5),/120 micrometres/);
 assert.equal(1800/15000*100,12);assert.equal(180/1800*100,10);assert.match(q(1,3,2),/12%.*10%/);
 assert.equal((4+7+3+6+5)/5*40,200);assert.match(q(1,3,3),/200 plants/);
 assert.equal((48-32)/32*100,50);assert.match(q(1,3,5),/50%/);
 assert.equal(18/2,9);assert.match(q(2,1,1),/gametes 9/);
 assert.equal(45-21,24);assert.match(q(2,3,4),/decrease 24/);
 assert.equal(9-3,6);assert.match(q(2,3,5),/drop 6/);
 assert.equal(1/4*1/2,1/8);assert.match(q(3,1,2),/1\/8/);
 assert.match(q(3,1,3),/red:pink:white = 1:2:1/);
 assert.equal(225*1.5,337.5);assert.match(q(3,2,4),/337.5/);
 assert.equal(32/800*1000,40);assert.match(q(3,3,1),/40 micrometres/);
 assert.equal((5+7+9)/3,7);assert.equal((6+6+6)/3,6);assert.match(q(3,3,3),/A mean 7.*B mean 6/);
});
test('senior Chemistry formula, mole, equilibrium and analytical arithmetic marking checks',()=>{
 const q=(g,t,c)=>senior('Chemistry',g,t,c);
 assert.equal(84/28,3);assert.equal(126/42,3);assert.match(q(1,1,1),/3 g\/cm³/);
 assert.equal(31-15,16);assert.match(q(1,1,2),/16 neutrons/);
 assert.equal(2*2*3,12);assert.match(q(1,1,5),/O 12/);
 assert.equal(1.25*(12+2*16),55);assert.match(q(1,2,2),/55 g/);
 assert.match(q(1,2,3),/2K \+ Br2 → 2KBr/);
 assert.equal(9/3*50,150);assert.match(q(1,2,4),/150 g/);
 assert.equal(10**(7-4),1000);assert.match(q(1,3,1),/1000 times/);
 assert.equal(70-36*150/100,16);assert.match(q(1,3,2),/16 g/);
 assert.equal(6/8,0.75);assert.match(q(1,3,3),/0.75/);
 assert.equal(120*3/4.5,80);assert.match(q(1,3,4),/80 kPa/);
 assert.equal(100*2.4*375/(300*3),100);assert.match(q(2,1,4),/100 kPa/);
 assert.equal((0.18/0.9).toFixed(3),"0.200");assert.match(q(2,1,5),/0.200 mol\/L/);
 assert.equal(((0.8-0.5)/6).toFixed(3),"0.050");
 assert.match(q(2,2,1),/0.050 mol\/L\/s.*0.020 mol\/L\/s/);
 assert.equal(135-80,55);assert.equal(50-80,-30);assert.match(q(2,2,3),/55 kJ\/mol.*-30 kJ\/mol/);
 assert.match(q(2,2,4),/Fe²⁺\+Ce⁴⁺→Fe³⁺\+Ce³⁺/);
 assert.equal(((30-18)/18*100).toFixed(1),'66.7');assert.match(q(2,3,4),/66.7%/);
 assert.equal(4/5*100,80);assert.match(q(3,1,1),/80%/);
 assert.equal((-Math.log10(2e-5)).toFixed(2),'4.70');assert.match(q(3,1,2),/4.70/);
 assert.equal((0.34-(-0.76)).toFixed(2),'1.10');assert.match(q(3,1,4),/1.10 V/);
 assert.equal(-42+17,-25);assert.match(q(3,2,2),/-25 kJ\/mol/);
 assert.equal(240/80,270/90);assert.equal(16/80,0.2);assert.equal(9/90,0.1);assert.match(q(3,2,5),/3 MJ\/kg.*0.20 kg\/kg.*0.10 kg\/kg/);
 assert.equal((9-1)/4,2);assert.match(q(3,3,1),/2 units/);
 assert.equal((0.018*0.15/2/0.025).toFixed(4),'0.0540');assert.match(q(3,3,2),/0.0540 mol\/L/);
 assert.equal(96/(48/24*60)*100,80);assert.match(q(3,3,4),/80%/);
 assert.equal((5+5+6+14)/4,7.5);assert.match(q(3,3,5),/7.5/);
});
test('senior Physics units, motion, energy, circuits and waves marking checks',()=>{
 const q=(g,t,c)=>senior('Physics',g,t,c);
 assert.equal((450*1e-6).toFixed(6),"0.000450");assert.match(q(1,1,1),/0.000450 m³/);
 assert.equal(Math.hypot(6,8),10);assert.match(q(1,1,2),/10 m/);
 assert.equal(8*4/2+8*3+8*2/2,48);assert.match(q(1,1,5),/total 48 m/);
 assert.equal(6*10*2/4,30);assert.match(q(1,2,3),/30 W/);
 assert.equal((2.4/(12*1e-4)).toFixed(0),"2000");assert.match(q(1,2,4),/2000 Pa/);
 assert.equal(63/90*100,70);assert.match(q(1,2,5),/70%/);
 assert.equal(0.75*800*12,7200);assert.match(q(1,3,1),/7200 J/);
 assert.equal((1.5e-5*2*40).toFixed(4),'0.0012');assert.match(q(1,3,2),/0.0012 m/);
 assert.equal(340/425,0.8);assert.match(q(1,3,3),/0.80 m/);
 assert.equal(80*0.025,2);assert.match(q(1,3,5),/2.0 N/);
 assert.equal((2*6+4*(-1))/6,8/6);assert.match(q(2,1,2),/1.33 m\/s/);
 assert.equal(8**2/4*0.5,8);assert.match(q(2,1,3),/8 N/);
 assert.equal((12*0.30/0.45).toFixed(0),'8');assert.match(q(2,1,5),/8 N/);
 assert.equal(200*300/250,240);assert.match(q(2,2,1),/240 kPa/);
 assert.equal((1/(1/12-1/36)).toFixed(0),"18");assert.match(q(2,2,3),/18 cm/);
 assert.equal(90/18,5);assert.match(q(2,2,5),/5 V/);
 assert.equal(1/(1/6+1/3),2);assert.match(q(2,3,2),/2 ohms/);
 assert.equal((200*(0.004-0.001)/0.1).toFixed(0),'6');assert.match(q(2,3,3),/6 V/);
 assert.equal(24*2.5*3600,216000);assert.match(q(2,3,4),/216000 J/);
 assert.equal(Math.sqrt(2*2*10*3.2/2),8);assert.match(q(3,1,1),/8 m\/s/);
 assert.equal((1/(1/15-1/25)).toFixed(1),'37.5');assert.match(q(3,1,3),/37.5 cm/);
 assert.equal(4e-6*500,0.002);assert.match(q(3,1,4),/0.002 N/);
 assert.equal(20/(4+1/(1/12+1/12)),2);assert.match(q(3,1,5),/2 A/);
 assert.equal((2e-6*200*0.3).toExponential(1),'1.2e-4');assert.match(q(3,2,1),/1.2x10\^-4 N/);
 assert.equal((10/Math.sqrt(2)).toFixed(2),'7.07');assert.match(q(3,2,2),/7.07 V/);
 assert.equal((4.1-2.4).toFixed(1),'1.7');assert.match(q(3,2,3),/1.7 eV/);
 assert.equal(1200/2**3,150);assert.match(q(3,2,4),/150/);
 assert.equal(120/160*100,75);assert.match(q(3,3,4),/75%/);
});
test('all eighteen historical science combinations now have three independent papers',()=>{
 assert.equal(batches.reduce((sum,b)=>sum+b[3].length,0),18);
 for(const [subject,,,grades] of batches)for(const grade of grades)for(let term=1;term<=3;term++)assert.equal(getIndependentAssessment(grade,subject,term).questions.length,5);
});
