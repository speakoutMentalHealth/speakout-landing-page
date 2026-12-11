import {isApprovedProfile} from "../../../js/profile-approval.js";
import {requestParentMembership,reviewParentMembership} from "./parent-membership.js";
const root="communityAcademic/v1/";
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const enabled=env=>env?.FIREBASE_PROJECT_ID==="speakout-portal-staging"&&env.PARENT_MEMBERSHIP_SYNTHETIC_PILOT==="true";
const exact=(data,keys)=>data&&typeof data==="object"&&!Array.isArray(data)&&Object.keys(data).length===keys.length&&keys.every(k=>Object.hasOwn(data,k));
const validInvite=(v,parentId,now)=>v?.parentId===parentId&&v.syntheticOnly===true&&v.active===true&&
 [v.schoolId,v.studentId,v.reviewerId,v.evidenceId].every(id)&&new Set([parentId,v.studentId,v.reviewerId]).size===3&&
 Number.isSafeInteger(v.expiresAt)&&v.expiresAt>now;
const pending=p=>p?.role==="parent"&&["pending","pending_school_approval"].includes(p.status)&&!p.supportMode;

// Normal school approval must not bypass an invited synthetic parent's workflow.
// No extra database reads outside the isolated enabled staging environment.
export async function requireLegacyParentApprovalAllowed({tx,env,parentId}){
 if(!enabled(env)||!id(parentId))return;
 const invite=await tx.get(root+"parentPilotInvites/"+parentId);
 check(invite?.syntheticOnly!==true,409,"Use the independent parent membership pilot review.");
}

export async function parentMembershipPilotRoute({path,data,uid,env,transaction,digest,now=Date.now()}){
 check(enabled(env),503,"Parent membership pilot is not enabled.");
 check(id(uid),403,"Authenticated pilot participant required.");
 const action=path.slice("/v1/parent-membership-pilot/".length);
 check((["status","request"].includes(action)&&exact(data,[]))||
  (action==="review"&&exact(data,["parentId","decision"])&&id(data.parentId)&&["approved","rejected"].includes(data.decision)),
  400,"Invalid pilot request.");
 return transaction(async tx=>{
  const actor=await tx.get("users/"+uid);
  if(action==="status"&&isApprovedProfile(actor)&&actor.role==="school_admin"&&!actor.supportMode&&actor.schoolVerificationStatus==="verified"){
   const grant=await tx.get(root+"parentPilotReviewers/"+uid);
   check(grant?.uid===uid&&grant.schoolId===actor.schoolId&&grant.syntheticOnly===true&&grant.active===true&&
    Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now,403,"Current pilot reviewer assignment required.");
   return {mode:"reviewer",syntheticOnly:true};
  }
  const parentId=action==="review"?data.parentId:uid;
  const invite=await tx.get(root+"parentPilotInvites/"+parentId);
  check(validInvite(invite,parentId,now),403,"Current synthetic pilot invitation required.");
  const [parent,student,school,link]=await Promise.all([
   action==="review"?tx.get("users/"+parentId):actor,
   tx.get("users/"+invite.studentId),tx.get("schools/"+invite.schoolId),
   tx.get("parentStudentLinks/"+await digest(parentId+":"+invite.studentId))
  ]);
  check(parent?.role==="parent"&&!parent.supportMode&&parent.schoolId===invite.schoolId&&
   isApprovedProfile(student)&&student.role==="student"&&student.schoolId===invite.schoolId&&
   student.schoolVerificationStatus==="verified"&&["approved","active"].includes(school?.status),
   403,"Current synthetic school relationship required.");
  if(action==="status"){
   check(pending(parent)||isApprovedProfile(parent),403,"Pilot account unavailable.");
   // Do not expose student identity or arbitrary account lookup to a pending user.
   const approved=isApprovedProfile(parent)&&link?.status==="approved"&&link.reviewSource==="school"&&
    link.guardianVerificationVersion==="school-review-v1"&&link.reviewedBy===invite.reviewerId;
   return {mode:"parent",syntheticOnly:true,status:approved?"approved":link?.status==="pending"?"pending-review":"not-approved"};
  }
  check(pending(parent),409,"Pending parent required.");
  if(action==="request"){
   const result=await requestParentMembership({uid,parentId,studentId:invite.studentId,schoolId:invite.schoolId,
    transaction:fn=>fn(tx),digest,now:()=>new Date(now).toISOString()});
   return {status:result.status};
  }
  const grant=await tx.get(root+"parentPilotReviewers/"+uid);
  check(uid===invite.reviewerId&&isApprovedProfile(actor)&&actor.role==="school_admin"&&!actor.supportMode&&
   actor.schoolId===invite.schoolId&&actor.schoolVerificationStatus==="verified"&&grant?.uid===uid&&
   grant.schoolId===invite.schoolId&&grant.syntheticOnly===true&&grant.active===true&&
   Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now,403,"Assigned independent school reviewer required.");
  if(data.decision==="approved"){
   const evidence=await tx.get(root+"parentGuardianReviews/"+invite.evidenceId);
   check(evidence?.status==="verified"&&evidence.syntheticOnly===true&&evidence.parentId===parentId&&
    evidence.studentId===invite.studentId&&evidence.schoolId===invite.schoolId&&
    id(evidence.verifiedBy)&&![parentId,invite.studentId,uid].includes(evidence.verifiedBy)&&
    Number.isSafeInteger(evidence.expiresAt)&&evidence.expiresAt>now,403,"Independent guardian verification evidence required.");
  }
  const result=await reviewParentMembership({reviewerId:uid,parentId,studentId:invite.studentId,decision:data.decision,
   guardianVerified:data.decision==="approved",transaction:fn=>fn(tx),digest,now:()=>new Date(now).toISOString()});
  // Protected review provenance, separate from the legacy editable link.
  const receiptId=await digest(parentId+":"+invite.studentId);
  tx.set(root+"parentPilotReviewReceipts/"+receiptId,{parentId,studentId:invite.studentId,schoolId:invite.schoolId,
   reviewerId:uid,evidenceId:invite.evidenceId,decision:data.decision,syntheticOnly:true,reviewedAt:new Date(now).toISOString()});
  return {status:result.status};
 });
}
