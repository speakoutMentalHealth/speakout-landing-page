import {courses} from './catalogue.js';
import {corePaper} from './core.js';
import {projects} from './projects.js';
import assert from 'node:assert/strict';
const rows=[['Class','Subject or pathway','Term','Weeks','Examples under 70 characters (weeks)','Explanations under 100 characters (weeks)','Assessment type','Separate tasks','NERDC edition and outcome','Reviewer','Review date','Pilot evidence','Status']];
assert.equal(courses.length,846);
assert.equal(new Set(courses.map(c=>[c.grade,c.subject,c.term].join('|'))).size,846);
for(const c of courses){
 const early=c.grade.startsWith('Nursery'),tasks=c.paper.length?c.paper:corePaper(c);
 assert.equal(c.units.length,10);assert(projects[c.subject]?.length===2);
 const pool=c.units.filter((_,i)=>!c.paper.length||i%2===0);
 assert.equal(new Set(pool.map(u=>u.example)).size,pool.length);
 for(const u of c.units)assert(u.explanation&&u.example&&u.answer&&u.practice&&u.title);
 for(const q of tasks)assert(q.question&&q.answer&&(early?!q.marks:q.marks>0));
 assert.equal(tasks.length,early&&!c.paper.length?0:5);
 const short=(field,n)=>c.units.filter(u=>u[field].length<n).map(u=>u.week).join(' ');
 rows.push([c.grade,c.subject,c.term,10,short('example',70),short('explanation',100),early?'Adult observation':c.paper.length?'Independent draft':'New practice variant',tasks.length,'','','','','Pending']);
}
console.log(rows.map(row=>row.map(v=>JSON.stringify(String(v))).join(',')).join('\n'))
