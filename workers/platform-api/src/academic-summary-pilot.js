import {isApprovedProfile} from "../../../js/profile-approval.js";
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const only=(data,keys)=>data&&typeof data==="object"&&!Array.isArray(data)&&Object.keys(data).every(k=>keys.includes(k))&&keys.every(k=>Object.hasOwn(data,k));
const current=(grant,uid,now)=>grant?.uid===uid&&grant.active===true&&grant.syntheticOnly===true&&Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now;
import {readCommunityAcademicSummary} from "./community-academic-ledger.js";
export async function academicSummaryPilotRoute({path,data,user,env,transaction,digest,now=Date.now()}){
 check(env?.FIREBASE_PROJECT_ID==="speakout-portal-staging"&&env.COMMUNITY_ACADEMIC_SYNTHETIC_PILOT==="true",503,"Pilot unavailable.");
 check(path==="/v1/academic-summary-pilot/read"&&only(data,[]),400,"Invalid request.");
 check(id(user?.uid)&&isApprovedProfile(user.profile)&&user.profile.role==="school_admin"&&!user.profile.supportMode,403,"Approved school administrator required.");
 return transaction(async tx=>{
  const grant=await tx.get("communityAcademic/v1/summaryPilotGrants/"+user.uid);
  check(current(grant,user.uid,now)&&id(grant.schoolId)&&grant.schoolId===user.profile.schoolId&&id(grant.rosterId)&&id(grant.subjectId)&&id(grant.curriculumVersion)&&typeof grant.classLevel==="string"&&grant.classLevel.length>0&&grant.classLevel.length<=80,403,"Assigned synthetic summary required.");
  const learner=await tx.get("schoolStudentRoster/"+grant.rosterId);
  check(learner?.schoolId===grant.schoolId&&learner.managedLearner?.syntheticOnly===true&&id(learner.managedLearner.consentRef),403,"Synthetic learner required.");
  const consent=await tx.get("communityAcademic/v1/consents/"+learner.managedLearner.consentRef);
  check(consent?.syntheticOnly===true&&consent.rosterId===grant.rosterId&&consent.schoolId===grant.schoolId,403,"Synthetic consent required.");
  const result=await readCommunityAcademicSummary({actorId:user.uid,rosterId:grant.rosterId,classLevel:grant.classLevel,subjectId:grant.subjectId,curriculumVersion:grant.curriculumVersion,transaction:fn=>fn(tx),digest,now});
  return {syntheticOnly:true,summary:result.summary};
 });
}
