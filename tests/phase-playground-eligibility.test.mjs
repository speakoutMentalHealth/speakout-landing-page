import test from "node:test";
import assert from "node:assert/strict";
import {memoryStore,digest} from "./exams-fixture.mjs";
import {PLAYGROUND_COMMUNITIES,playgroundEligibility,playgroundRoomAccess,visiblePlaygroundRooms} from "../workers/platform-api/src/playground-eligibility.js";
async function fixture(role="student"){
 const {get,set}=memoryStore(),uid="member-a",schoolId="school-a",now=1000;
 const profile={role,schoolId,status:"approved",schoolVerificationStatus:"verified",rosterId:"roster-a"};
 const roomId=role==="student"?"playground-junior":role==="parent"?"playground-parents":role==="teacher"?"playground-teachers":"playground-leaders";
 const grant={uid,role,schoolId,active:true,ageVerified:true,ageGroup:role==="student"?"minor":"adult",
 cohort:"junior",guardianPermission:true,rosterId:"roster-a",classLevel:"JSS 2",childId:"child-a",
 programmeId:"programme-a",reviewedBy:"reviewer-a",expiresAt:2000,roomIds:[roomId,"playground-education-connect","playground-facilitators"]};
 await set("users/"+uid,profile);await set("schools/"+schoolId,{status:"approved"});await set("playgroundEligibility/"+uid,grant);
 await set("schoolStudentRoster/roster-a",{schoolId,linkedUserId:uid,status:"active",linkedUserStatus:"approved",classLevel:"JSS 2"});
 await set("users/child-a",{role:"student",schoolId,status:"approved",schoolVerificationStatus:"verified"});
 const linkPath="parentStudentLinks/"+await digest(uid+":child-a");
 await set(linkPath,{parentId:uid,studentId:"child-a",schoolId,status:"approved",reviewSource:"school",
 guardianVerificationVersion:"school-review-v1",reviewedBy:"reviewer-a",approvedAt:"2026-12-09"});
 await set("programmes/programme-a",{schoolId,status:"active",facilitatorIds:[uid]});
 const check=(overrides={})=>playgroundEligibility({uid,roomId,get,digest,now,...overrides});
 return {get,set,profile,grant,linkPath,check};
}
test("all planned rooms are private, unpublished, moderated and have no direct messages",()=>{
 assert.equal(new Set(PLAYGROUND_COMMUNITIES.map(r=>r.id)).size,PLAYGROUND_COMMUNITIES.length);
 assert.ok(PLAYGROUND_COMMUNITIES.every(r=>r.visibility==="private"&&!r.published&&r.moderation==="prepublication"&&!r.directMessages));
});
test("student requires verified cohort, permission and active roster; no adult rooms",async()=>{
 const f=await fixture();
 assert.equal(await f.check(),true);
 assert.equal(await f.check({roomId:"playground-education-connect"}),false);
 assert.equal(await f.check({roomId:"playground-primary"}),false);
 await f.set("playgroundEligibility/member-a",{...f.grant,guardianPermission:false});
 assert.equal(await f.check(),false);
 await f.set("playgroundEligibility/member-a",f.grant);
 await f.set("schoolStudentRoster/roster-a",{schoolId:"school-a",linkedUserId:"other",status:"active",linkedUserStatus:"approved"});
 assert.equal(await f.check(),false);
});
test("expired, revoked, mismatched or unsupported membership fails closed",async()=>{
 const f=await fixture();
 assert.equal(await f.check({now:2000}),false);
 for(const patch of [{active:false},{ageVerified:false},{schoolId:"wrong"},{role:"teacher"},{reviewedBy:"member-a"},{roomIds:[]}]){
  await f.set("playgroundEligibility/member-a",{...f.grant,...patch});assert.equal(await f.check(),false);
 }
 await f.set("playgroundEligibility/member-a",f.grant);
 await f.set("users/member-a",{...f.profile,status:"suspended"});assert.equal(await f.check(),false);
});
test("parents require current verified child relationship; role alone is insufficient",async()=>{
 const f=await fixture("parent");assert.equal(await f.check(),true);
 const link=await f.get(f.linkPath);
 await f.set(f.linkPath,{...link,status:"cancelled"});assert.equal(await f.check(),false);
 await f.set(f.linkPath,{...link,guardianVerificationVersion:null});assert.equal(await f.check(),false);
 await f.set(f.linkPath,link);
 await f.set("users/child-a",{role:"student",schoolId:"other",status:"approved",schoolVerificationStatus:"verified"});
 assert.equal(await f.check(),false);
});
test("teacher lounge and facilitator hub differ; revocation of assignment denies hub",async()=>{
 const f=await fixture("teacher");
 assert.equal(await f.check(),true);
 assert.equal(await f.check({roomId:"playground-facilitators"}),true);
 await f.set("programmes/programme-a",{schoolId:"school-a",status:"active",facilitatorIds:[]});
 assert.equal(await f.check({roomId:"playground-facilitators"}),false);
 assert.equal(await f.check(),true);
});
test("institution suspension and incomplete community safeguarding deny membership",async()=>{
 const f=await fixture("school_admin");
 assert.equal(await f.check(),true);
 await f.set("schools/school-a",{status:"suspended"});assert.equal(await f.check(),false);
 await f.set("schools/school-a",{status:"approved",institutionType:"community_learning_centre"});
 assert.equal(await f.check(),false);
});

