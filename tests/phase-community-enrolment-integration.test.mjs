import test from "node:test";import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {memoryStore,digest} from "./exams-fixture.mjs";
import {communityEnrolmentRoute} from "../workers/platform-api/src/community-enrolment-route.js";
const root="communityAcademic/v1/";
async function fixture(){
 const {get,set,transaction}=memoryStore(),uid="manager",schoolId="centre",programmeId="programme",now=1000;
 const profile={role:"school_admin",status:"approved",schoolId,schoolVerificationStatus:"verified"};
 const user={uid,profile},env={FIREBASE_PROJECT_ID:"speakout-portal-staging",COMMUNITY_ENROLMENT_SYNTHETIC_PILOT:"true"};
 await set("users/"+uid,profile);
 await set("schools/"+schoolId,{status:"active",schoolCode:"CENTRE",institutionType:"community_learning_centre",communityLearning:{approved:true,safeguardingReady:true}});
 await set("programmes/"+programmeId,{schoolId,status:"active"});
 await set(root+"enrolmentPilotGrants/"+uid,{uid,schoolId,programmeId,active:true,syntheticOnly:true,expiresAt:2000});
 await set(root+"enrolmentPilotCentres/"+schoolId,{schoolId,programmeId,status:"approved",syntheticOnly:true,expiresAt:2000});
 const data={registrationNumber:"CL-01",firstName:"Synthetic",lastName:"Learner",classLevel:"Primary 2",consentRef:"consent-a"};
 const rosterId=await digest(schoolId+":"+data.registrationNumber);
 const consent={status:"verified",scope:"academic-records",syntheticOnly:true,rosterId,schoolId,programmeId,
 verifiedBy:"reviewer",expiresAt:2000,classLevel:data.classLevel,learnerNameDigest:await digest(JSON.stringify([data.firstName,data.lastName]))};
 await set(root+"consents/consent-a",consent);
 const call=(action,payload={},o={})=>communityEnrolmentRoute({path:"/v1/community-enrolment/"+action,data:payload,user,env,transaction,digest,now,...o});
 return {get,set,call,data,rosterId,consent,env,user};
}
test("pilot is disabled by default and cannot be enabled in production",async()=>{
 const f=await fixture();
 await assert.rejects(f.call("status",{}, {env:{}}),{status:503});
 await assert.rejects(f.call("status",{}, {env:{...f.env,FIREBASE_PROJECT_ID:"speaakout-portal"}}),{status:503});
 assert.deepEqual(await f.call("status"),{enabled:true,syntheticOnly:true});
});
test("current pilot manager, centre and independent consent required",async()=>{
 const f=await fixture();
 await assert.rejects(f.call("register",{...f.data,schoolId:"elsewhere"}),{status:400});
 await assert.rejects(f.call("register",{...f.data,firstName:"Other"}),{status:403});
 await f.set(root+"consents/consent-a",{...f.consent,verifiedBy:"manager"});
 await assert.rejects(f.call("register",f.data),{status:403});
 await f.set(root+"consents/consent-a",f.consent);
 await f.set(root+"enrolmentPilotGrants/manager",{active:false});
 await assert.rejects(f.call("register",f.data),{status:403});
});
test("register and read existing roster, no auth account; repeat is idempotent",async()=>{
 const f=await fixture(),first=await f.call("register",f.data);
 assert.deepEqual(await f.call("register",f.data),first);
 assert.equal(first.rosterId,f.rosterId);
 assert.equal(await f.get("users/"+first.studentId),null);
 assert.equal((await f.call("read",{rosterId:f.rosterId})).fullName,"Synthetic Learner");
 await f.set(root+"consents/consent-a",{...f.consent,status:"revoked"});
 await assert.rejects(f.call("read",{rosterId:f.rosterId}),{status:403});
});
test("dispatch, client and existing roster writers enforce integration boundaries",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const w=read("workers/platform-api/src/index.js"),aff=read("workers/platform-api/src/student-affiliation.js"),client=read("js/platform-api.js");
 assert.match(w,/communityEnrolmentRoute\(\{path,data,user,env/);
 assert.match(w,/current\.some\(row => row\?\.source === "community_managed"/);
 assert.equal((w.match(/registration requires a community learner identity review/g)||[]).length,2);
 assert.equal((aff.match(/registration requires a community learner identity review/g)||[]).length,2);
 assert.match(client,/\/v1\/community-enrolment\/register/);
 assert.match(read("community-enrolment-pilot.html"),/workspace" hidden/);
});
