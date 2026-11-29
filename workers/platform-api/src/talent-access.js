import {isApprovedProfile} from "../../../js/profile-approval.js";
import {talentError} from "./talent-scoring.js";

export const talentId = value => {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(value) || /^__.*__$/.test(value)) talentError(400,"Invalid programme identifier.");
  return value;
};

export function stagePath(editionId, stageId) {
  return "talentEditions/" + talentId(editionId) + "/stages/" + talentId(stageId);
}

export async function activeSchool(get, editionId, root, schoolId) {
  const base = "talentEditions/" + editionId;
  const [edition, activation, school] = await Promise.all([
    get(base), get(root + "/schools/" + schoolId), get("schools/" + schoolId)
  ]);
  if (edition?.active !== true || activation?.active !== true || !["approved","active"].includes(school?.status)) {
    talentError(403,"This institution has no active programme authorization.");
  }
  const locations = await Promise.all(activation.locations.map(location => get(base + "/locations/" + location)));
  const [zone,state,lga] = locations;
  if (locations.some(location => location?.active !== true) || zone.level !== "zone" || state.level !== "state" ||
      lga.level !== "lga" || state.parent !== activation.locations[0] || lga.parent !== activation.locations[1]) {
    talentError(403,"This institution’s geographic pathway is inactive.");
  }
  return activation;
}

export async function verifiedCandidate(get, uid, schoolId, digest, normalizeRegistration) {
  const profile = await get("users/" + uid);
  const registration = normalizeRegistration(profile?.registrationNumber || profile?.admissionNumber);
  if (!isApprovedProfile(profile) || profile.role !== "student" || profile.schoolId !== schoolId ||
      profile.schoolVerificationStatus !== "verified" || !registration) talentError(403,"A verified school candidate is required.");
  const roster = await get("schoolStudentRoster/" + await digest(schoolId + ":" + registration));
  if (roster?.schoolId !== schoolId || roster.linkedUserId !== uid ||
      roster.linkedUserStatus !== "approved" || roster.status !== "active" || !roster.classLevel) {
    talentError(403,"An active linked school roster record is required.");
  }
  return {classLevel:roster.classLevel};
}

export const talentExam = (root, schoolId, category) => root + "/forms/" + schoolId + "~" + category;
export const participantPath = (root, uid) => root + "/candidates/" + uid;
export const admissionPath = (root, uid, slot) => root + "/admissions/" + uid + "~" + slot;

export async function checkTalentAttempt({tx, exam, examId, uid, schoolId, key, start, now, digest, enabled}) {
  if (!enabled) talentError(503,"Talent Discovery is unavailable on this deployment.");
  const {editionId,stageId,category,slot} = exam.talent;
  const root = stagePath(editionId,stageId);
  const [stage, member, forms] = await Promise.all([
    tx.get(root), tx.get(participantPath(root,uid)), tx.get(talentExam(root,schoolId,category))
  ]);
  await activeSchool(tx.get,editionId,root,schoolId);
  if (!stage || stage.status !== "open" || member?.schoolId !== schoolId || member.category !== category ||
      member.consentVersion !== stage.consentVersion || member.withdrawn ||
      ![1,2].includes(slot) || forms?.["slot" + slot] !== examId) talentError(403,"This supervised attempt is unavailable.");
  if (!start) return {extraMinutes:0};
  if (now < stage.opensAt || now >= stage.closesAt) talentError(409,"The programme stage is outside its scheduled window.");
  const path = admissionPath(root,uid,slot);
  const admission = await tx.get(path);
  if (!admission || admission.usedAt || admission.expiresAt <= now || admission.examId !== examId ||
      typeof key !== "string" || !/^[a-f0-9-]{36}$/.test(key) || admission.digest !== await digest(path + ":" + key)) {
    talentError(403,"A current admission code from the invigilator is required.");
  }
  const [device,invigilator,otherAttempt] = await Promise.all([
    tx.get(root + "/devices/" + admission.deviceId), tx.get("users/" + admission.issuedBy),
    forms.slot1 && forms.slot2 ? tx.get("examSchools/" + schoolId + "/exams/" +
      forms[slot === 1 ? "slot2" : "slot1"] + "/attempts/" + uid) : null
  ]);
  if (device?.active !== true || device.schoolId !== schoolId || device.invigilator !== admission.issuedBy ||
      invigilator?.schoolId !== schoolId || !isApprovedProfile(invigilator) ||
      !["teacher","school_admin","school"].includes(invigilator.role)) talentError(403,"The invigilator or device is no longer approved.");
  if (otherAttempt?.status === "in_progress") talentError(409,"Resume or collect your previous attempt before starting another.");
  return {extraMinutes:member.extraMinutes, consume:() => tx.patch(path,{usedAt:now})};
}
