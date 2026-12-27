import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {academyNativeWorkspace,ACADEMY_PAGE_SIZE,ACADEMY_PREVIEW_STATUS} from '../workers/platform-api/src/academy-native-access.js';
import {parseCatalogue,parseLesson} from '../apps/community-mobile/src/academy-api.ts';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const source=JSON.parse(read('workers/platform-api/private/academy-native-lessons.json'));
const approved={uid:'synthetic',profile:{status:'approved',role:'student'}};
const req={action:'catalogue',page:0,search:'',level:'',subject:''};
const call=async (data,user=approved,native=source,enabled=true)=>{
  const response=academyNativeWorkspace(user,data,native,enabled);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  return {status:response.status,body:await response.json()};
};

test('shared Academy policy and staging fence reject public, unapproved, and production access',async()=>{
  for(const profile of [null,{status:'pending'},{status:'suspended'},{status:'rejected'},{approved:true},{status:'Approved'}]){
    const r=await call(req,{profile});assert.equal(r.status,403);assert.deepEqual(Object.keys(r.body),['error']);
  }
  assert.equal((await call(req,approved,source,false)).status,404);
  // Existing protected Academy web policy is approved-only, not a new school/guardian grant.
  for(const role of ['student','parent','teacher','school_admin','admin','volunteer'])assert.equal((await call(req,{profile:{status:'approved',role}})).status,200);
});
test('all real protected lesson entries preserve source content and review state in native parser',async()=>{
  const result=await call(req);assert.equal(result.status,200);
  const rows=parseCatalogue(result.body,req);
  assert.equal(rows.total,source.lessons.length);assert.equal(result.body.reviewStatus,ACADEMY_PREVIEW_STATUS);
  const all=[];
  for(let page=0;page*ACADEMY_PAGE_SIZE<rows.total;page++){
    const r=await call({...req,page});all.push(...parseCatalogue(r.body,{...req,page}).items);
  }
  assert.deepEqual(all.map(l=>l.id),source.lessons.map(l=>l.id));
  for(const real of source.lessons){
    const r=await call({action:'lesson',lessonId:real.id});assert.equal(r.status,200,real.id);
    const detail=parseLesson(r.body,real.id);
    assert.equal(detail.title,real.title.trim());assert.equal(detail.level,real.level.trim());
    assert.equal(detail.subject,real.subject.trim());assert.equal(detail.objective,real.objective.trim());
    assert.deepEqual(detail.sections,real.sections.map(s=>({heading:s.heading.trim(),text:s.text.trim()})));
    assert.deepEqual(detail.questions,real.questions.map(q=>({prompt:q.prompt.trim(),choices:q.choices.map(c=>c.trim()),answer:q.answer,explanation:q.explanation.trim()})));
    for(const key of ['video','review','rights','curriculum','media','facilitator','courseAssessments','reviewer','evidenceUrl'])assert.equal(Object.hasOwn(r.body.lesson,key),false,key);
  }
});
test('server catalogue filters, bounded pagination and no raw lesson bodies in catalogue',async()=>{
  const first=source.lessons[0];
  const filtered=await call({...req,level:first.level,subject:first.subject});assert.equal(filtered.status,200);
  assert.ok(filtered.body.items.every(item=>item.subject===first.subject&&item.level===first.level));
  assert.ok(filtered.body.items.some(item=>item.id===first.id));
  const search=await call({...req,search:first.title.toUpperCase()});assert.ok(search.body.items.some(item=>item.id===first.id));
  assert.equal((await call({...req,search:'not-a-real-lesson-67219'})).body.total,0);
  assert.equal((await call({...req,page:100})).body.items.length,0);
  const rows=Array.from({length:53},(_,i)=>({...first,id:'synthetic-'+i}));
  for(const [page,count] of [[0,24],[1,24],[2,5],[3,0]]){
    const r=await call({...req,page},approved,{...source,lessons:rows});assert.equal(r.body.items.length,count);
    assert.ok(r.body.items.every(item=>!Object.hasOwn(item,'sections')&&!Object.hasOwn(item,'questions')));
  }
});
test('reject unsupported actions, forged context, malformed IDs and unsafe corpus',async()=>{
  for(const data of [null,{action:'write'},{...req,userId:'other'},{...req,__supportSchoolId:'test'},{...req,page:-1},{...req,search:'x'.repeat(121)},{action:'lesson',lessonId:'../secret'},{action:'lesson',lessonId:source.lessons[0].id,uid:'other'}])assert.equal((await call(data)).status,400);
  assert.equal((await call({action:'lesson',lessonId:'missing-lesson'})).status,404);
  for(const data of [{...source,schemaVersion:3},{...source,status:'published'},{...source,lessons:[source.lessons[0],source.lessons[0]]}])assert.equal((await call(req,approved,data)).status,503);
  const l=source.lessons[0],corrupt={...l,questions:[{...l.questions[0],answer:999}]};
  assert.equal((await call({action:'lesson',lessonId:l.id},approved,{...source,lessons:[corrupt]})).status,503);
});
test('worker dispatch requires staging and existing authenticated profile, and PWA excludes protected Academy data',()=>{
  const worker=read('workers/platform-api/src/index.js'),route=worker.slice(worker.indexOf('if(path==="/v1/academy-workspace/native")'),worker.indexOf('if(path==="/v1/academy-workspace/page")'));
  assert.match(route,/FIREBASE_PROJECT_ID!=="speakout-portal-staging"/);assert.match(route,/await authenticatedUser\(request,env\)/);assert.match(route,/canEnterAcademyWorkspace\(user.profile\)/);
  assert.match(worker,/academy-workspace\/native"\)Object.assign\(headers,\{"cache-control":"private, no-store"\}/);
  const sw=read('community-sw.js'),page=read('community-departments.html');
  assert.match(page,/href="school-without-walls.html"/);assert.match(read("community-curriculum.html"),/href="pages\/academy-native-catalogue.html"/);assert.doesNotMatch(sw,/academy-native-catalogue|academy-workspace\/native|academy-native-lessons\.json/);
  const intro=read('pages/academy-native-catalogue.html');assert.match(intro,/data-academy-access="workspace"/);
});
