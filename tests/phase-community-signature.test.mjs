import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GRADES,LESSONS,offerings,getWeeklyLesson,getSubjectWeeklyLesson,getSubjectPathways} from '../js/community-curriculum-model.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Every mapped class, subject and selectable pathway contains all thirty weekly lessons',()=>{
 let combinations=0,units=0;const ids=new Set();
 assert.equal(GRADES.length,15);assert.equal(LESSONS.length,9422);
 for(const grade of GRADES){
  const core=grade.startsWith('Nursery')?['Early numeracy','Language and communication']:grade.startsWith('SS ')?['General Mathematics','English Language']:['Mathematics','English Studies'];
  const subjects=[...new Set(offerings(grade).flatMap(g=>g.subjects))].filter(s=>s!=='One trade subject');
  for(const subject of subjects){
   const choices=getSubjectPathways(grade,subject),paths=choices.length?choices.map(x=>x.id):[null];
   for(const path of paths){combinations++;
    for(const term of [1,2,3])for(let week=1;week<=10;week++){
     const strand=subject===core[0]?'M':subject===core[1]?'L':null;
     const unit=strand?getWeeklyLesson(grade,term,week,strand):getSubjectWeeklyLesson(grade,subject,term,week,path);
     assert.ok(unit,[grade,subject,path,term,week].join('|'));
     assert.equal(unit.grade,grade);assert.equal(unit.term,term);assert.equal(unit.week,week);
     for(const field of ['title','explanation','example','practice','answer'])assert.ok(unit[field]?.trim(),unit.id+' '+field);
     assert.ok(!ids.has(unit.id),unit.id);ids.add(unit.id);units++;
    }
   }
  }
 }
 assert.equal(combinations,282);assert.equal(units,8460);
});
test('Community, campus, and classroom use the canonical public routes',()=>{
 const home=read('index.html'),community=read('community.html'),campus=read('school-without-walls.html');
 assert.match(home,/class="pilot-action pilot-primary" href="community.html"/);
 const features=[...community.matchAll(/class="feature" href="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(features,['school-without-walls.html','library-welcome.html','community-skills.html','mindcheck-community.html']);
 for(const p of ['community-school-partners.html','community-digital-inclusion.html','community-contribution.html'])assert.ok(community.includes('href="'+p+'"'),p);
 assert.ok(campus.includes('href="education-vision.html"'));
 assert.match(campus,/class="campus-destination campus-classroom" href="community-curriculum.html"/);
 assert.match(campus,/class="campus-tertiary-entry" href="auth.html\?communityEntry=tertiary#login"/);
 assert.match(read('community-curriculum.html'),/href="auth.html\?communityEntry=tertiary#login"/);
 for(const p of ['community-skills.html','community-school-partners.html','community-digital-inclusion.html','campus-tertiary.html']){
  const h=read(p);assert.match(h,/href="community.html"/);assert.match(h,/data-account-slot/);assert.doesNotMatch(h,/<form\b|<iframe\b|fetch\(/);
 }
 assert.match(read('community-school-partners.html'),/href="school-register.html"/);
 assert.match(read('community-school-partners.html'),/href="auth.html#login"/);
});
test('The course player keeps pathway choices and notes in memory',()=>{
 const h=read('community-classroom.html'),js=read('js/community-classroom.js'),worker=read('community-sw.js');
 assert.match(h,/data-signature-player="20261226-course-player"/);
 assert.match(js,/const visitNotes=new Map\(\)/);assert.match(js,/visitNotes.clear\(\)/);
 assert.match(js,/signature-outline-button/);assert.match(js,/signature-step/);
 assert.doesNotMatch(js,/localStorage|sessionStorage|indexedDB|fetch\(/);
 assert.match(js,/LESSONS.filter\(item=>!item.pathway\)/);
 assert.match(worker,/PLAYER_QUERY='\?v=20261226-player1'/);
});
