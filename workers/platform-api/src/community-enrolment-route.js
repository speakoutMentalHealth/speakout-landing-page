import {isApprovedProfile} from "../../../js/profile-approval.js";
import {registerManagedLearner,readManagedLearner} from "./community-learning-centre.js";
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const root="communityAcademic/v1/";
const allowedKeys=(data,keys)=>data&&typeof data==="object"&&!Array.isArray(data)&&Object.keys(data).every(k=>keys.includes(k));
export const communityEnrolmentEnabled=env=>env?.FIREBASE_PROJECT_ID==="speakout-portal-staging"&&env.COMMUNITY_ENROLMENT_SYNTHETIC_PILOT==="true";
async function scoped(tx,uid,now){
 const [actor,grant]=await Promise.all([tx.get("users/"+uid),tx.get(root+"enrolmentPilotGrants/"+uid)]);
 check(isApprovedProfile(actor)&&actor.role==="school_admin"&&actor.schoolVerificationStatus==="verified"&&
  !actor.supportMode&&id(actor.schoolId)&&grant?.uid===uid&&grant.schoolId===actor.schoolId&&
  grant.active===true&&grant.syntheticOnly===true&&id(grant.programmeId)&&
  Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now,403,"Verified pilot centre administrator required.");
 const [centre,programme,readiness]=await Promise.all([tx.get("schools/"+actor.schoolId),tx.get("programmes/"+grant.programmeId),
  tx.get(root+"enrolmentPilotCentres/"+actor.schoolId)]);
 check(["approved","active"].includes(centre?.status)&&centre.institutionType==="community_learning_centre"&&
  centre.communityLearning?.approved===true&&centre.communityLearning?.safeguardingReady===true&&
  programme?.schoolId===actor.schoolId&&programme.status==="active"&&readiness?.schoolId===actor.schoolId&&
  readiness.programmeId===grant.programmeId&&readiness.syntheticOnly===true&&readiness.status==="approved"&&
  Number.isSafeInteger(readiness.expiresAt)&&readiness.expiresAt>now,403,"Approved synthetic pilot centre required.");
 return {schoolId:actor.schoolId,programmeId:grant.programmeId};
}
function reg(v){check(typeof v==="string",400,"Registration required.");const n=v.trim().toUpperCase().replace(/\s+/g,"");check(/^[A-Z0-9_-]{1,80}$/.test(n),400,"Invalid registration.");return n;}
function name(v){check(typeof v==="string"&&v.trim().length>0&&v.trim().length<=80,400,"Valid learner name required.");return v.trim();}
async function evidence(tx,consentRef,rosterId,scope,now,actorId){
 check(id(consentRef),400,"Consent reference required.");
 const c=await tx.get(root+"consents/"+consentRef);
 check(c?.status==="verified"&&c.syntheticOnly===true&&c.scope==="academic-records"&&
  c.rosterId===rosterId&&c.schoolId===scope.schoolId&&c.programmeId===scope.programmeId&&
  id(c.verifiedBy)&&c.verifiedBy!==actorId&&Number.isSafeInteger(c.expiresAt)&&c.expiresAt>now,403,"Current independent synthetic consent evidence required.");
 return c;
}
export async function communityEnrolmentRoute({path,data,user,env,transaction,digest,now=Date.now()}){
 check(communityEnrolmentEnabled(env),503,"Community enrolment pilot is not enabled.");
 check(id(user?.uid)&&user.profile?.role==="school_admin"&&!user.profile.supportMode,403,"Centre administrator required.");
 const action=path.slice("/v1/community-enrolment/".length);
 const keys=action==="status"?[]:action==="register"?["registrationNumber","firstName","lastName","classLevel","consentRef"]:action==="read"?["rosterId"]:null;
 check(keys&&allowedKeys(data,keys),400,"Invalid pilot request.");
 return transaction(async tx=>{
  const scope=await scoped(tx,user.uid,now);
  if(action==="status")return {enabled:true,syntheticOnly:true};
  // Bounded one-record operations; no collection scans or automatic retries.
  if(action==="register"){
   const registrationNumber=reg(data.registrationNumber),firstName=name(data.firstName),lastName=name(data.lastName);
   const rosterId=await digest(scope.schoolId+":"+registrationNumber);
   const consent=await evidence(tx,data.consentRef,rosterId,scope,now,user.uid);
   check(consent.classLevel===data.classLevel&&consent.learnerNameDigest===await digest(JSON.stringify([firstName,lastName])),
    403,"Consent evidence does not match the learner and class.");
   return registerManagedLearner({...scope,actorId:user.uid,registrationNumber,firstName,lastName,classLevel:data.classLevel,
    consentRef:data.consentRef,guardianPermissionConfirmed:true,transaction:fn=>fn(tx),digest,now:()=>new Date(now).toISOString()});
  }
  check(id(data.rosterId),400,"Valid learner identifier required.");
  const row=await tx.get("schoolStudentRoster/"+data.rosterId);
  check(row?.schoolId===scope.schoolId&&row.source==="community_managed"&&row.managedLearner?.programmeId===scope.programmeId,404,"Learner record unavailable.");
  await evidence(tx,row.managedLearner.consentRef,data.rosterId,scope,now,user.uid);
  return readManagedLearner({...scope,actorId:user.uid,rosterId:data.rosterId,transaction:fn=>fn(tx)});
 });
}
