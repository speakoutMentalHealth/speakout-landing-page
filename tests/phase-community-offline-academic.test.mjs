import test from "node:test";
import assert from "node:assert/strict";
import {validateOfflinePack,learnerPrintManifest,prepareOfflineSubmission,reviewOfflineSubmission} from "../workers/platform-api/src/community-offline-academic.js";
const material=(id,char)=>({materialId:id,sha256:char.repeat(64)});
function fixture(){
 const schoolId="centre-a",programmeId="programme-a",actorId="teacher-a";
 const school={status:"approved",institutionType:"community_learning_centre",communityLearning:{approved:true,safeguardingReady:true}};
 const programme={schoolId,status:"active",facilitatorIds:[actorId]};
 const actor={role:"teacher",schoolId,status:"approved",schoolVerificationStatus:"verified"};
 const learner={schoolId,classLevel:"Primary 2",status:"pre_enrolled",source:"community_managed",
 managedLearner:{programmeId,status:"enrolled",consentRef:"permission-a"}};
 const trustedPack={schemaVersion:1,packId:"pack-a",version:1,manifestSha256:"a".repeat(64),
 framework:"ng",classLevel:"Primary 2",subjectId:"maths",programmeId,schoolId,curriculumVersion:"v1",
 sessionDate:"2027-01-15",approval:{status:"approved",reviewId:"review-a"},outcomeIds:["counting"],
 lessonMaterials:[material("lesson-a","b")],textbooks:[{bookId:"book-a",edition:"2025",pages:"10-12",outcomeIds:["counting"]}],
 assessment:{assessmentId:"assessment-a",maximumPoints:20,script:material("script-a","c"),markingGuide:material("guide-a","d")}};
 const entry={mutationId:"mut-a",packId:"pack-a",version:1,manifestSha256:"a".repeat(64),
 sessionDate:"2027-01-15",rosterId:"learner-a",attendance:"present",points:15};
 const ctx={actorId,actor,school,programme,learner,trustedPack,entry};
 return {ctx,submit:(overrides={})=>prepareOfflineSubmission({...ctx,...overrides}),
 review:(record,overrides={})=>reviewOfflineSubmission({...ctx,actor:{...actor,role:"school_admin"},reviewerId:"manager-a",record,decision:"approved",...overrides})};
}
test("reviewed pack pins version, outcomes, textbook edition and separate assessment materials",()=>{
 const {ctx}=fixture(),p=validateOfflinePack(ctx.trustedPack);
 assert.equal(p.textbooks[0].edition,"2025");
 assert.throws(()=>validateOfflinePack({...ctx.trustedPack,approval:{status:"draft"}}),{status:409});
 assert.throws(()=>validateOfflinePack({...ctx.trustedPack,textbooks:[{...p.textbooks[0],outcomeIds:["unmapped"]}]}),{status:409});
 assert.throws(()=>validateOfflinePack({...ctx.trustedPack,assessment:{...p.assessment,markingGuide:p.assessment.script}}),{status:409});
});
test("learner manifest excludes marking guide and review metadata",()=>{
 const {ctx}=fixture(),p=learnerPrintManifest(ctx.trustedPack);
 assert.equal(p.assessment.script.materialId,"script-a");
 assert.equal(JSON.stringify(p).includes("guide-a"),false);
 assert.equal(Object.hasOwn(p,"approval"),false);
});
test("offline scores and attendance must match current pack version and assessment bounds",()=>{
 const {ctx,submit}=fixture();
 for(const entry of [{...ctx.entry,version:2},{...ctx.entry,manifestSha256:"b".repeat(64)}])
  assert.throws(()=>submit({entry}),{status:409});
 for(const entry of [{...ctx.entry,points:21},{...ctx.entry,attendance:"absent"},{...ctx.entry,points:1.5},{...ctx.entry,studentName:"private"}])
  assert.throws(()=>submit({entry}),{status:Object.hasOwn(entry,"studentName")?409:400});
 assert.equal(submit({entry:{...ctx.entry,attendance:"absent",points:null}}).record.payload.points,null);
});
test("assigned current facilitator only; wrong class, revoked consent and inactive centre deny",()=>{
 const {ctx,submit}=fixture();
 for(const patch of [{actor:{...ctx.actor,schoolId:"other"}},{programme:{...ctx.programme,facilitatorIds:[]}},
 {learner:{...ctx.learner,classLevel:"Primary 3"}},
 {learner:{...ctx.learner,managedLearner:{...ctx.learner.managedLearner,status:"withdrawn"}}},
 {school:{...ctx.school,status:"suspended"}},{actor:{...ctx.actor,status:"suspended"}}])
  assert.throws(()=>submit(patch),{status:403});
});
test("identical retry is idempotent and conflicting uploads require review",()=>{
 const {ctx,submit}=fixture(),{record}=submit();
 assert.equal(submit({previous:record}).duplicate,true);
 assert.throws(()=>submit({previous:record,entry:{...ctx.entry,points:12}}),{status:409});
 assert.throws(()=>submit({previous:record,entry:{...ctx.entry,mutationId:"mut-b"}}),{status:409});
});
test("only independent administrator can review; review never publishes results",()=>{
 const {ctx,submit,review}=fixture(),{record}=submit();
 assert.equal(record.status,"submitted");
 assert.throws(()=>review(record,{reviewerId:ctx.actorId}),{status:403});
 assert.throws(()=>review(record,{actor:ctx.actor}),{status:403});
 const approved=review(record);
 assert.equal(approved.status,"approved");assert.equal(approved.revision,2);
 assert.throws(()=>review(approved),{status:409});
 assert.equal(review(record,{decision:"rejected"}).status,"rejected");
});
