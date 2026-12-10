import {isApprovedProfile} from "../../../js/profile-approval.js";
import {SCHOOL_FRAMEWORK_REGISTRY} from "../../../js/school-framework-registry.js";

// Pure foundation only. Actor, institution, inventory, review evidence and
// reservation records MUST be resolved by a trusted server before use.
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const text=(v,max)=>typeof v==="string"&&v.trim().length>0&&v.trim().length<=max;
const requireThat=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const levels=new Set(SCHOOL_FRAMEWORK_REGISTRY.frameworks.find(f=>f.id==="ng").stages.flatMap(s=>s.levels));
const central=a=>isApprovedProfile(a)&&a.role==="super_admin"&&!a.supportMode;
const ready=s=>["approved","active"].includes(s?.status)&&s.institutionType==="community_learning_centre"&&
 s.communityLearning?.approved===true&&s.communityLearning?.safeguardingReady===true;
const manager=(a,schoolId)=>isApprovedProfile(a)&&a.role==="school_admin"&&
 a.schoolId===schoolId&&a.schoolVerificationStatus==="verified"&&!a.supportMode;
const condition=v=>["good","usable","repair","unusable"].includes(v);

export function preparePickupRequest({requestId,donorRef,collectionZone,estimatedBooks,consentConfirmed}){
 requireThat(id(requestId)&&id(donorRef)&&text(collectionZone,100)&&Number.isSafeInteger(estimatedBooks)&&
  estimatedBooks>=1&&estimatedBooks<=10000&&consentConfirmed===true,400,"Valid donation request and contact permission required.");
 // Donor contact details and precise pickup address belong in a separate private record.
 return {schemaVersion:1,requestId,donorRef,collectionZone:collectionZone.trim(),estimatedBooks,status:"requested"};
}

export function reviewTextbook({actorId,actor,copyId,donationId,storageId,title,edition,classLevel,subjectId,
 curriculumVersion,outcomeIds,bookCondition,reviewRef}){
 requireThat(central(actor)&&id(actorId),403,"Central resource reviewer required.");
 requireThat([copyId,donationId,storageId,subjectId,curriculumVersion,reviewRef].every(id)&&text(title,200)&&
  text(edition,80)&&levels.has(classLevel)&&condition(bookCondition)&&Array.isArray(outcomeIds)&&
  outcomeIds.length>0&&outcomeIds.length<=100&&outcomeIds.every(id),400,"Valid copy and curriculum review required.");
 return {schemaVersion:1,kind:"textbook",assetId:copyId,donationId,storageId,title:title.trim(),edition:edition.trim(),
  framework:"ng",classLevel,subjectId,curriculumVersion,outcomeIds:[...new Set(outcomeIds)],condition:bookCondition,
  reviewRef,reviewedBy:actorId,status:["good","usable"].includes(bookCondition)?"available":"quarantined",
  schoolId:null,custodianId:null,loan:null,revision:1};
}

export function registerEquipment({actorId,actor,assetId,equipmentType,storageId,conditionCheckRef}){
 requireThat(central(actor)&&id(actorId),403,"Central resource reviewer required.");
 requireThat([assetId,storageId,conditionCheckRef].every(id)&&
  ["projector","power-supply","laptop","screen","accessory"].includes(equipmentType),400,"Valid equipment intake required.");
 return {schemaVersion:1,kind:"equipment",assetId,equipmentType,storageId,conditionCheckRef,condition:"good",
  schoolId:null,custodianId:null,status:"available",loan:null,revision:1,reviewedBy:actorId};
}

function revision(asset,expectedRevision){
 requireThat(id(asset?.assetId)&&["textbook","equipment"].includes(asset.kind)&&
  Number.isSafeInteger(expectedRevision)&&expectedRevision>=1&&asset.revision===expectedRevision,409,"Resource version changed.");
}
export function allocateResource({actor,actorId,asset,expectedRevision,schoolId,school,custodianId,custodian}){
 revision(asset,expectedRevision);
 requireThat(central(actor)&&id(actorId),403,"Central allocation approval required.");
 requireThat(id(schoolId)&&ready(school)&&id(custodianId)&&manager(custodian,schoolId),403,"Approved centre and verified custodian required.");
 requireThat(asset.status==="available"&&asset.schoolId===null&&asset.loan===null&&["good","usable"].includes(asset.condition),409,"Resource unavailable.");
 return {...asset,schoolId,custodianId,status:"allocated",revision:asset.revision+1,allocatedBy:actorId};
}

export function lendTextbook({actor,actorId,asset,expectedRevision,school,rosterId,learner,loanId,dueDate}){
 revision(asset,expectedRevision);
 requireThat(id(actorId)&&id(asset.schoolId)&&ready(school)&&manager(actor,asset.schoolId),403,"Current centre administrator required.");
 requireThat(asset.kind==="textbook"&&asset.status==="allocated"&&asset.loan===null&&
  ["good","usable"].includes(asset.condition),409,"Textbook is not available to lend.");
 requireThat(id(rosterId)&&id(loanId)&&learner?.schoolId===asset.schoolId&&learner.classLevel===asset.classLevel&&
  ["active","pre_enrolled"].includes(learner.status)&&learner.managedLearner?.status==="enrolled"&&
  id(learner.managedLearner.consentRef),403,"Current eligible learner required.");
 requireThat(typeof dueDate==="string"&&/^20\d{2}-\d{2}-\d{2}$/.test(dueDate)&&!Number.isNaN(Date.parse(dueDate))&&
  new Date(dueDate).toISOString().slice(0,10)===dueDate,400,"Valid due date required.");
 return {...asset,status:"on-loan",loan:{loanId,rosterId,dueDate,issuedBy:actorId},revision:asset.revision+1};
}