async function rooms(f){
 for(const [instanceId,familyId,schoolId] of [
  ["junior-a","playground-junior","school-a"],["junior-global","playground-junior",null],
  ["junior-b","playground-junior","school-b"],["teachers-a","playground-teachers",null],
  ["parents-a","playground-parents",null],["leaders-a","playground-leaders",null]
 ])await f.set("playgroundEligibility/_rooms/instances/"+instanceId,{instanceId,familyId,schoolId,status:"active"});
 const access=instanceId=>playgroundRoomAccess({uid:"member-a",instanceId,get:f.get,digest,now:1000});
 const list=()=>visiblePlaygroundRooms({uid:"member-a",instanceIds:["junior-a","junior-global","junior-b","teachers-a","parents-a","leaders-a"],get:f.get,digest,now:1000});
 return {access,list};
}
const attachment=(role,overrides={})=>({uid:"member-a",instanceId:"junior-a",familyId:"playground-junior",role,
 schoolId:"school-a",active:true,reviewedBy:"reviewer-a",auditId:"audit-a",expiresAt:2000,permission:"read",...overrides});
test("default catalogs isolate roles even when ordinary grant lists foreign rooms",async()=>{
 for(const [role,own] of [["student",["junior-a","junior-global"]],["teacher",["teachers-a"]],["parent",["parents-a"]],["school_admin",["leaders-a"]]]){
  const f=await fixture(role);
  await f.set("playgroundEligibility/member-a",{...f.grant,roomIds:PLAYGROUND_COMMUNITIES.map(r=>r.id)});
  const {list}=await rooms(f);
  assert.deepEqual((await list()).map(x=>x.instanceId),own);
 }
});
test("teachers and parents need explicit room-specific attachment; read is not posting",async()=>{
 for(const role of ["teacher","parent"]){
  const f=await fixture(role),{access,list}=await rooms(f);
  assert.equal((await access("junior-a")).visible,false);
  const path="playgroundEligibility/member-a/attachments/junior-a";
  await f.set(path,attachment(role));
  assert.deepEqual(await access("junior-a"),{visible:true,canRead:true,canSubmit:false,access:"attached"});
  assert.ok((await list()).some(x=>x.instanceId==="junior-a"));
  assert.equal((await access("junior-global")).visible,false);
  assert.equal((await access("junior-b")).visible,false);
  await f.set(path,attachment(role,{permission:"moderated-submit"}));
  assert.equal((await access("junior-a")).canSubmit,true);
  for(const patch of [{active:false},{expiresAt:1000},{reviewedBy:"member-a"},{instanceId:"junior-b"},{familyId:"playground-primary"},{role:"student"}]){
   await f.set(path,attachment(role,patch));
   assert.equal((await access("junior-a")).visible,false);
  }
 }
});
test("explicit attachment cannot override revoked base membership or grant global student access",async()=>{
 const f=await fixture("parent"),{access}=await rooms(f);
 await f.set("playgroundEligibility/member-a/attachments/junior-a",attachment("parent"));
 await f.set("playgroundEligibility/member-a/attachments/junior-global",attachment("parent",{instanceId:"junior-global"}));
 assert.equal((await access("junior-global")).visible,false);
 assert.equal((await access("junior-a")).visible,true);
 await f.set(f.linkPath,{...await f.get(f.linkPath),status:"cancelled"});
 assert.equal((await access("junior-a")).visible,false);
});
test("student attachments never grant access to adult rooms",async()=>{
 const f=await fixture(),{access}=await rooms(f);
 await f.set("playgroundEligibility/member-a/attachments/teachers-a",attachment("student",{instanceId:"teachers-a",familyId:"playground-teachers"}));
 assert.equal((await access("teachers-a")).visible,false);
});
