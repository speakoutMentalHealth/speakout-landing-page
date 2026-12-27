import {isApprovedProfile} from "../../../js/profile-approval.js";
import {talentError} from "./talent-scoring.js";
import {validateFoundationSchool} from "./talent-scope.js";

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
export const deskReservationPath = (root, deviceId) => root + "/deskReservations/" + talentId(deviceId);

// Reserve one registered workstation at a time. A lease may expire before
// starting; an in-progress attempt must be submitted or formally collected.
// This is a server-side occupancy control, not cryptographic proof of presence.
export async function availableDesk(tx,root,deviceId,schoolId,candidateId,slot,now) {
  const path=deskReservationPath(root,deviceId), previous=await tx.get(path);
  if(!previous)return path;
  if(previous.schoolId!==schoolId || ![1,2].includes(previous.slot) ||
     !Number.isSafeInteger(previous.expiresAt) || typeof previous.digest!=="string")talentError(409,"Examination workstation reservation requires central review.");
  const priorCandidate=talentId(previous.candidateId), priorExam=talentId(previous.examId);
  const priorAttempt=await tx.get("examSchools/"+schoolId+"/exams/"+priorExam+"/attempts/"+priorCandidate);
  if(priorAttempt){
    if(!["submitted","graded","approved","released"].includes(priorAttempt.status))talentError(409,"This workstation has an unfinished sitting. Submit or collect it before reassignment.");
    return path;
  }
  const priorAdmission=await tx.get(admissionPath(root,priorCandidate,previous.slot));
  if(priorAdmission?.digest===previous.digest && priorAdmission.usedAt)talentError(409,"Workstation admission requires central review.");
  if(previous.expiresAt>now && (priorCandidate!==candidateId || previous.slot!==slot))talentError(409,"This workstation already has a pending admission.");
  return path;
}

export const schoolProgrammeDirectory = schoolId => "talentEditions/_programmeDirectory/schools/" + talentId(schoolId) + "/programmes";
export const invigilatorPath = (root,uid) => root + "/invigilators/" + talentId(uid);

export function talentStageOpen(stage, now) {
  return (stage.status === "open" || (stage.schoolAccess === true && stage.status === "scheduled")) &&
    now >= stage.opensAt && now < stage.closesAt;
}

export function rosterCategory(stage, classLevel) {
  const level = String(classLevel ?? "").trim().toLowerCase();
  return Object.entries(stage.categories ?? {}).find(([,definition]) => definition.classes.includes(level))?.[0] ?? null;
}

export async function talentExamAccess({get,exam,examId,schoolId,classLevel,now,enabled,requireWindow = true}) {
  if (!enabled) talentError(503,"Talent Discovery is unavailable on this deployment.");
  const {editionId,stageId,category,slot} = exam.talent;
  const root = stagePath(editionId,stageId);
  const [stage,forms] = await Promise.all([get(root),get(talentExam(root,schoolId,category))]);
  if (stage?.foundationSchool != null) validateFoundationSchool(schoolId,stage.foundationSchool);
  await activeSchool(get,editionId,root,schoolId);
  const eligibleState = stage?.status === "open" || (stage?.schoolAccess === true && stage.status === "scheduled");
  if (!eligibleState || (requireWindow && !talentStageOpen(stage,now)) || ![1,2].includes(slot) || forms?.["slot" + slot] !== examId ||
      ((stage.schoolAccess || stage.nationalPolicy === true) && rosterCategory(stage,classLevel) !== category)) {
    talentError(403,"This supervised attempt is unavailable.");
  }
  return {stage,root,forms};
}

export async function checkTalentAttempt({tx, exam, examId, uid, schoolId, classLevel, key, start, attempt, now, digest, enabled}) {
  const {category,slot} = exam.talent;
  const {stage,root,forms} = await talentExamAccess({get:tx.get,exam,examId,schoolId,classLevel,now,enabled,requireWindow:start});
  const member = await tx.get(participantPath(root,uid));
  if (member?.schoolId !== schoolId || member.category !== category ||
      member.consentVersion !== stage.consentVersion || member.withdrawn) talentError(403,"This supervised attempt is unavailable.");
  if (!start && !stage.controlledNational) return {extraMinutes:0};
  if (start && (now < stage.opensAt || now >= stage.closesAt)) talentError(409,"The programme stage is outside its scheduled window.");
  const path = admissionPath(root,uid,slot);
  const admission = await tx.get(path);
  if (!admission || admission.examId !== examId || (start ?
      (admission.usedAt || admission.expiresAt <= now || typeof key !== "string" || !/^[a-f0-9-]{36}$/.test(key) || admission.digest !== await digest(path + ":" + key)) :
      !admission.usedAt)) {
    talentError(403,"A current admission code from the invigilator is required.");
  }
  const [device,invigilator,otherAttempt,assignment] = await Promise.all([
    tx.get(root + "/devices/" + admission.deviceId), tx.get("users/" + admission.issuedBy),
    forms.slot1 && forms.slot2 ? tx.get("examSchools/" + schoolId + "/exams/" +
      forms[slot === 1 ? "slot2" : "slot1"] + "/attempts/" + uid) : null,
    (stage.schoolAccess || stage.controlledNational) ? tx.get(invigilatorPath(root,admission.issuedBy)) : null
  ]);
  if (((stage.schoolAccess || stage.controlledNational) && (assignment?.active !== true || assignment.schoolId !== schoolId)) || device?.active !== true || device.schoolId !== schoolId || device.invigilator !== admission.issuedBy ||
      invigilator?.schoolId !== schoolId || !isApprovedProfile(invigilator) ||
      !["teacher","school_admin","school"].includes(invigilator.role)) talentError(403,"The invigilator or device is no longer approved.");
  if(stage.controlledNational){
    const venue=device?.venueId && await tx.get(root+"/venues/"+device.venueId);
    if(venue?.active!==true || venue.schoolId!==schoolId || admission.venueId!==device.venueId)talentError(403,"The approved supervised examination venue is inactive.");
    if(start || attempt?.status==="in_progress"){
      const seat=await tx.get(deskReservationPath(root,admission.deviceId));
      if(seat?.schoolId!==schoolId || seat.candidateId!==uid || seat.slot!==slot || seat.examId!==examId || seat.digest!==admission.digest || seat.expiresAt!==admission.expiresAt)
        talentError(403,"This workstation is not reserved for your supervised sitting.");
    }
  }
  if (stage.controlledNational && otherAttempt) talentError(409,"Only one official examination sitting is permitted.");
  if (otherAttempt?.status === "in_progress") talentError(409,"Resume or collect your previous attempt before starting another.");
  return {extraMinutes:member.extraMinutes, ...(start?{consume:() => tx.patch(path,{usedAt:now})}:{})};
}

