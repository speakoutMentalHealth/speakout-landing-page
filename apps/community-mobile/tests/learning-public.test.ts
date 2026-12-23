import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEPARTMENTS,isActivityAllowed,parseDepartmentLink,type ActivityId} from '../src/community.ts';
import {WORKSPACES,BROWSER_SERVICES,ACTIVITY_INFO} from '../src/department-workspaces.ts';
import {LESSONS,LABS,practice,checkUnderstanding,fractionModel,balanceModel,circuitModel,logicModel,filterResources,RESOURCE_INDEX,resourceUrl,DEFAULT_PLAN,planCommunity} from '../src/learning-public.ts';

test('all ten native department workspaces offer only their approved activity and browser destinations',()=>{
 assert.equal(Object.keys(WORKSPACES).length,10);
 for(const d of DEPARTMENTS){
  const w=WORKSPACES[d.id];assert.ok(w.services.length>=2,d.id);assert.ok(w.title&&w.description);
  for(const activity of Object.keys(ACTIVITY_INFO) as ActivityId[]){
   const allowed=(w.activities as readonly ActivityId[]).includes(activity);
   assert.equal(isActivityAllowed(d.id,activity),allowed,d.id+' '+activity);
   assert.deepEqual(parseDepartmentLink('speakout-community-dev://department/'+d.id+'/activity/'+activity),allowed?{tab:'explore',department:d.id,activity}:null);
  }
  for(const service of w.services){
   const url=new URL(BROWSER_SERVICES[service].url);
   assert.equal(url.protocol,'https:');assert.ok(['speakoutmentalhealth.org','mindcheck.speakoutmentalhealth.org'].includes(url.hostname));assert.equal(url.search,'');assert.equal(url.hash,'');
  }
 }
 for(const bad of ['academy/activity/unknown','academy/activity/guided-study?token=secret','academy/activity/guided-study#id','children/activity/virtual-labs','admin/activity/guided-study','__proto__/activity/guided-study','academy/activity/%67uided-study','academy/activity/guided-study/']){
  assert.equal(parseDepartmentLink('speakout-community-dev://department/'+bad),null,bad);
 }
});
test('all existing guided examples and virtual lab questions return correct feedback without storing scores',()=>{
 assert.equal(LESSONS.length,3);assert.equal(LABS.length,4);
 for(const l of LESSONS)for(let i=0;i<l.choices.length;i++)assert.deepEqual(practice(l.id,i),{correct:i===l.answer,explanation:l.why});
 for(const l of LABS)for(let i=0;i<l.choices.length;i++)assert.deepEqual(checkUnderstanding(l.id,i),{correct:i===l.answer,explanation:l.explanation});
 assert.throws(()=>practice('unknown',0),RangeError);assert.throws(()=>checkUnderstanding('logic',3),RangeError);
});
test('interactive laboratory calculations respect bounded inputs and exact expected outputs',()=>{
 assert.deepEqual(fractionModel(4,2),{parts:4,selected:2,numerator:1,denominator:2,percent:50});
 assert.equal(fractionModel(12,0).denominator,1);assert.equal(fractionModel(12,12).numerator,1);
 assert.equal(balanceModel(4,2,2,4).tilt,'balanced');assert.equal(balanceModel(5,2,2,4).tilt,'left');assert.equal(balanceModel(1,1,10,5).tilt,'right');
 assert.deepEqual(circuitModel(6,3,true),{voltage:6,resistance:3,closed:true,current:2,power:12});assert.equal(circuitModel(6,3,false).current,0);
 for(const a of [0,1])for(const b of [0,1]){assert.equal(logicModel('AND',a,b).output,a&b);assert.equal(logicModel('OR',a,b).output,a|b);assert.equal(logicModel('XOR',a,b).output,a^b);assert.equal(logicModel('NOT',a,b).output,1-a);assert.equal(logicModel('NOT',a,b).b,null)}
 for(const fn of [()=>fractionModel(0,0),()=>fractionModel(4,5),()=>balanceModel(11,1,1,1),()=>circuitModel(6,0,true),()=>logicModel('AND',2,0)])assert.throws(fn,RangeError);
});
test('public resource index preserves unpublished-review labels, filters offline and restricts guardian discovery',()=>{
 assert.equal(RESOURCE_INDEX.length,16);assert.equal(new Set(RESOURCE_INDEX.map(x=>x.id)).size,16);
 assert.equal(filterResources('mathematics','All').length,4);
 assert.equal(filterResources('weather','Primary 4–6').length,1);
 assert.equal(filterResources('not-found','All').length,0);
 const child=filterResources('','All',true);
 assert.equal(child.length,5);assert.ok(child.every(x=>['Nursery','Primary 1–3'].includes(x.level)));
 assert.equal(filterResources('','SS 1–3',true).length,0);
 for(const r of RESOURCE_INDEX){assert.equal(r.review_status,'unreviewed');assert.equal(resourceUrl(r.id),'https://speakoutmentalhealth.org/'+r.resource_url);assert.match(r.resource_url,/^[a-z-]+\.html$/)}
 assert.equal(resourceUrl('https://example.com'),undefined);
});
test('community planner maintains the existing bounded capacity model without a real booking',()=>{
 assert.equal(planCommunity(DEFAULT_PLAN).learners,90);
 assert.deepEqual(planCommunity({...DEFAULT_PLAN,minutes:60,sessionMinutes:120}),{daily:0,weeklySlots:0,learners:90,minimumSessionsPerGroup:0,groupsWithExtraSession:0,minutesPerGroup:0});
 assert.throws(()=>planCommunity({...DEFAULT_PLAN,groups:0}),RangeError);
});
