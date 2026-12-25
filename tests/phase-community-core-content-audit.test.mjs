import test from 'node:test';
import assert from 'node:assert/strict';
import {getWeeklyLesson,getTermReview,GRADES} from '../js/community-curriculum-model.js';
const g={P:'Primary',J:'JSS',S:'SS'};
const grade=code=>g[code[0]]+' '+code.slice(1);
const fmt=n=>String(n).replaceAll('-','−');
const cases=[
 ['P1',2,1,12+6],['P1',2,2,19-7],['P1',2,3,10-3],['P1',2,6,15-4],
 ['P2',1,6,43+26],['P2',1,9,61-27],['P2',2,1,2*5],['P2',2,3,8*10],['P2',2,6,10/5],
 ['P3',1,3,Math.round(83/10)*10],['P3',1,9,3*7],['P3',2,6,`${1+4}/7`],['P3',3,2,`${5*100} cm`],['P3',3,9,7-4],
 ['P4',1,3,218*6],['P4',1,6,20-3*4],['P4',2,1,20*3/5],['P4',2,9,2/5],['P4',3,1,`${360/100} m`],['P4',3,2,`${2*(7+5)} cm`],['P4',3,6,`${12*60+5-(11*60+20)} minutes`],
 ['P5',1,3,Array.from({length:18},(_,i)=>i+1).filter(i=>18%i===0&&24%i===0).at(-1)],['P5',1,6,725/25],['P5',1,9,18/(2+4)+5],['P5',2,1,`${2*4+3}/12`],['P5',2,3,35*2/7],['P5',2,6,1.28*6],['P5',3,1,`${2*(4+4+3)} units`],['P5',3,2,`${6*2+4*3} square units`],
 ['P6',1,2,Math.round(8.394*10)/10],['P6',1,3,768+245-119],['P6',1,6,36/(9-3)+7],['P6',1,9,(25-4)/3],['P6',2,1,'1/6'],['P6',2,2,'9/10'],['P6',2,3,Number((2.4*1.5).toFixed(1))],['P6',2,6,`₦${2000*(1-.15)}`],['P6',2,9,`${150/30} m/s`],['P6',3,2,`${12*7/2} m²`],
 ['J1',1,1,Math.max(-7,-3)],['J1',1,2,-8+3+4],['J1',1,6,3**2+4*(7-2)],['J1',1,8,13/20],['J1',2,1,4*5-2],['J1',3,2,`${360-145-95}°`],['J1',3,3,`${180-38-92}°`],['J1',3,6,`${4*200/100} m`],
 ['J2',1,1,'1/8'],['J2',1,2,'−3/2'],['J2',1,9,`${(240-180)/240*100}%`],['J2',2,9,(1-5)/(6-2)],['J2',3,1,`${180-110}°`],['J2',3,2,`${(6-2)*180}°`],['J2',3,6,`${2*(5*4+4*3+3*5)} cm²`],['J2',3,9,'3/5'],
 ['J3',1,1,'−1/2'],['J3',1,2,'1/25'],['J3',1,6,8000*.05*3],['J3',3,1,Math.hypot(9,12)],['J3',3,2,`${8**2*45/360}π square units`],['J3',3,3,'3/4'],['J3',3,9,'5/6'],
 ['S1',1,2,16**(.75)],['S1',1,5,Math.log10(100000)],['S1',1,6,Math.log10(1000)-Math.log10(10)],['S1',1,8,20+18-7],['S1',1,9,`${84*3/7} and ${84*4/7}`],['S1',3,1,'124°'],['S1',3,3,Math.sqrt(17**2-8**2)],['S1',3,6,`${4**2*5}π cubic units`],
 ['S2',1,3,'1/3'],['S2',1,6,`${Number((200*1.05**2).toFixed(1))} units`],['S2',2,3,3*(6-4)],['S2',2,6,Math.hypot(6,8)],['S2',2,9,`${(35+180)%360}°`],['S2',3,3,'4/3'],['S2',3,9,'1/36'],
 ['S3',2,1,6*5/2],['S3',2,2,'√37'],['S3',2,3,'90°'],['S3',2,6,`${6*5**2} cm², ${5**3} cm³`],['S3',3,6,`Width ${60/12}, perimeter ${2*(12+60/12)}`]
];
test('82 representative objective-specific numeracy and mathematics answers match independent calculations and known results',()=>{
 assert.equal(cases.length,82);
 for(const [code,term,week,expected] of cases){
  const unit=getWeeklyLesson(grade(code),term,week,'M');
  assert.ok(unit, code+' '+term+' '+week);
  assert.equal(unit.checks[0].answer.trim().replace(/\.$/,''),fmt(expected),unit.id+': '+unit.checks[0].question);
 }
});
test('term self-assessment retains exact linked question and keyed answer in weekly sequence',()=>{
 for(const level of GRADES)for(const term of [1,2,3]){
  const review=getTermReview(level,term);
  for(let i=0;i<20;i++){
   const unit=getWeeklyLesson(level,term,1+Math.floor(i/2),i%2?'L':'M');
   assert.equal(review[i].id,unit.id);
   assert.equal(review[i].question,unit.checks[0].question);
   assert.equal(review[i].answer,unit.checks[0].answer);
  }
 }
});
