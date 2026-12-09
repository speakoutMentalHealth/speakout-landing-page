import test from "node:test";
import assert from "node:assert/strict";
import {memoryStore,digest} from "./exams-fixture.mjs";
import {requestParentMembership,reviewParentMembership,verifiedParentRelationship} from "../workers/platform-api/src/parent-membership.js";

async function fixture(){
 const store=memoryStore();
 const {set,get,transaction}=store;
 const schoolId="school-a",uid="parent-a",studentId="student-a",reviewerId="admin-a";
 const profile={schoolId,status:"approved",schoolVerificationStatus:"verified"};
 await set("schools/"+schoolId,{status:"approved",schoolCode:"AAA"});
 await set("users/"+uid,{role:"parent",schoolId,status:"pending_school_approval",approved:false});
 await set("users/"+studentId,{...profile,role:"student"});
 await set("users/"+reviewerId,{...profile,role:"school_admin"});
 await set("users/admin-b",{...profile,role:"school_admin",schoolId:"school-b"});
 const path="parentStudentLinks/"+await digest(uid+":"+studentId);
 const request=(overrides={})=>requestParentMembership({uid,studentId,schoolId,transaction,digest,...overrides});
 const review=(overrides={})=>reviewParentMembership({reviewerId,parentId:uid,studentId,decision:"approved",guardianVerified:true,transaction,digest,...overrides});
 const eligible=()=>verifiedParentRelationship({get,parentId:uid,studentId,digest});
 return {set,get,path,request,review,eligible,profile};
}
test("pending parent requests are idempotent and do not grant approval",async()=>{
 const f=await fixture();
 assert.deepEqual(await f.request(),{status:"pending"});
 assert.deepEqual(await f.request(),{status:"pending"});
 assert.equal((await f.get("users/parent-a")).status,"pending_school_approval");
 assert.equal((await f.get(f.path)).status,"pending");
 assert.equal(await f.eligible(),false);
});
test("independent verified school review atomically approves parent and relationship",async()=>{
 const f=await fixture();
 await f.request();
 assert.deepEqual(await f.review(),{status:"approved"});
 assert.equal((await f.get("users/parent-a")).status,"approved");
 assert.equal((await f.get(f.path)).guardianVerificationVersion,"school-review-v1");
 assert.equal(await f.eligible(),true);
 await assert.rejects(f.review(),{status:409});
});
test("foreign school, self-review, missing guardian verification and inactive school fail closed",async()=>{
 const f=await fixture();
 await f.request();
 await assert.rejects(f.review({reviewerId:"admin-b"}),{status:403});
 await assert.rejects(f.review({reviewerId:"parent-a"}),{status:403});
 await assert.rejects(f.review({guardianVerified:false}),{status:409});
 await f.set("schools/school-a",{status:"suspended"});
 await assert.rejects(f.review(),{status:409});
 assert.equal((await f.get("users/parent-a")).status,"pending_school_approval");
 assert.equal((await f.get(f.path)).status,"pending");
});
test("rejection does not approve parent; new request can be reviewed",async()=>{
 const f=await fixture();
 await f.request();
 await f.review({decision:"rejected",guardianVerified:false});
 assert.equal(await f.eligible(),false);
 assert.equal((await f.get("users/parent-a")).status,"pending_school_approval");
 await f.request();
 await f.review();
 assert.equal(await f.eligible(),true);
});
test("revocation, student suspension, school transfer and legacy link lack of provenance deny eligibility",async()=>{
 const f=await fixture();
 await f.request(); await f.review();
 const link=await f.get(f.path);
 await f.set(f.path,{...link,status:"cancelled"});
 assert.equal(await f.eligible(),false);
 await f.set(f.path,{...link,guardianVerificationVersion:null});
 assert.equal(await f.eligible(),false);
 await f.set(f.path,link);
 await f.set("users/student-a",{...f.profile,role:"student",status:"suspended"});
 assert.equal(await f.eligible(),false);
 await f.set("users/student-a",{...f.profile,role:"student",schoolId:"school-b"});
 assert.equal(await f.eligible(),false);
 await f.set("users/student-a",{...f.profile,role:"student"});
 await f.set("schools/school-a",{status:"suspended"});
 assert.equal(await f.eligible(),false);
});
test("pending parent cannot request an unverified or wrong-school student",async()=>{
 const f=await fixture();
 await f.set("users/student-a",{...f.profile,role:"student",schoolVerificationStatus:"pending"});
 await assert.rejects(f.request(),{status:403});
 await f.set("users/student-a",{...f.profile,role:"student",schoolId:"school-b"});
 await assert.rejects(f.request(),{status:403});
 assert.equal(await f.get(f.path),null);
});
