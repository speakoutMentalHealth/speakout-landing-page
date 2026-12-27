import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLAN_INDEX,LESSON_SLOT,maxMask,validMask,setMarker,idsForMask,idsForMasks,studyPlanKey} from '../js/community-study-progress-model.js';
import {academyDestination,academyReturn} from '../js/academy-return.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('stable personal study plan slots map precisely to linked weekly objectives',()=>{
 assert.equal(PLAN_INDEX.size,702);
 assert.equal(LESSON_SLOT.size,[...PLAN_INDEX.values()].flat().filter(Boolean).length);
 for(const [planId,ids] of PLAN_INDEX){
  assert.equal(ids.length,planId.includes('-core-')?20:10);
  assert.equal(maxMask(planId),2**ids.length-1);
  for(const [i,id] of ids.entries()){if(!id)continue;assert.deepEqual(LESSON_SLOT.get(id),{planId,slot:i});assert.deepEqual(idsForMask(planId,setMarker(0,planId,i,true)),[id]);}
  assert.deepEqual(idsForMask(planId,maxMask(planId)),ids.filter(Boolean));
 }
 const p=studyPlanKey('JSS 2','Digital Technologies',1),ids=PLAN_INDEX.get(p);
 assert.equal(setMarker(setMarker(1,p,1,true),p,2,true),7);
 assert.deepEqual(idsForMasks([[p,7]]),ids.slice(0,3));assert.equal(setMarker(7,p,1,false),5);
 for(const v of [-1,1024,1.5,'1',null])assert.equal(validMask(p,v),false);
 assert.throws(()=>setMarker(0,p,10,true));assert.throws(()=>setMarker(0,p,1,'yes'));
 assert.throws(()=>setMarker(0,'invalid',0,true));
});
test('private route and its backend never enter public cache and only online approved-owner writes occur',()=>{
 const publicPage=read('community-curriculum.html'),member=read('community-member-curriculum.html'),sw=read('community-sw.js'),shared=read('js/community-curriculum.js'),backend=read('js/community-member-practice-backend.js');
 assert.match(publicPage,/href="community-member-curriculum.html"/);
 assert.match(member,/data-practice-mode="member"/);assert.match(member,/<main id="main" hidden>/);
 assert.match(member,/Enable account practice/);assert.match(member,/Clear term on all devices/);
 assert.doesNotMatch(sw,/community-member-curriculum|community-member-practice|community-study-progress-model/);
 assert.doesNotMatch(shared,/firebase|community-member-practice-backend|fetch\(/);
 assert.match(backend,/getDocFromServer/);assert.match(backend,/getDocsFromServer/);assert.match(backend,/runTransaction/);assert.match(read('js/community-member-session.js'),/clearAccountHints\(\);return signOut\(auth\)/);
 assert.match(backend,/auth.currentUser\?\.uid!==uid/);assert.match(backend,/unreviewed-study-markers-v1/);
 assert.doesNotMatch(backend,/localStorage|sessionStorage|enableIndexedDbPersistence|score:|answer:/);
 assert.equal(academyDestination('/community-member-curriculum.html'),'community-member-curriculum.html');
 assert.equal(academyDestination('/community-member-curriculum.html?next=https://example.test'),'');
 assert.equal(academyReturn('?academyReturn=%2Fcommunity-member-curriculum.html',{status:'pending'}),'');
 assert.equal(academyReturn('?academyReturn=%2Fcommunity-member-curriculum.html',{status:'approved'}),'community-member-curriculum.html');
 const rules=read('firebase/firestore.rules');const section=rules.split('match /communityStudyProgress/{userId}/plans/{planId} {')[1].split('match /schools/')[0];
 const patterns=[...section.matchAll(/planId\.matches\('(\^[^']+\$)'\)/g)].slice(0,15).map(m=>new RegExp(m[1]));
 assert.equal(patterns.length,15);
 for(const id of PLAN_INDEX.keys())assert.equal(patterns.filter(p=>p.test(id)).length,1,id);
 for(const id of ['primary-1-physics-t1','jss-2-unknown-t1','primary-6-core-t4','other-core-t1'])assert.ok(patterns.every(p=>!p.test(id)));
 assert.match(section,/keys\(\)\.hasOnly\(\['kind','mask'\]\)/);
 assert.match(section,/request.auth.uid == userId/);
 assert.equal((rules.match(/collection != "communityStudyProgress"/g)||[]).length,4);assert.match(section,/request.query.limit <= 702/);
 const controller=read('js/community-member-curriculum.js');
 assert.match(controller,/await approved\(user.uid\)/);assert.match(controller,/await readAccountMarkers\(owner\)/);assert.match(controller,/pagehide/);assert.match(controller,/event.persisted/);
});
