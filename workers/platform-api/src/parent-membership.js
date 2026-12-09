import {isApprovedProfile} from "../../../js/profile-approval.js";

// Internal transaction helpers only. Do not expose as public routes until
// authenticated dispatch, guardian verification procedure and rate limits are reviewed.
const validId = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const pendingParent = p => p?.role === "parent" && ["pending","pending_school_approval"].includes(p.status);
const activeSchool = s => ["approved","active"].includes(s?.status);
const verifiedStudent = (p, schoolId) => isApprovedProfile(p) && p.role === "student" &&
  p.schoolId === schoolId && p.schoolVerificationStatus === "verified";
function requireThat(ok, status, message) {
  if (!ok) throw Object.assign(new Error(message),{status});
}
function checkedId(value) {
  requireThat(validId(value),400,"Invalid account or school identifier.");
  return value;
}

export async function requestParentMembership({uid,studentId,schoolId,transaction,digest,now=()=>new Date().toISOString()}) {
  checkedId(uid); checkedId(studentId); checkedId(schoolId);
  requireThat(uid!==studentId,400,"Invalid relationship.");
  const linkId=await digest(uid+":"+studentId);
  const path="parentStudentLinks/"+linkId;
  return transaction(async tx=>{
    const [parent,student,school,link]=await Promise.all([
      tx.get("users/"+uid),tx.get("users/"+studentId),tx.get("schools/"+schoolId),tx.get(path)
    ]);
    requireThat(pendingParent(parent) && parent.schoolId===schoolId,403,"A pending school parent account is required.");
    requireThat(activeSchool(school) && verifiedStudent(student,schoolId),403,"The requested relationship is unavailable.");
    if(link?.status==="pending" && link.parentId===uid && link.studentId===studentId && link.schoolId===schoolId)
      return {status:"pending"};
    requireThat(!link || (["rejected","cancelled"].includes(link.status) && link.parentId===uid &&
      link.studentId===studentId && link.schoolId===schoolId),409,"This relationship requires review.");
    const at=now();
    tx.set(path,{parentId:uid,studentId,schoolId,schoolCode:school.schoolCode||"",status:"pending",
      approvalRequired:true,reviewSource:"",reviewedBy:"",reviewedAt:null,approvedAt:null,
      createdAt:link?.createdAt||at,updatedAt:at});
    return {status:"pending"};
  });
}

// A current school administrator must independently confirm guardian identity
// using the school's approved procedure. The attestation is not identity proof itself.
export async function reviewParentMembership({reviewerId,parentId,studentId,decision,guardianVerified,
  transaction,digest,now=()=>new Date().toISOString()}) {
  checkedId(reviewerId); checkedId(parentId); checkedId(studentId);
  requireThat(reviewerId!==parentId && reviewerId!==studentId && parentId!==studentId,403,"Independent review required.");
  requireThat(["approved","rejected"].includes(decision),400,"Invalid review decision.");
  const linkId=await digest(parentId+":"+studentId);
  const path="parentStudentLinks/"+linkId;
  return transaction(async tx=>{
    const [reviewer,parent,student,link]=await Promise.all([
      tx.get("users/"+reviewerId),tx.get("users/"+parentId),tx.get("users/"+studentId),tx.get(path)
    ]);
    const schoolId=link?.schoolId;
    requireThat(validId(schoolId) && isApprovedProfile(reviewer) && reviewer.role==="school_admin" &&
      reviewer.schoolId===schoolId && reviewer.schoolVerificationStatus==="verified",403,"Verified school administrator required.");
    requireThat(pendingParent(parent) && parent.schoolId===schoolId && link.status==="pending" &&
      link.parentId===parentId && link.studentId===studentId,409,"The pending request has changed.");
    const school=await tx.get("schools/"+schoolId);
    requireThat(activeSchool(school),409,"School is no longer active.");
    const at=now();
    if(decision==="approved"){
      requireThat(guardianVerified===true && verifiedStudent(student,schoolId),409,"Confirm the guardian and current student affiliation first.");
      tx.patch("users/"+parentId,{status:"approved",approved:true,schoolVerificationStatus:"verified",
        reviewedBy:reviewerId,reviewedAt:at,updatedAt:at});
    }
    tx.patch(path,{status:decision,reviewSource:"school",reviewedBy:reviewerId,reviewedAt:at,
      approvedAt:decision==="approved"?at:null,guardianVerificationVersion:decision==="approved"?"school-review-v1":null,updatedAt:at});
    return {status:decision};
  });
}

// This only determines parent relationship eligibility, not room access or age.
export async function verifiedParentRelationship({get,parentId,studentId,digest}) {
  if(!validId(parentId)||!validId(studentId)||parentId===studentId)return false;
  const [parent,student,link]=await Promise.all([
    get("users/"+parentId),get("users/"+studentId),get("parentStudentLinks/"+await digest(parentId+":"+studentId))
  ]);
  const schoolId=parent?.schoolId;
  if(!validId(schoolId)||!isApprovedProfile(parent)||parent.role!=="parent"||
    parent.schoolVerificationStatus!=="verified"||!verifiedStudent(student,schoolId)||
    link?.status!=="approved"||link.parentId!==parentId||link.studentId!==studentId||link.schoolId!==schoolId||
    link.reviewSource!=="school"||link.guardianVerificationVersion!=="school-review-v1"||
    !validId(link.reviewedBy)||link.reviewedBy===parentId||link.reviewedBy===studentId||
    !link.approvedAt)return false;
  return activeSchool(await get("schools/"+schoolId));
}
