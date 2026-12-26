import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {eligibleMarker,eligibleMarkers,studyPlanIds} from '../js/community-signature-study-policy.js';
import {LESSON_SLOT} from '../js/community-study-progress-model.js';
import {createPassportController} from '../js/community-passport-controller.js';
import {academyDestination} from '../js/academy-return.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('private practice uses only existing eligible markers and never adds pathway or faith records',()=>{
 const ids=[...LESSON_SLOT.keys()],allowed=eligibleMarkers(ids);assert.equal(ids.length,6840);assert.equal(allowed.length,6660);
 const id='weekly-p1-t1-m-w1';assert.ok(eligibleMarker(id));assert.ok(studyPlanIds(LESSON_SLOT.get(id).planId).includes(id));
 assert.deepEqual(eligibleMarkers([id,id,'unknown']),[id]);
 for(const [key,slot] of LESSON_SLOT)if(/religious|islamic|christian|nigerian-language/i.test(slot.planId))assert.equal(eligibleMarker(key),false);
 assert.equal(academyDestination('/community-member-classroom.html'),'community-member-classroom.html');
 assert.equal(academyDestination('/community-member-classroom.html?uid=other'),'');
 assert.equal(academyDestination('/community-member-classroom.html#primary-1'),'');
 assert.doesNotMatch(read('community-sw.js'),/community-member-classroom\.html|community-member-classroom\.js|community-signature-study-policy\.js/);
 assert.match(read('firebase.json'),/"source": "\/community-member-classroom.html",[\s\S]*?"private, no-store"/);
 assert.match(read('community-school-partners.html'),/Production exam delivery remains disabled/);
});
test('Passport practice summary is on demand and cannot survive role or account invalidation',async()=>{
 let user={uid:'student-a',getIdToken:async()=> 'synthetic-token'},profile={role:'student',status:'approved'},reads=0,rendered;
 const c=createPassportController({host:'speakout-portal-staging.web.app',currentUser:()=>user,readProfile:async()=>profile,available:()=>true,readStudy:async()=>{reads++;return 7;},render:r=>rendered=r,request:async()=>Response.json({progress:[],certificates:[],externalCredentials:[]})});
 await c.refresh();assert.equal(reads,0);await c.refresh({includeStudy:true});assert.equal(reads,1);assert.equal(rendered.study,7);
 profile={role:'teacher',status:'approved'};await c.refresh({includeStudy:true});assert.equal(reads,1);assert.equal(rendered.state,'other-role');
 c.clear();assert.deepEqual(rendered,{state:'hidden'});
});
