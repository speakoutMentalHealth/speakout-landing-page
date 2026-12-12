import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {memoryStore,digest} from "./exams-fixture.mjs";
import {parentMembershipPilotRoute,requireLegacyParentApprovalAllowed} from "../workers/platform-api/src/parent-membership-pilot.js";
const root="communityAcademic/v1/";
async function fixture(){
 const {get,set,transaction}=memoryStore(),now=1000,schoolId="school-a",parentId="parent-a",studentId="student-a",reviewerId="manager";
 const profile={schoolId,status:"approved",schoolVerificationStatus:"verified"};
 await set("users/"+parentId,{role:"parent",schoolId,status:"pending_school_approval"});
 await set("users/"+studentId,{...profile,role:"student"});
 await set("users/"+reviewerId,{...profile,role:"school_admin"});
 await set("users/other",{...profile,role:"school_admin"});
 await set("schools/"+schoolId,{status:"active"});
 const invite={parentId,schoolId,studentId,reviewerId,evidenceId:"evidence-a",syntheticOnly:true,active:true,expiresAt:2000};
 const evidence={parentId,studentId,schoolId,status:"verified",syntheticOnly:true,verifiedBy:"independent",expiresAt:2000};
 await set(root+"parentPilotInvites/"+parentId,invite);
 await set(root+"parentPilotReviewers/"+reviewerId,{uid:reviewerId,schoolId,active:true,syntheticOnly:true,expiresAt:2000});
 await set(root+"parentGuardianReviews/evidence-a",evidence);
 const env={FIREBASE_PROJECT_ID:"speakout-portal-staging",PARENT_MEMBERSHIP_SYNTHETIC_PILOT:"true"};
 const call=(action,data={},o={})=>parentMembershipPilotRoute({path:"/v1/parent-membership-pilot/"+action,data,uid:parentId,env,transaction,digest,now,...o});
 const review=(o={})=>call("review",{parentId,decision:"approved"},{uid:reviewerId,...o});
 const key=await digest(parentId+":"+studentId);
 return {get,set,transaction,env,call,review,key,invite,evidence};
}
test("pilot disabled by default and hard-disabled on production project",async()=>{
 const f=await fixture();
 await assert.rejects(f.call("status",{},{env:{}}),{status:503});
 await assert.rejects(f.call("status",{},{env:{...f.env,FIREBASE_PROJECT_ID:"speaakout-portal"}}),{status:503});
 assert.deepEqual(await f.call("status"),{mode:"parent",syntheticOnly:true,status:"not-approved"});
});
test("pending parent cannot choose arbitrary student; requests are idempotent and do not approve",async()=>{
 const f=await fixture();
 await assert.rejects(f.call("request",{studentId:"other"}),{status:400});
 await assert.rejects(f.call("request",{},{uid:"other"}),{status:403});
 assert.deepEqual(await f.call("request"),{status:"pending"});
 assert.deepEqual(await f.call("request"),{status:"pending"});
 assert.equal((await f.get("users/parent-a")).status,"pending_school_approval");
 assert.equal((await f.call("status")).status,"pending-review");
});
test("only assigned reviewer with independent evidence can approve atomically",async()=>{
 const f=await fixture();await f.call("request");
 await assert.rejects(f.review({uid:"other"}),{status:403});
 await f.set(root+"parentGuardianReviews/evidence-a",{...f.evidence,verifiedBy:"manager"});
 await assert.rejects(f.review(),{status:403});
 await f.set(root+"parentGuardianReviews/evidence-a",f.evidence);
 await f.review();
 assert.equal((await f.get("users/parent-a")).status,"approved");
 assert.equal((await f.get("parentStudentLinks/"+f.key)).status,"approved");
 assert.equal((await f.get(root+"parentPilotReviewReceipts/"+f.key)).decision,"approved");
 assert.equal((await f.call("status")).status,"approved");
 await assert.rejects(f.review(),{status:409});
});
test("legacy approval blocked only for synthetic pilot invite; rejection keeps pending account",async()=>{
 const f=await fixture();
 await assert.rejects(f.transaction(tx=>requireLegacyParentApprovalAllowed({tx,env:f.env,parentId:"parent-a"})),{status:409});
 await f.transaction(tx=>requireLegacyParentApprovalAllowed({tx,env:f.env,parentId:"other"}));
 await f.transaction(tx=>requireLegacyParentApprovalAllowed({tx,env:{},parentId:"parent-a"}));
 await f.call("request");
 await f.call("review",{parentId:"parent-a",decision:"rejected"},{uid:"manager"});
 assert.equal((await f.get("users/parent-a")).status,"pending_school_approval");
 assert.equal((await f.get("parentStudentLinks/"+f.key)).status,"rejected");
});
test("dispatch authenticates pending identity, preserves canonical approval probe and no-store",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const w=read("workers/platform-api/src/index.js");
 assert.match(w,/if \(path.startsWith\("\/v1\/parent-membership-pilot\/"\)\) \{\s*const identity=await verifiedIdentity\(request,env\)/);
 assert.equal((w.match(/await requireLegacyParentApprovalAllowed/g)||[]).length,2);
 assert.match(w,/if \(path.startsWith\("\/v1\/parent-membership-pilot\/"\) \|\| path.startsWith\("\/v1\/community-enrolment\/"\)/);
 assert.match(read("parent-membership-pilot.html"),/app.options.projectId!=="speakout-portal-staging"/);
});
