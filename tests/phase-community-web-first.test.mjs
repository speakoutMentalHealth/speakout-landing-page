import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {GRADES,GRADE_GROUPS,LESSONS,offerings,countSubject,filterLessons,getLesson,TRADE,PATHWAYS,SOURCES} from '../js/community-curriculum-model.js';
import {ORIGINAL_UNITS} from '../js/community-curriculum-data.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const departments=['reception','academy','library','children','wellbeing','welfare','media','events','contribution','recreation'];
test('ten differentiated static public entrances and preserved directory service journeys',()=>{
 const home=read('community.html'),titles=new Set(),images=new Set();
 for(const slug of departments){
  const path='entrances/'+slug+'.html',html=read(path);
  assert.ok(home.includes('href="'+path+'"'),slug);
  assert.match(html,new RegExp('data-department="'+slug+'"'));
  const headline=html.match(/<h1 id="entrance-title">([^<]+)<\/h1>/)?.[1],image=html.match(/class="hero-art"><img src="([^"]+)"/)?.[1];
  assert.ok(headline&&image,slug);titles.add(headline);images.add(image);
  assert.ok(existsSync(new URL(image,new URL(path,root))),image);
  for(const href of html.matchAll(/href="([^"#]+)(?:#[^"]*)?"/g)){
   if(/^https:\/\//.test(href[1]))continue;
   assert.ok(existsSync(new URL(href[1],new URL(path,root))),slug+': '+href[1]);
  }
  assert.match(html,/Skip to main content/);assert.match(html,/aria-label="Breadcrumb"/);
  assert.equal([...html.matchAll(/class="door"/g)].length,3);
  assert.match(html,/<script type="module" src="\.\.\/js\/account-controls\.js"><\/script>/);
  assert.match(html,/data-no-sign-in-metrics/);assert.match(html,/data-account-slot/);assert.doesNotMatch(html,/<form|<iframe/);
 }
 assert.equal(titles.size,10);assert.equal(images.size,10);
 assert.equal((home.match(/data-department="/g)||[]).length,10);
 assert.match(home,/href="community-curriculum.html"/);
 assert.match(read('school-without-walls.html'),/href="community-curriculum.html"/);
});
test('original content and public supplementary packs have valid, nonduplicate IDs, no approval claims and meaningful independent practice',()=>{
 assert.equal(GRADES.length,15);assert.equal(GRADE_GROUPS.length,5);
 assert.equal(ORIGINAL_UNITS.length,192);assert.equal(LESSONS.length,238);
 assert.equal(LESSONS.filter(x=>x.kind==='pack').length,46);
 assert.equal(new Set(LESSONS.map(x=>x.id)).size,LESSONS.length);
 const unique=new Set();
 for(const lesson of ORIGINAL_UNITS){
  assert.ok(GRADES.includes(lesson.grade));assert.ok([1,2,3].includes(lesson.term));
  assert.equal(lesson.reviewStatus,'educator-review-pending');assert.equal(lesson.alignment,'subject-framework-only');
  for(const field of ['explanation','example','practice','answer','activity'])assert.ok(lesson[field].length>=15,lesson.id+':'+field);
  assert.ok(lesson.explanation!==lesson.example&&lesson.practice!==lesson.answer);assert.ok(!unique.has(lesson.explanation));unique.add(lesson.explanation);
  assert.ok(offerings(lesson.grade).flatMap(g=>g.subjects).includes(lesson.subject),lesson.id);
 }
 for(const grade of GRADES)for(const term of [1,2,3]){
  const units=ORIGINAL_UNITS.filter(x=>x.grade===grade&&x.term===term);
  assert.ok(units.length>=2,grade+' term '+term);
 }
 for(const item of LESSONS.filter(x=>x.kind==='pack'))assert.equal(item.reviewStatus,'educator-review-pending');
});
test('curriculum filter and coverage reflect actual lesson availability, including unfilled choices',()=>{
 assert.equal(filterLessons({grade:'Primary 1',subject:'Mathematics',term:'2'}).length,1);
 assert.equal(filterLessons({grade:'SS 3',subject:'Physics',term:'1'}).length,1);
 assert.equal(filterLessons({grade:'Primary 5',term:'supplementary'}).length,4);
 assert.equal(filterLessons({grade:'SS 1',subject:'French'}).length,0);
 assert.equal(countSubject('SS 1','French'),0);
 assert.equal(TRADE.length,6);assert.deepEqual(Object.keys(PATHWAYS),['Science','Humanities','Business']);
 assert.ok(offerings('JSS 1').some(g=>g.subjects.includes('Digital Technologies')));
 assert.ok(offerings('Primary 4').some(g=>g.subjects.includes('Basic Digital Literacy')));
 assert.ok(offerings('SS 1').some(g=>g.subjects.includes('Citizenship and Heritage Studies')));
 assert.ok(Object.values(SOURCES).every(s=>s.startsWith('https://')));
 assert.match(getLesson('p4-t2-mathematics').answer,/2\/3/);
 assert.equal(filterLessons({grade:'Primary 5',query:'fraction'}).length>=1,true);
});
test('curriculum studio stays public, explicit about its limits, and isolated from identity or protected data',()=>{
 const page=read('community-curriculum.html'),js=read('js/community-curriculum.js'),model=read('js/community-curriculum-model.js'),worker=read('community-sw.js');
 assert.match(page,/not certified, educator-approved or a complete NERDC outcome map/);
 assert.match(page,/Nursery levels are flexible readiness groupings/);
 assert.match(js,/textContent/);assert.match(js,/reveal after practice/);
 assert.doesNotMatch(js+model,/innerHTML|localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|firebase|Authorization/);
 for(const path of ['community-curriculum.html','css/pages/community-curriculum.css','css/pages/community-entrance.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-curriculum-data.js'])assert.ok(worker.includes("'"+path+"'"),path);
 assert.match(read('community-offline.html'),/href="community-curriculum.html"/);
});
