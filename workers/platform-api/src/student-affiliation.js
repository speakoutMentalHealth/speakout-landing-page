import { isApprovedProfile } from "../../../js/profile-approval.js";

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

export async function requestStudentAffiliation({
  uid, school, registrationNumber, transaction, digest, now = () => new Date().toISOString()
}) {
  if (!registrationNumber || registrationNumber.length > 80) {
    reject(400, "Enter your student registration or matric number.");
  }

  const userPath = "users/" + uid;
  const claimId = await digest(school.id + ":" + registrationNumber);
  const claimPath = "schoolStudentRegistrations/" + claimId;
  const rosterPath = "schoolStudentRoster/" + claimId;
  return transaction(async tx => {
    const [profile, institution, claim, roster] = await Promise.all([
      tx.get(userPath), tx.get("schools/" + school.id), tx.get(claimPath), tx.get(rosterPath)
    ]);
    if (profile?.role !== "student") reject(403, "A SpeakOut student account is required.");
    if (!institution || !["approved", "active"].includes(institution.status) ||
        institution.schoolCode !== school.schoolCode) {
      reject(409, "This school code has changed or is no longer active.");
    }

    const status = "pending_school_approval";
    if (!isApprovedProfile(profile)) reject(403, "An approved student account is required.");
    if (profile.schoolId || profile.schoolCode) {
      reject(409, "This account already has a school relationship. Contact SpeakOut to review it.");
    }
    if (profile.pendingAffiliationSchoolId) {
      if (profile.pendingAffiliationSchoolId === school.id && profile.pendingAffiliationRegistration === registrationNumber &&
          claim?.userId === uid) return { status, schoolName: profile.pendingAffiliationSchoolName };
      reject(409, "A school verification request is already pending.");
    }
    if (roster?.source === "community_managed" || roster?.managedLearner) reject(409,"This registration requires a community learner identity review.");
    if ((claim && claim.userId !== uid) ||
        (roster && (roster.schoolId !== school.id ||
          (roster.linkedUserId && roster.linkedUserId !== uid) ||
          !["pre_enrolled", "claim_pending", "active"].includes(roster.status)))) {
      reject(409, "This registration cannot be claimed online. Contact your school to review it.");
    }

    const at = now();
    const schoolName = institution.schoolName || institution.name || "";
    tx.patch(userPath, {
      pendingAffiliationSchoolId: school.id,
      pendingAffiliationSchoolName: schoolName,
      pendingAffiliationRegistration: registrationNumber,
      schoolAffiliationRequestedAt: at,
      updatedAt: at
    });
    tx.set(claimPath, {
      userId: uid,
      schoolId: school.id,
      schoolCode: institution.schoolCode,
      registrationNumber,
      status: "pending",
      createdAt: claim?.createdAt || at,
      updatedAt: at
    });
    return { status, schoolName };
  });
}

export async function reviewStudentAffiliation({
  tx, reviewerId, targetId, decision, digest, now = () => new Date().toISOString()
}) {
  if (!["approved", "rejected"].includes(decision)) reject(400, "Approve or reject this school request.");
  const userPath = "users/" + targetId;
  const [reviewer, profile] = await Promise.all([tx.get("users/" + reviewerId), tx.get(userPath)]);
  const schoolId = profile?.pendingAffiliationSchoolId;
  if (!isApprovedProfile(reviewer) || !["school", "school_admin"].includes(reviewer.role) ||
      !schoolId || reviewer.schoolId !== schoolId) reject(403, "This request is outside your school.");
  if (!isApprovedProfile(profile) || profile.role !== "student" || profile.schoolId || profile.schoolCode) {
    reject(409, "This account is no longer eligible for affiliation.");
  }

  const registrationNumber = profile.pendingAffiliationRegistration;
  const claimId = await digest(schoolId + ":" + registrationNumber);
  const claimPath = "schoolStudentRegistrations/" + claimId;
  const rosterPath = "schoolStudentRoster/" + claimId;
  const [institution, claim, roster] = await Promise.all([
    tx.get("schools/" + schoolId), tx.get(claimPath), tx.get(rosterPath)
  ]);
  if (claim?.userId !== targetId || claim.schoolId !== schoolId || claim.status !== "pending") {
    reject(409, "The registration claim has changed. Reload the requests.");
  }

  const at = now();
  const review = { reviewedBy: reviewerId, reviewedAt: at, updatedAt: at };
  const clear = {
    pendingAffiliationSchoolId: null,
    pendingAffiliationSchoolName: null,
    pendingAffiliationRegistration: null,
    schoolAffiliationDecision: decision,
    schoolAffiliationReviewedAt: at,
    schoolAffiliationReviewedBy: reviewerId,
    updatedAt: at
  };
  if (decision === "rejected") {
    tx.delete(claimPath);
    tx.patch(userPath, clear);
    return { status: decision };
  }

  if (roster?.source === "community_managed" || roster?.managedLearner) reject(409,"This registration requires a community learner identity review.");
  if (!institution || !["approved", "active"].includes(institution.status) || institution.schoolCode !== claim.schoolCode ||
      roster?.schoolId !== schoolId || !["pre_enrolled", "active", "claim_pending"].includes(roster.status) ||
      (roster.linkedUserId && roster.linkedUserId !== targetId) || !roster.classLevel) {
    reject(409, "Confirm the active roster entry and class before approving.");
  }
  tx.patch(userPath, {
    ...clear, schoolId, schoolName: institution.schoolName || institution.name || "", schoolCode: institution.schoolCode,
    registrationNumber, admissionNumber: registrationNumber, rosterId: claimId, rosterMatched: true,
    classLevel: roster.classLevel, level: roster.classLevel, schoolVerificationStatus: "verified",
    verificationMethod: "registration-number-and-school-admin"
  });
  tx.patch(claimPath, { ...review, status: "verified" });
  tx.patch(rosterPath, { ...review, linkedUserId: targetId, linkedUserStatus: "approved", status: "active" });
  return { status: decision };
}
