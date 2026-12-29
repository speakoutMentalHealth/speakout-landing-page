import {courses} from './catalogue.js';
import {bank,extend} from './enrich.js';
import {entry} from './maths.js';
import {corePaper} from './core.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=process.argv[2];
assert(root&&root.startsWith('/')&&!fs.existsSync(root),'Choose a fresh absolute directory outside the website');
fs.mkdirSync(root,{recursive:true});
let total=0,math=0,prompts=new Set,review=['Class,Subject,Term,Weeks,Recognition,Written,Entry challenge,Outcome evidence,Educator,Status'];
for(const c of courses){
 const nursery=c.grade.startsWith('Nursery'),rows=bank(c),q=entry(c);
 for(let i=0;i<10;i++)assert(extend(c,i).steps.length>=3);
 const items=rows.map(({mode,week,...x})=>x),written=c.paper.length?c.paper:corePaper(c);
 const dir=[c.grade,c.subject,'Term '+c.term].map(s=>s.replace(/[^a-z0-9]+/gi,'_')).join('/');
 const dest=root+'/'+dir;
 assert(!fs.existsSync(dest+'/bank.json'));fs.mkdirSync(dest,{recursive:true});
 if(nursery){
  assert(!rows.length);
  fs.writeFileSync(dest+'/observation.txt',c.units.map(x=>x.practice+'\nAdult guide — '+x.answer).join('\n\n'));
 }else{
  assert(new Set(rows.map(q=>q.week)).size>=5);
  if(q){math++;assert(Number.isFinite(q.numeric));}
  for(let x of written)items.push({type:'theory',question:x.question,points:x.marks});
  assert(items.length<=40&&items.length>5);
  for(let x of items){
   assert(x.question.length<=600&&x.points>0);
   if(x.options)assert(x.options[x.answer]&&new Set(x.options.map(y=>y.trim().toLowerCase())).size===4)
  }
  fs.writeFileSync(dest+'/bank.json',JSON.stringify(items,null,2));
  fs.writeFileSync(dest+'/teacher.txt',[c.grade,c.subject,'Term '+c.term,'Public practice only. Discard ambiguous or overlapping items. Never use for high-stakes assessment.',...written.map((x,i)=>'Written '+(i+1)+' • '+x.marks+' marks\n'+x.question+'\n'+x.answer)].join('\n\n'));
 }
 total+=rows.length;rows.forEach(x=>prompts.add(x.question));
 review.push([c.grade,c.subject,c.term,10,rows.length,nursery?0:written.length,q?'Yes':'No','','','Pending'].map(x=>JSON.stringify(x)).join(','));
}
fs.writeFileSync(root+'/coverage.csv',review.join('\n'));
console.log({total,distinct:prompts.size,math});
