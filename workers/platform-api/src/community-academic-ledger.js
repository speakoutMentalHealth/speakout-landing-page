import {isApprovedProfile} from "../../../js/profile-approval.js";
import {validateOfflinePack,prepareOfflineSubmission,reviewOfflineSubmission} from "./community-offline-academic.js";

// Internal transaction adapter. Not HTTP dispatch. The authenticated caller must
// provide the actor's actual UID; all other authorization evidence is loaded here.
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const requireThat=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const root="communityAcademic";
const privatePath=(collection,key)=>root+"/v1/"+collection+"/"+key;
const recordPath=key=>privatePath("records",key);
const receiptPath=key=>privatePath("receipts",key);
const isoDate=ms=>new Date(ms).toISOString().slice(0,10);
function checked(...values){requireThat(values.every(id),400,"Invalid academic identifier.");}
async function scope({tx,actorId,packId,rosterId,now}){
  const [actor,stored,learner]=await Promise.all([
    tx.get("users/"+actorId),tx.get(privatePath("packs",packId)),tx.get("schoolStudentRoster/"+rosterId)
  ]);
  requireThat(isApprovedProfile(actor)&&id(actor.schoolId)&&actor.schoolVerificationStatus==="verified"&&!actor.supportMode,
    403,"Verified institution membership required.");
  requireThat(stored?.packId===packId&&stored.schoolId===actor.schoolId&&stored.releaseStatus==="active",
    404,"Reviewed academic pack unavailable.");
  const pack=validateOfflinePack(stored);
  checked(pack.schoolId,pack.programmeId,stored.approval.reviewId);
  requireThat(pack.sessionDate<=isoDate(now),409,"Session has not occurred.");
  requireThat(learner?.schoolId===pack.schoolId&&learner.source==="community_managed"&&
    learner.managedLearner?.programmeId===pack.programmeId&&id(learner.managedLearner.consentRef),403,"Managed learner unavailable.");
  const [school,programme,consent,editorial]=await Promise.all([
    tx.get("schools/"+pack.schoolId),tx.get("programmes/"+pack.programmeId),
    tx.get(privatePath("consents",learner.managedLearner.consentRef)),
    tx.get(privatePath("packReviews",stored.approval.reviewId))
  ]);
  requireThat(consent?.status==="verified"&&consent.rosterId===rosterId&&consent.schoolId===pack.schoolId&&
    consent.scope==="academic-records"&&Number.isSafeInteger(consent.expiresAt)&&consent.expiresAt>now,
    403,"Current independent guardian permission required.");
  requireThat(editorial?.status==="approved"&&editorial.schoolId===pack.schoolId&&editorial.packId===packId&&
    editorial.version===pack.version&&editorial.manifestSha256===pack.manifestSha256,409,"Trusted pack review required.");
  return {actor,school,programme,learner,trustedPack:stored,pack};
}
const recordKey=async(digest,p,rosterId)=>digest([p.schoolId,p.programmeId,p.packId,p.sessionDate,rosterId].join(":"));
const asTime=now=>{requireThat(Number.isSafeInteger(now)&&now>=0&&now<=8640000000000000,400,"Invalid server time.");return new Date(now).toISOString();};

// Atomic record and receipt; current pack, roster, consent and reviewer evidence
// are always resolved from protected server records. Mutation IDs are actor scoped.
export async function submitCommunityAcademic({actorId,entry,transaction,digest,now=Date.now()}){
  checked(actorId,entry?.packId,entry?.rosterId,entry?.mutationId);
  const at=asTime(now);
  return transaction(async tx=>{
    const ctx=await scope({tx,actorId,packId:entry.packId,rosterId:entry.rosterId,now});
    const key=await recordKey(digest,ctx.pack,entry.rosterId);
    const receiptId=await digest(actorId+":"+entry.mutationId);
    const [previous,receipt]=await Promise.all([tx.get(recordPath(key)),tx.get(receiptPath(receiptId))]);
    requireThat(!receipt||receipt.recordId===key,409,"Mutation identifier already used.");
    const prepared=prepareOfflineSubmission({...ctx,actorId,entry,previous});
    if(prepared.duplicate){
      requireThat(receipt?.recordId===key&&receipt.actorId===actorId&&receipt.mutationId===entry.mutationId,
        409,"Record receipt mismatch; administrative review required.");
      return {recordId:key,status:previous.status,duplicate:true};
    }
    requireThat(!receipt,409,"Existing mutation receipt requires review.");
    const record={...prepared.record,schoolId:ctx.pack.schoolId,programmeId:ctx.pack.programmeId,
      subjectId:ctx.pack.subjectId,classLevel:ctx.pack.classLevel,curriculumVersion:ctx.pack.curriculumVersion,
      outcomeIds:ctx.pack.outcomeIds,createdAt:at,updatedAt:at};
    tx.set(recordPath(key),record);
    tx.set(receiptPath(receiptId),{recordId:key,actorId,mutationId:entry.mutationId,createdAt:at});
    return {recordId:key,status:"submitted",duplicate:false};
  });
}

