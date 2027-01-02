import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {GRADES,GRADE_GROUPS,LESSONS,offerings,countSubject,filterLessons,getLesson,TRADE,PATHWAYS,SOURCES,WEEKLY_PLANS,EXTENDED_UNITS,getTermPlan,getWeeklyLesson,getTermReview,CORE_PRACTICE_UNITS,SUBJECT_STARTERS,WEEKLY_UNITS,getSubjectTerm,getSubjectPathways} from '../js/community-curriculum-model.js';
import {ORIGINAL_UNITS} from '../js/community-curriculum-data.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const departments=['reception','academy','library','children','wellbeing','welfare','media','events','contribution','recreation'];
test('ten differentiated static public entrances and preserved directory service journeys',()=>{
 const home=read('community.html'),directory=read('community-departments.html'),titles=new Set(),images=new Set();
 for(const slug of departments){
  const path='entrances/'+slug+'.html',html=read(path);
  const canonical=JSON.parse(read('data/community-journey-map.json')).canonicalDepartments[slug];
  assert.ok(directory.includes('href="'+canonical+'"'),slug);
  assert.match(html,new RegExp('data-department="'+slug+'"'));
  const headline=html.match(/<h1 id="entrance-title">([^<]+)<\/h1>/)?.[1],image=html.match(/class="hero-art"><img src="([^"]+)"/)?.[1];
  assert.ok(headline&&image,slug);titles.add(headline);images.add(image);
  assert.ok(existsSync(new URL(image,new URL(path,root))),image);
  for(const href of html.matchAll(/href="([^"#]+)(?:#[^"]*)?"/g)){
   if(/^https:\/\//.test(href[1]))continue;
   assert.ok(existsSync(new URL(href[1],new URL(path,root))),slug+': '+href[1]);
  }
  assert.match(html,/Skip to main content/);assert.match(html,/aria-label="Breadcrumb"/);
  const resource=read('entrances/'+slug+'-resources.html'),activity=read('entrances/'+slug+'-activity.html'),related=read('entrances/'+slug+'-related.html');
  assert.equal([...html.matchAll(/class="door"/g)].length,3);
  for(const suffix of ['resources','activity','related'])assert.ok(html.includes('href="'+slug+'-'+suffix+'.html"'));
  assert.equal([...resource.matchAll(/class="resource-card"/g)].length,6);assert.match(resource,/id="department-toolkit"/);
  assert.equal([...activity.matchAll(/class="station-card"/g)].length,3);assert.equal([...related.matchAll(/class="related-card"/g)].length,3);
  assert.match(html,/<script type="module" src="\.\.\/js\/account-controls\.js"><\/script>/);
  assert.match(html,/data-no-sign-in-metrics/);assert.match(html,/data-account-slot/);assert.doesNotMatch(html,/<form|<iframe/);
 }
 assert.equal(titles.size,10);assert.equal(images.size,10);
 assert.equal((directory.match(/data-department="/g)||[]).length,10);
 assert.match(home,/href="community-departments.html"/);assert.match(home,/href="school-without-walls.html"/);assert.doesNotMatch(home,/href="community-curriculum.html"/);
 assert.match(read('school-without-walls.html'),/href="structured-school.html"/);
});
test('original content and public supplementary packs have valid, nonduplicate IDs, no approval claims and meaningful independent practice',()=>{
 assert.equal(GRADES.length,15);assert.equal(GRADE_GROUPS.length,5);
 assert.equal(ORIGINAL_UNITS.length,192);assert.equal(LESSONS.length,9422);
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
 assert.equal(filterLessons({grade:'Primary 1',subject:'Mathematics',term:'2'}).length,11);
 assert.equal(filterLessons({grade:'SS 3',subject:'Physics',term:'1'}).length,12);
 assert.equal(filterLessons({grade:'Primary 5',term:'supplementary'}).length,4);
 assert.equal(filterLessons({grade:'SS 1',subject:'French'}).length,33);
 assert.equal(countSubject('SS 1','French'),33);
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
 assert.match(page,/not certified or a complete NERDC outcome map/);
 assert.match(page,/Nursery levels are flexible readiness groupings/);
 assert.match(js,/textContent/);assert.match(js,/reveal after practice/);
 assert.doesNotMatch(js+model,/innerHTML|localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|firebase|Authorization/);
 for(const path of ['css/pages/community-curriculum.css','css/pages/community-entrance.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-curriculum-data.js','js/community-weekly-data.js','js/community-teaching-visuals.js'])assert.ok(worker.includes("'"+path+"'"),path);
 assert.doesNotMatch(read('community-offline.html'),/href="community-curriculum.html"/);assert.match(read('community-offline.html'),/href="structured-school.html"/);assert.ok(!worker.includes("'community-curriculum.html'"));
});

test('45 proposed core term plans are complete as plans, with explicit extended lesson links and no false review claims',()=>{
 assert.equal(WEEKLY_PLANS.length,45);assert.equal(EXTENDED_UNITS.length,157);assert.equal(EXTENDED_UNITS.reduce((s,x)=>s+x.checks.length,0),407);
 assert.equal(WEEKLY_PLANS.reduce((s,p)=>s+2*p.weeks.length,0),900);
 let anchors=0;
 for(const grade of GRADES)for(const term of [1,2,3]){
  const plan=getTermPlan(grade,term);assert.ok(plan);assert.deepEqual(plan.weeks.map(w=>w.week),[1,2,3,4,5,6,7,8,9,10]);
  assert.equal(new Set(plan.weeks.map(w=>w.math)).size,10);assert.equal(new Set(plan.weeks.map(w=>w.language)).size,10);
  for(const strand of ['M','L']){const linked=plan.weeks.map(w=>getWeeklyLesson(grade,term,w.week,strand)).filter(Boolean);assert.equal(linked.length,10);anchors+=linked.length;assert.ok(linked.every(x=>x.checks.length>=2));}
  const review=getTermReview(grade,term);assert.equal(review.length,20);for(const c of review)assert.ok(c.question&&c.answer&&getLesson(c.id));
 }
 assert.equal(anchors,900);
 for(const unit of EXTENDED_UNITS){assert.equal(unit.reviewStatus,'educator-review-pending');assert.equal(unit.alignment,'subject-framework-only');assert.ok(offerings(unit.grade).flatMap(g=>g.subjects).includes(unit.subject));assert.ok(unit.explanation.length>100);assert.ok(unit.example.length>25);assert.ok(unit.activity.length>20);assert.ok(unit.checks.every(c=>c.question!==c.answer&&c.question&&c.answer));}
});
test('visual aids map to real lessons, and service pages provide direct practical resource routes',async()=>{
 const {VISUAL_IDS}=await import('../js/community-teaching-visuals.js');assert.equal(VISUAL_IDS.length,173);assert.equal(new Set(VISUAL_IDS).size,173);
 for(const id of VISUAL_IDS)assert.ok(getLesson(id)?.checks?.length,id);
 for(const [slug,page] of [['library','library-welcome.html'],['children','community-kiddies.html'],['wellbeing','mindcheck-community.html'],['welfare','community-welfare.html'],['media','community-media.html'],['events','community-events.html'],['contribution','community-contribution.html']]) assert.ok(read(page).includes('entrances/'+slug+'-resources.html'));
});

test('release assets are explicitly versioned together and revalidated without broad caching',()=>{
 const version='?v=20261223-course6',assets=["css/pages/community-entrance.css", "css/pages/community-curriculum.css", "js/community-curriculum.js", "js/community-curriculum-model.js", "js/community-weekly-data.js", "js/community-teaching-visuals.js", "js/community-core-practice-data.js", "js/community-subject-bank.js", "js/community-course-data.js", "js/community-practice-store.js", "js/community-course-expansion-data.js"],page=read('community-curriculum.html'),worker=read('community-sw.js'),hosting=JSON.parse(read('firebase.json')).hosting;
 assert.ok(page.includes(assets[0]+version));
 for(const asset of assets.slice(1,3))assert.ok(page.includes(asset+"?v=20261230-reviewed013"));
 assert.ok(read('js/community-curriculum.js').includes('./'+assets[3].split('/').pop()+'?v=20261225-pathways1'));
 for(const asset of [assets[5],assets[9]])assert.ok(read('js/community-curriculum.js').includes('./'+asset.split('/').pop()+version));
 for(const asset of [assets[4],assets[6],assets[7],assets[8],assets[10]])assert.ok(read('js/community-curriculum-model.js').includes('./'+asset.split('/').pop()+version));
 for(const slug of departments)assert.ok(read('entrances/'+slug+'.html').includes(assets[0]+version));
 assert.ok(worker.includes("RELEASE_QUERY = '"+version+"'"));
 for(const route of ['community-curriculum.html','entrances/**',...assets,'js/community-entrance-activity.js']){
  const header=hosting.headers.find(h=>h.source==='/'+route)?.headers.find(h=>h.key==='Cache-Control');
  assert.match(header?.value||'',/max-age=0/);
 }
 assert.equal(getWeeklyLesson('SS 2',3,7,'M').title,'Estimate mean from grouped data');
});

test('all actual class/subject offerings now have term resources, but the trade selector is not a course',()=>{
 assert.equal(CORE_PRACTICE_UNITS.length,810);assert.equal(WEEKLY_UNITS.length,900);
 assert.equal(SUBJECT_STARTERS.length,657);assert.equal(new Set(SUBJECT_STARTERS.map(x=>x.sourceModule)).size,171);
 let count=0;
 for(const grade of GRADES)for(const subject of new Set(offerings(grade).flatMap(g=>g.subjects))){
  if(subject==='One trade subject')continue;
  count++;
  const choices=getSubjectPathways(grade,subject);
  for(const term of [1,2,3])for(const pathway of choices.length?choices.map(c=>c.id):[null])assert.ok(getSubjectTerm(grade,subject,term,pathway).length,grade+' '+subject+' '+term);
 }
 assert.equal(count,249);
 for(const u of CORE_PRACTICE_UNITS){assert.equal(u.format,'focused-practice');assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.title,getTermPlan(u.grade,u.term).weeks[u.week-1][u.strand==='M'?'math':'language']);assert.equal(u.checks.length,2);}
 for(const u of SUBJECT_STARTERS){assert.equal(u.format,'subject-starter');assert.equal(u.reviewStatus,'educator-review-pending');assert.equal(u.week,null);assert.ok(u.sourceModule&&u.checks.length===2);}
});
test('public practice interaction has no durable or account state and entries use real linked destinations',()=>{
 const js=read('js/community-entrance-activity.js');
 assert.doesNotMatch(js,/fetch\(|localStorage|sessionStorage|indexedDB|document\.cookie|firebase|innerHTML/);
 assert.match(js,/aria-pressed/);
 for(const slug of departments){const html=read('entrances/'+slug+'-activity.html');assert.equal([...html.matchAll(/data-correct="true"/g)].length,3);assert.match(html,/js\/community-entrance-activity\.js\?v=20261223-course6/);}
});
