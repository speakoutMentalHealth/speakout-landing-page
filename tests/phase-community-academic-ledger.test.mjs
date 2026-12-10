import test from "node:test";
import assert from "node:assert/strict";
import {memoryStore,digest} from "./exams-fixture.mjs";
import {submitCommunityAcademic,reviewCommunityAcademic,readCommunityAcademicSummary} from "../workers/platform-api/src/community-academic-ledger.js";
const root="communityAcademic/v1/";
async function fixture(){
 const {get,set,transaction,list}=memoryStore(),now=Date.parse("2027-01-16T12:00:00Z"),schoolId="centre-a",programmeId="programme-a";
 const profile={schoolId,status:"approved",schoolVerificationStatus:"verified"};
 await set("users/teacher-a",{...profile,role:"teacher"});
 await set("users/manager-a",{...profile,role:"school_admin"});
 await set("users/outsider",{...profile,role:"school_admin",schoolId:"centre-b"});
 await set("schools/"+schoolId,{status:"active",institutionType:"community_learning_centre",communityLearning:{approved:true,safeguardingReady:true}});
 await set("programmes/"+programmeId,{schoolId,status:"active",facilitatorIds:["teacher-a"]});
 const learner={schoolId,classLevel:"Primary 2",source:"community_managed",status:"pre_enrolled",
  managedLearner:{programmeId,status:"enrolled",consentRef:"consent-a"}};
 await set("schoolStudentRoster/roster-a",learner);
 const material=(materialId,c)=>({materialId,sha256:c.repeat(64)});
 const pack={schemaVersion:1,packId:"pack-a",version:1,manifestSha256:"a".repeat(64),releaseStatus:"active",
  framework:"ng",classLevel:"Primary 2",subjectId:"maths",programmeId,schoolId,curriculumVersion:"v1",sessionDate:"2027-01-15",
  approval:{status:"approved",reviewId:"review-a"},outcomeIds:["counting"],lessonMaterials:[material("lesson","b")],
  textbooks:[],assessment:{assessmentId:"assessment-a",maximumPoints:20,script:material("script","c"),markingGuide:material("guide","d")}};
 const consent={status:"verified",rosterId:"roster-a",schoolId,scope:"academic-records",expiresAt:now+86400000};
 await set(root+"consents/consent-a",consent);
 await set(root+"packs/pack-a",pack);
 await set(root+"packReviews/review-a",{status:"approved",schoolId,packId:"pack-a",version:1,manifestSha256:pack.manifestSha256});
 const entry={mutationId:"mutation-a",packId:"pack-a",version:1,manifestSha256:pack.manifestSha256,
 sessionDate:pack.sessionDate,rosterId:"roster-a",attendance:"present",points:15};
 const submit=(overrides={})=>submitCommunityAcademic({actorId:"teacher-a",entry,transaction,digest,now,...overrides});
 const review=(recordId,overrides={})=>reviewCommunityAcademic({reviewerId:"manager-a",recordId,decision:"approved",transaction,digest,now,...overrides});
 const summary=(overrides={})=>readCommunityAcademicSummary({actorId:"manager-a",rosterId:"roster-a",classLevel:"Primary 2",
 subjectId:"maths",curriculumVersion:"v1",transaction,digest,now,...overrides});
 return {get,set,list,submit,review,summary,entry,pack,learner,consent,now};
}
test("offline replay creates one record and one receipt, even concurrently",async()=>{
 const f=await fixture(),rs=await Promise.all([f.submit(),f.submit()]);
 assert.equal(rs[0].recordId,rs[1].recordId);
 assert.equal(rs.filter(x=>x.duplicate).length,1);
 assert.equal((await f.list(root+"records")).documents.length,1);
 assert.equal((await f.list(root+"receipts")).documents.length,1);
 assert.deepEqual(await f.summary(),{summary:null});
 await assert.rejects(f.submit({entry:{...f.entry,points:10}}),{status:409});
});
test("same mutation cannot target another learner",async()=>{
 const f=await fixture();await f.submit();
 await f.set("schoolStudentRoster/roster-b",{...f.learner,managedLearner:{...f.learner.managedLearner,consentRef:"consent-b"}});
 await f.set(root+"consents/consent-b",{...f.consent,rosterId:"roster-b"});
 await assert.rejects(f.submit({entry:{...f.entry,rosterId:"roster-b"}}),{status:409});
 assert.equal((await f.list(root+"records")).documents.length,1);
});
test("independent review increments approved-only aggregate exactly once",async()=>{
 const f=await fixture(),r=await f.submit();
 await assert.rejects(f.review(r.recordId,{reviewerId:"teacher-a"}),{status:403});
 const results=await Promise.allSettled([f.review(r.recordId),f.review(r.recordId)]);
 assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
 assert.deepEqual(await f.summary(),{summary:{classLevel:"Primary 2",subjectId:"maths",curriculumVersion:"v1",
 present:1,absent:0,excused:0,reviewedSessions:1,scoredAssessments:1}});
 assert.equal((await f.list(root+"audits")).documents.length,1);
 assert.equal((await f.list("academicResults")).documents.length,0);
});
test("rejected record never contributes to learner summary",async()=>{
 const f=await fixture(),r=await f.submit();await f.review(r.recordId,{decision:"rejected"});
 assert.deepEqual(await f.summary(),{summary:null});
});
test("revoked or missing consent and stale pack approval fail closed",async()=>{
 const f=await fixture();
 await f.set(root+"consents/consent-a",{...f.consent,status:"revoked"});
 await assert.rejects(f.submit(),{status:403});
 await f.set(root+"consents/consent-a",f.consent);
 await f.set(root+"packReviews/review-a",{status:"approved",version:2});
 await assert.rejects(f.submit(),{status:409});
});
test("current authorization checked at review and summary read, including consent revocation",async()=>{
 const f=await fixture(),r=await f.submit();
 await assert.rejects(f.review(r.recordId,{reviewerId:"outsider"}),{status:404});
 await f.set(root+"consents/consent-a",{...f.consent,status:"revoked"});
 await assert.rejects(f.review(r.recordId),{status:403});
 await f.set(root+"consents/consent-a",f.consent);await f.review(r.recordId);
 await assert.rejects(f.summary({actorId:"outsider"}),{status:403});
 await f.set(root+"consents/consent-a",{...f.consent,status:"revoked"});
 await assert.rejects(f.summary(),{status:403});
});
