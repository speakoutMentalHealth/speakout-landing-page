import test from "node:test";
import assert from "node:assert/strict";
import {preparePickupRequest,reviewTextbook,registerEquipment,allocateResource,lendTextbook,returnTextbook,
 recordEquipmentCondition,releaseResource,prepareClassroomSession} from "../workers/platform-api/src/community-physical-resources.js";
const central={role:"super_admin",status:"approved"};
const manager={role:"school_admin",status:"approved",schoolId:"centre-a",schoolVerificationStatus:"verified"};
const teacher={...manager,role:"teacher"};
const school={status:"approved",institutionType:"community_learning_centre",communityLearning:{approved:true,safeguardingReady:true}};
const copy=(overrides={})=>reviewTextbook({actor:central,actorId:"central",copyId:"copy-a",donationId:"donation-a",storageId:"store-a",
 title:"Mathematics",edition:"2025",classLevel:"Primary 2",subjectId:"maths",curriculumVersion:"v1",outcomeIds:["counting"],
 bookCondition:"good",reviewRef:"review-a",...overrides});
const equipment=()=>registerEquipment({actor:central,actorId:"central",assetId:"projector-a",equipmentType:"projector",storageId:"store-a",conditionCheckRef:"inspection-a"});
const allocate=(asset,overrides={})=>allocateResource({actor:central,actorId:"central",asset,expectedRevision:asset.revision,schoolId:"centre-a",school,
 custodianId:"manager-a",custodian:manager,...overrides});
const learner={schoolId:"centre-a",classLevel:"Primary 2",status:"pre_enrolled",managedLearner:{status:"enrolled",consentRef:"consent-a"}};
const lend=(asset,overrides={})=>lendTextbook({actor:manager,actorId:"manager-a",asset,expectedRevision:asset.revision,school,
 rosterId:"learner-a",learner,loanId:"loan-a",dueDate:"2027-02-01",...overrides});
const back=(asset,overrides={})=>returnTextbook({actor:manager,actorId:"manager-a",asset,expectedRevision:asset.revision,school,
 loanId:"loan-a",returnedCondition:"usable",...overrides});
const release=(asset,overrides={})=>releaseResource({actor:central,actorId:"central",asset,expectedRevision:asset.revision,storageId:"store-a",
 handoverRef:"handover-a",activeReservations:[],...overrides});
test("pickup request keeps contact and address separate; consent required",()=>{
 const data={requestId:"request-a",donorRef:"donor-a",collectionZone:"Keffi",estimatedBooks:20,consentConfirmed:true};
 const result=preparePickupRequest(data);
 assert.equal(result.status,"requested");
 assert.equal(Object.hasOwn(result,"address"),false);
 assert.throws(()=>preparePickupRequest({...data,consentConfirmed:false}),{status:400});
});
test("review maps physical copy to curriculum edition; unsuitable books quarantined",()=>{
 assert.equal(copy().edition,"2025");assert.equal(copy({bookCondition:"repair"}).status,"quarantined");
 assert.throws(()=>allocate(copy({bookCondition:"unusable"})),{status:409});
 assert.throws(()=>copy({actor:manager}),{status:403});
 assert.throws(()=>copy({classLevel:"unknown"}),{status:400});
});
test("allocation checks centre, custodian and revision",()=>{
 const c=copy();assert.equal(allocate(c).schoolId,"centre-a");
 assert.throws(()=>allocate(c,{expectedRevision:2}),{status:409});
 assert.throws(()=>allocate(c,{custodian:{...manager,schoolId:"other"}}),{status:403});
 assert.throws(()=>allocate(c,{school:{...school,status:"suspended"}}),{status:403});
 assert.throws(()=>allocate(allocate(c)),{status:409});
});
test("textbook loan is exclusive and return clears loan; damaged return quarantined",()=>{
 const c=allocate(copy()),l=lend(c);
 assert.equal(l.status,"on-loan");
 assert.throws(()=>lend(l),{status:409});
 assert.throws(()=>lend(c,{learner:{...learner,schoolId:"other"}}),{status:403});
 assert.throws(()=>lend(c,{learner:{...learner,classLevel:"Primary 3"}}),{status:403});
 assert.throws(()=>back(l,{loanId:"other"}),{status:409});
 assert.equal(back(l).loan,null);
 assert.equal(back(l,{returnedCondition:"repair"}).status,"quarantined");
 assert.throws(()=>release(l),{status:409});
 assert.equal(release(back(l)).schoolId,null);
});
test("projector maintenance prevents allocation and active reservations block transfers",()=>{
 const e=allocate(equipment());
 const inspect=(asset,newCondition)=>recordEquipmentCondition({actor:manager,actorId:"manager-a",asset,
 expectedRevision:asset.revision,school,conditionCheckRef:"repair-a",newCondition});
 const damaged=inspect(e,"repair");
 assert.equal(damaged.status,"maintenance");
 assert.throws(()=>release(damaged),{status:409});
 assert.equal(inspect(damaged,"good").status,"allocated");
 assert.throws(()=>release(e,{activeReservations:["session-a"]}),{status:409});
});
const session=(overrides={})=>prepareClassroomSession({actor:manager,actorId:"manager-a",schoolId:"centre-a",school,programmeId:"p-a",
 programme:{schoolId:"centre-a",status:"active",facilitatorIds:["teacher-a"]},facilitatorId:"teacher-a",facilitator:teacher,
 sessionId:"session-a",venueId:"venue-a",startsAt:10000,endsAt:20000,now:1000,packId:"pack-a",
 assetIds:["projector-a"],assets:[allocate(equipment())],reservations:[],...overrides});
test("scheduling rejects double-booked venue, facilitator or equipment",()=>{
 const s=session();assert.equal(s.status,"scheduled");
 for(const patch of [{venueId:"venue-a",facilitatorId:"other",assetIds:[]},
 {venueId:"other",facilitatorId:"teacher-a",assetIds:[]},
 {venueId:"other",facilitatorId:"other",assetIds:["projector-a"]}]){
  assert.throws(()=>session({reservations:[{...s,sessionId:"session-b",...patch}]}),{status:409});
 }
 assert.equal(session({startsAt:20000,endsAt:30000,reservations:[{...s,sessionId:"session-b"}]}).status,"scheduled");
 assert.throws(()=>session({facilitator:{...teacher,status:"suspended"}}),{status:403});
 assert.throws(()=>session({assets:[{...allocate(equipment()),status:"maintenance"}]}),{status:409});
 assert.throws(()=>session({assetIds:["projector-a","projector-a"]}),{status:400});
});
