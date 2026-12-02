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
    if (profile.status === status && profile.schoolId === school.id &&
        profile.registrationNumber === registrationNumber && claim?.userId === uid &&
        profile.schoolVerificationStatus === "pending") {
      return { status, schoolName: profile.schoolName };
    }
    if (!isApprovedProfile(profile)) reject(403, "An approved student account is required.");
    if (profile.schoolId || profile.schoolCode) {
      reject(409, "This account already has a school relationship. Contact SpeakOut to review it.");
    }
    if ((claim && claim.userId !== uid) ||
        (roster && (roster.schoolId !== school.id ||
          (roster.linkedUserId && roster.linkedUserId !== uid) ||
          !["pre_enrolled", "claim_pending", "active"].includes(roster.status)))) {
      reject(409, "This registration cannot be claimed online. Contact your school to review it.");
    }

    const at = now();
    const schoolName = institution.schoolName || institution.name || "";
    tx.patch(userPath, {
      schoolId: school.id,
      schoolCode: institution.schoolCode,
      schoolName,
      registrationNumber,
      admissionNumber: registrationNumber,
      rosterId: roster ? claimId : "",
      rosterMatched: Boolean(roster),
      status,
      approved: false,
      schoolVerificationStatus: "pending",
      verificationMethod: "registration-number-and-school-admin",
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
    if (roster) {
      tx.patch(rosterPath, {
        linkedUserId: uid,
        linkedUserStatus: status,
        status: "claim_pending",
        claimedAt: at,
        updatedAt: at
      });
    }
    return { status, schoolName };
  });
}
