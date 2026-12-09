import {isApprovedProfile} from "../../../js/profile-approval.js";
import {SCHOOL_FRAMEWORK_REGISTRY} from "../../../js/school-framework-registry.js";

// Internal helpers only. No HTTP routes or production data writes are enabled here.
// Reuse the current schools / programmes / schoolStudentRoster identity model.
const isId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
const requireThat=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const checkId=v=>{requireThat(isId(v),400,"Invalid identifier.");return v;};
const active=s=>["approved","active"].includes(s?.status);
const validLevels=new Set(SCHOOL_FRAMEWORK_REGISTRY.frameworks.find(f=>f.id==="ng").stages
  .flatMap(s=>s.levels));
const cleanName=v=>{
  requireThat(typeof v==="string"&&v.trim().length>0&&v.trim().length<=80,400,"Enter a valid learner name.");
  return v.trim();
};
const regNumber=v=>{
  requireThat(typeof v==="string",400,"Registration number required.");
  const n=v.trim().toUpperCase().replace(/\s+/g,"");
  requireThat(/^[A-Z0-9_-]{1,80}$/.test(n),400,"Invalid registration number.");
  return n;
};
const centreReady=s=>active(s)&&s.institutionType==="community_learning_centre"&&
  s.communityLearning?.approved===true&&s.communityLearning?.safeguardingReady===true;

// Classify a previously registered institution rather than create a competing registry.
// A trained operator must separately verify the referenced readiness evidence.
export async function approveCommunityCentre({reviewerId,schoolId,readinessRef,transaction,now=()=>new Date().toISOString()}){
  checkId(reviewerId);checkId(schoolId);checkId(readinessRef);
  return transaction(async tx=>{
    const [reviewer,school]=await Promise.all([tx.get("users/"+reviewerId),tx.get("schools/"+schoolId)]);
    requireThat(isApprovedProfile(reviewer)&&reviewer.role==="super_admin"&&!reviewer.supportMode,403,"Central administrator required.");
    requireThat(active(school),409,"Register and approve the institution first.");
    requireThat(!school.institutionType||school.institutionType==="community_learning_centre",409,"Do not convert an existing school type.");
    requireThat(!school.communityLearning,409,"An existing centre decision requires separate review.");
    requireThat(typeof school.schoolCode==="string"&&school.schoolCode.trim(),409,"Institution code required.");
    const at=now();
    tx.patch("schools/"+schoolId,{institutionType:"community_learning_centre",
      communityLearning:{approved:true,safeguardingReady:true,readinessRef,reviewedBy:reviewerId,reviewedAt:at},
      updatedAt:at});
    return {schoolId,institutionType:"community_learning_centre"};
  });
}

async function context(tx,actorId,schoolId,programmeId){
  const [actor,school,programme]=await Promise.all([
    tx.get("users/"+actorId),tx.get("schools/"+schoolId),tx.get("programmes/"+programmeId)
  ]);
  requireThat(centreReady(school),403,"Approved community learning centre required.");
  requireThat(isApprovedProfile(actor)&&actor.schoolId===schoolId&&actor.schoolVerificationStatus==="verified"&&!actor.supportMode,
    403,"Current verified institution membership required.");
  requireThat(programme?.schoolId===schoolId&&programme.status==="active",403,"Active centre programme required.");
  const manager=actor.role==="school_admin";
  const assigned=actor.role==="teacher"&&Array.isArray(programme.facilitatorIds)&&programme.facilitatorIds.includes(actorId);
  requireThat(manager||assigned,403,"Current centre assignment required.");
  return {manager,school};
}

// School manager records independent guardian permission. The reference identifies a
// separately controlled evidence record; it is not the evidence itself.
export async function registerManagedLearner({actorId,schoolId,programmeId,registrationNumber,firstName,lastName,
  classLevel,consentRef,guardianPermissionConfirmed,transaction,digest,now=()=>new Date().toISOString()}){
  checkId(actorId);checkId(schoolId);checkId(programmeId);checkId(consentRef);
  const registration=regNumber(registrationNumber);
  const first=cleanName(firstName),last=cleanName(lastName);
  requireThat(validLevels.has(classLevel),400,"Choose a registered Nigerian class label.");
  requireThat(guardianPermissionConfirmed===true,400,"Verified guardian permission required.");
  const rosterId=await digest(schoolId+":"+registration);
  const path="schoolStudentRoster/"+rosterId;
  return transaction(async tx=>{
    const {manager,school}=await context(tx,actorId,schoolId,programmeId);
    requireThat(manager,403,"Centre administrator must verify guardian permission and approve intake.");
    const [record,claim]=await Promise.all([tx.get(path),tx.get("schoolStudentRegistrations/"+rosterId)]);
    if(record){
      requireThat(record.source==="community_managed"&&record.schoolId===schoolId&&
        record.registrationNumber===registration&&record.firstName===first&&record.lastName===last&&
        record.classLevel===classLevel&&record.managedLearner?.programmeId===programmeId&&
        record.managedLearner?.consentRef===consentRef&&record.managedLearner?.status==="enrolled"&&
        !record.linkedUserId&&!claim,409,"Existing learner or claim requires independent review.");
      return {rosterId,studentId:record.studentId,status:"enrolled"};
    }
    requireThat(!claim,409,"Existing registration claim requires review.");
    const at=now(),studentId="CL-"+rosterId.toUpperCase();
    tx.set(path,{firstName:first,lastName:last,fullName:first+" "+last,
      registrationNumber:registration,admissionNumber:registration,studentId,classLevel,level:classLevel,
      schoolId,schoolCode:school.schoolCode,schoolName:school.schoolName||school.name||"",
      status:"pre_enrolled",linkedUserId:"",linkedUserStatus:"",
      source:"community_managed",createdBy:actorId,createdAt:at,updatedBy:actorId,updatedAt:at,
      managedLearner:{version:1,status:"enrolled",programmeId,consentRef,verifiedBy:actorId,verifiedAt:at}});
    return {rosterId,studentId,status:"enrolled"};
  });
}

// Minimal private projection. Re-check the current assignment and centre state every read.
// This does not create an authentication account or permit room access.
export async function readManagedLearner({actorId,schoolId,programmeId,rosterId,transaction}){
  checkId(actorId);checkId(schoolId);checkId(programmeId);checkId(rosterId);
  return transaction(async tx=>{
    await context(tx,actorId,schoolId,programmeId);
    const row=await tx.get("schoolStudentRoster/"+rosterId);
    requireThat(row?.schoolId===schoolId&&row.source==="community_managed"&&
      row.managedLearner?.programmeId===programmeId&&row.managedLearner.status==="enrolled"&&
      isId(row.managedLearner.consentRef)&&["pre_enrolled","active"].includes(row.status),404,"Learner record unavailable.");
    return {rosterId,studentId:row.studentId,fullName:row.fullName,classLevel:row.classLevel};
  });
}