export function returnTextbook({actor,actorId,asset,expectedRevision,school,loanId,returnedCondition}){
 revision(asset,expectedRevision);
 requireThat(id(actorId)&&id(asset.schoolId)&&ready(school)&&manager(actor,asset.schoolId),403,"Current centre administrator required.");
 requireThat(asset.kind==="textbook"&&asset.status==="on-loan"&&id(loanId)&&asset.loan?.loanId===loanId&&
  condition(returnedCondition),409,"Current loan and condition required.");
 return {...asset,condition:returnedCondition,status:["good","usable"].includes(returnedCondition)?"allocated":"quarantined",
  loan:null,revision:asset.revision+1,lastReturnedBy:actorId};
}

export function recordEquipmentCondition({actor,actorId,asset,expectedRevision,school,conditionCheckRef,newCondition}){
 revision(asset,expectedRevision);
 requireThat(id(actorId)&&(central(actor)||(id(asset.schoolId)&&ready(school)&&manager(actor,asset.schoolId))),403,"Authorized custodian manager required.");
 requireThat(asset.kind==="equipment"&&["available","allocated","maintenance"].includes(asset.status)&&
  id(conditionCheckRef)&&condition(newCondition),409,"Valid equipment inspection required.");
 const usable=["good","usable"].includes(newCondition);
 return {...asset,condition:newCondition,conditionCheckRef,status:usable?(asset.schoolId?"allocated":"available"):"maintenance",
  revision:asset.revision+1,conditionReviewedBy:actorId};
}

export function releaseResource({actor,actorId,asset,expectedRevision,storageId,handoverRef,activeReservations}){
 revision(asset,expectedRevision);
 requireThat(central(actor)&&id(actorId),403,"Central resource transfer approval required.");
 requireThat(id(storageId)&&id(handoverRef)&&asset.status==="allocated"&&asset.loan===null&&
  id(asset.schoolId)&&["good","usable"].includes(asset.condition)&&Array.isArray(activeReservations)&&
  activeReservations.length===0,409,"Complete return, reservations and custody review first.");
 return {...asset,storageId,schoolId:null,custodianId:null,status:"available",revision:asset.revision+1,handoverRef,releasedBy:actorId};
}

// Reservation collision checks must run against complete, current server locks
// inside the same transaction as reservation creation. Not a live calendar.
export function prepareClassroomSession({actor,actorId,schoolId,school,programmeId,programme,facilitatorId,facilitator,
 sessionId,venueId,startsAt,endsAt,packId,assetIds,assets,reservations,now}){
 requireThat(id(actorId)&&id(schoolId)&&ready(school)&&manager(actor,schoolId),403,"Current centre administrator required.");
 requireThat([programmeId,facilitatorId,sessionId,venueId,packId].every(id)&&programme?.schoolId===schoolId&&
  programme.status==="active"&&Array.isArray(programme.facilitatorIds)&&programme.facilitatorIds.includes(facilitatorId)&&
  isApprovedProfile(facilitator)&&facilitator.role==="teacher"&&facilitator.schoolId===schoolId&&
  facilitator.schoolVerificationStatus==="verified"&&!facilitator.supportMode,403,"Current assigned facilitator required.");
 requireThat(Number.isSafeInteger(now)&&Number.isSafeInteger(startsAt)&&Number.isSafeInteger(endsAt)&&
  startsAt>=now&&endsAt>startsAt&&endsAt-startsAt<=12*3600000,400,"Valid classroom time required.");
 requireThat(Array.isArray(assetIds)&&assetIds.length<=20&&assetIds.every(id)&&new Set(assetIds).size===assetIds.length&&
  Array.isArray(assets)&&assets.length===assetIds.length,400,"Valid equipment selection required.");
 for(const assetId of assetIds){
  const asset=assets.find(x=>x.assetId===assetId);
  requireThat(asset?.kind==="equipment"&&asset.schoolId===schoolId&&asset.status==="allocated"&&
   ["good","usable"].includes(asset.condition),409,"Selected equipment unavailable.");
 }
 requireThat(Array.isArray(reservations)&&reservations.every(r=>id(r.sessionId)&&id(r.venueId)&&id(r.facilitatorId)&&
  Number.isSafeInteger(r.startsAt)&&Number.isSafeInteger(r.endsAt)&&r.endsAt>r.startsAt&&
  Array.isArray(r.assetIds)&&r.assetIds.every(id)&&["scheduled","completed","cancelled"].includes(r.status)),409,"Complete reservation evidence required.");
 requireThat(!reservations.some(r=>r.sessionId===sessionId||
  (r.status==="scheduled"&&startsAt<r.endsAt&&endsAt>r.startsAt&&
   (r.venueId===venueId||r.facilitatorId===facilitatorId||r.assetIds.some(x=>assetIds.includes(x))))),409,"Classroom, facilitator or equipment booking conflict.");
 return {schemaVersion:1,sessionId,schoolId,programmeId,facilitatorId,venueId,startsAt,endsAt,packId,
  assetIds:[...assetIds],status:"scheduled",createdBy:actorId};
}
