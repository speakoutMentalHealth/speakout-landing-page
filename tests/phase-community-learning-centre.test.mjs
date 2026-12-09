import test from "node:test";
import assert from "node:assert/strict";
import {memoryStore,digest} from "./exams-fixture.mjs";
import {approveCommunityCentre,registerManagedLearner,readManagedLearner} from "../workers/platform-api/src/community-learning-centre.js";
async function fixture(){
 const {get,set,transaction}=memoryStore();
 const schoolId="centre-a",programmeId="programme-a",profile={status:"approved",schoolId,schoolVerificationStatus:"verified"};
 await set("users/central",{role:"super_admin",status:"approved"});
 await set("users/manager",{...profile,role:"school_admin"});
 await set("users/teacher",{...profile,role:"teacher"});
 await set("users/unassigned",{...profile,role:"teacher"});
 await set("users/other",{...profile,role:"school_admin",schoolId:"centre-b"});
 await set("schools/"+schoolId,{status:"approved",schoolCode:"CENTRE-A",schoolName:"Synthetic centre"});
 await set("programmes/"+programmeId,{schoolId,status:"active",facilitatorIds:["teacher"]});
 const approve=(overrides={})=>approveCommunityCentre({reviewerId:"central",schoolId,readinessRef:"readiness-1",transaction,...overrides});
 const register=(overrides={})=>registerManagedLearner({actorId:"manager",schoolId,programmeId,registrationNumber:" CL 01 ",
 firstName:"Test",lastName:"Learner",classLevel:"Primary 2",consentRef:"permission-1",guardianPermissionConfirmed:true,
 transaction,digest,...overrides});
 const rosterId=await digest(schoolId+":CL01");
 const read=(overrides={})=>readManagedLearner({actorId:"teacher",schoolId,programmeId,rosterId,transaction,...overrides});
 return {get,set,approve,register,read,rosterId,profile};
}
test("centre approval reuses existing institution and is restricted to central admin",async()=>{
 const f=await fixture();
 await assert.rejects(f.approve({reviewerId:"manager"}),{status:403});
 await f.approve();
 const centre=await f.get("schools/centre-a");
 assert.equal(centre.schoolCode,"CENTRE-A");
 assert.equal(centre.institutionType,"community_learning_centre");
 await assert.rejects(f.approve(),{status:409});
});
test("existing formal school is not silently converted",async()=>{
 const f=await fixture();
 await f.set("schools/centre-a",{status:"approved",schoolCode:"CENTRE-A",institutionType:"school"});
 await assert.rejects(f.approve(),{status:409});
});
test("managed learner has stable roster identity without authentication credentials",async()=>{
 const f=await fixture();
 await f.approve();
 const learner=await f.register();
 assert.deepEqual(await f.register(),learner);
 assert.equal(learner.rosterId,f.rosterId);
 const row=await f.get("schoolStudentRoster/"+f.rosterId);
 assert.equal(row.status,"pre_enrolled");
 assert.equal(row.linkedUserId,"");
 assert.equal(Object.hasOwn(row,"email"),false);
 assert.equal(await f.get("users/"+learner.studentId),null);
 assert.deepEqual(await f.read(),{rosterId:f.rosterId,studentId:learner.studentId,fullName:"Test Learner",classLevel:"Primary 2"});
});
test("intake requires verified centre, guardian permission, class and school administrator",async()=>{
 const f=await fixture();
 await assert.rejects(f.register(),{status:403});
 await f.approve();
 await assert.rejects(f.register({guardianPermissionConfirmed:false}),{status:400});
 await assert.rejects(f.register({classLevel:"Unknown"}),{status:400});
 await assert.rejects(f.register({actorId:"teacher"}),{status:403});
 await assert.rejects(f.register({actorId:"other"}),{status:403});
 assert.equal(await f.get("schoolStudentRoster/"+f.rosterId),null);
});
test("existing claims and roster changes cannot be overwritten",async()=>{
 const f=await fixture();
 await f.approve();
 await f.set("schoolStudentRegistrations/"+f.rosterId,{userId:"other-user"});
 await assert.rejects(f.register(),{status:409});
 const g=await fixture();
 await g.approve();await g.register();
 await assert.rejects(g.register({firstName:"Different"}),{status:409});
});
test("read access is revoked when assignment, consent or institution changes",async()=>{
 const f=await fixture();
 await f.approve();await f.register();
 await assert.rejects(f.read({actorId:"other"}),{status:403});
 await assert.rejects(f.read({actorId:"unassigned"}),{status:403});
 await f.set("programmes/programme-a",{schoolId:"centre-a",status:"active",facilitatorIds:[]});
 await assert.rejects(f.read(),{status:403});
 await f.set("programmes/programme-a",{schoolId:"centre-a",status:"active",facilitatorIds:["teacher"]});
 const row=await f.get("schoolStudentRoster/"+f.rosterId);
 await f.set("schoolStudentRoster/"+f.rosterId,{...row,managedLearner:{...row.managedLearner,status:"withdrawn"}});
 await assert.rejects(f.read(),{status:404});
 await f.set("schoolStudentRoster/"+f.rosterId,row);
 await f.set("schools/centre-a",{...await f.get("schools/centre-a"),status:"suspended"});
 await assert.rejects(f.read(),{status:403});
});