// Maintain an approved-only learner summary; do not infer mastery or promote a
// learner from a score. No changes to conventional academicResults publication.
export async function reviewCommunityAcademic({reviewerId,recordId,decision,transaction,digest,now=Date.now()}){
  checked(reviewerId,recordId);
  const at=asTime(now);
  return transaction(async tx=>{
    const record=await tx.get(recordPath(recordId));
    requireThat(record?.payload&&id(record.payload.rosterId)&&id(record.payload.packId),404,"Record unavailable.");
    const ctx=await scope({tx,actorId:reviewerId,packId:record.payload.packId,rosterId:record.payload.rosterId,now});
    requireThat(ctx.actor.role==="school_admin"&&record.actorId!==reviewerId&&record.schoolId===ctx.pack.schoolId&&
      record.programmeId===ctx.pack.programmeId&&record.subjectId===ctx.pack.subjectId&&
      record.classLevel===ctx.pack.classLevel&&record.curriculumVersion===ctx.pack.curriculumVersion&&
      JSON.stringify(record.outcomeIds)===JSON.stringify(ctx.pack.outcomeIds)&&
      recordId===await recordKey(digest,ctx.pack,record.payload.rosterId),403,"Independent scoped review required.");
    const reviewed=reviewOfflineSubmission({...ctx,reviewerId,record,decision});
    const summaryId=await digest([record.schoolId,record.payload.rosterId,record.classLevel,record.subjectId,record.curriculumVersion].join(":"));
    const summaryPath=privatePath("summaries",summaryId);
    const auditPath=privatePath("audits",recordId+"-review");
    const [prior,audit]=await Promise.all([tx.get(summaryPath),tx.get(auditPath)]);
    requireThat(!audit,409,"Record already reviewed.");
    const base={schoolId:record.schoolId,rosterId:record.payload.rosterId,classLevel:record.classLevel,
      subjectId:record.subjectId,curriculumVersion:record.curriculumVersion};
    if(prior)requireThat(Object.entries(base).every(([k,v])=>prior[k]===v)&&
      ["present","absent","excused","reviewedSessions","scoredAssessments"].every(k=>Number.isSafeInteger(prior[k])&&prior[k]>=0)&&
      prior.reviewedSessions===prior.present+prior.absent+prior.excused&&prior.scoredAssessments<=prior.present,
      409,"Summary integrity review required.");
    if(decision==="approved"){
      const summary=prior||{...base,present:0,absent:0,excused:0,reviewedSessions:0,scoredAssessments:0};
      const attendance=record.payload.attendance;
      tx.set(summaryPath,{...summary,[attendance]:summary[attendance]+1,reviewedSessions:summary.reviewedSessions+1,
        scoredAssessments:summary.scoredAssessments+(record.payload.points===null?0:1),updatedAt:at});
    }
    tx.set(recordPath(recordId),{...reviewed,updatedAt:at,reviewedAt:at});
    tx.set(auditPath,{recordId,schoolId:record.schoolId,reviewerId,decision,createdAt:at});
    return {recordId,status:decision};
  });
}

// School admins see minimal approved-only aggregate, never direct child history
// for other schools. Central reporting needs a separate aggregate-only service.
export async function readCommunityAcademicSummary({actorId,rosterId,classLevel,subjectId,curriculumVersion,transaction,digest,now=Date.now()}){
  checked(actorId,rosterId,subjectId,curriculumVersion);
  requireThat(typeof classLevel==="string"&&classLevel.length>0&&classLevel.length<=80,400,"Class required.");
  asTime(now);
  return transaction(async tx=>{
    const [actor,learner]=await Promise.all([tx.get("users/"+actorId),tx.get("schoolStudentRoster/"+rosterId)]);
    requireThat(isApprovedProfile(actor)&&actor.role==="school_admin"&&actor.schoolVerificationStatus==="verified"&&
      !actor.supportMode&&id(actor.schoolId)&&learner?.schoolId===actor.schoolId&&learner.source==="community_managed"&&
      learner.managedLearner?.status==="enrolled"&&["active","pre_enrolled"].includes(learner.status)&&
      id(learner.managedLearner.consentRef),403,"Current scoped school administrator required.");
    const [school,consent]=await Promise.all([tx.get("schools/"+actor.schoolId),
      tx.get(privatePath("consents",learner.managedLearner.consentRef))]);
    requireThat(["approved","active"].includes(school?.status)&&school.institutionType==="community_learning_centre"&&
      school.communityLearning?.approved===true&&school.communityLearning?.safeguardingReady===true&&
      consent?.status==="verified"&&consent.schoolId===actor.schoolId&&consent.rosterId===rosterId&&
      consent.scope==="academic-records"&&Number.isSafeInteger(consent.expiresAt)&&consent.expiresAt>now,403,"Current centre and consent required.");
    const key=await digest([actor.schoolId,rosterId,classLevel,subjectId,curriculumVersion].join(":"));
    const summary=await tx.get(privatePath("summaries",key));
    if(!summary)return {summary:null};
    requireThat(summary.schoolId===actor.schoolId&&summary.rosterId===rosterId&&summary.classLevel===classLevel&&
      summary.subjectId===subjectId&&summary.curriculumVersion===curriculumVersion&&
      ["present","absent","excused","reviewedSessions","scoredAssessments"].every(k=>Number.isSafeInteger(summary[k])&&summary[k]>=0)&&
      summary.reviewedSessions===summary.present+summary.absent+summary.excused&&summary.scoredAssessments<=summary.present,409,"Summary integrity review required.");
    return {summary:{classLevel,subjectId,curriculumVersion,present:summary.present,absent:summary.absent,
      excused:summary.excused,reviewedSessions:summary.reviewedSessions,scoredAssessments:summary.scoredAssessments}};
  });
}
