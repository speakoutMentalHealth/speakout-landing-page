import {checkTalentAttempt, talentExamAccess, participantPath, activeSchool, stagePath} from "./talent-access.js";
import {DOMAINS} from "./talent-scoring.js";
import { isApprovedProfile } from "../../../js/profile-approval.js";

const SCHOOL_ADMINS = ["school", "school_admin"];
const STAFF = [...SCHOOL_ADMINS, "teacher"];
const MAX_QUESTIONS = 40;
const roleOf = profile => String(profile?.role || "").trim().toLowerCase();
const normalize = value => String(value ?? "").trim().toLowerCase();
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const forbid = () => fail(403, "This exam action is unavailable to your account.");
const missing = () => fail(404, "Exam or attempt not found.");
const conflict = message => fail(409, message);

function id(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(value) || /^__.*__$/.test(value)) fail(400, "Invalid identifier.");
  return value;
}

function text(value, limit) {
  if (typeof value !== "string" || !value.trim() || value.length > limit) fail(400, "Invalid or oversized text.");
  return value.trim();
}

function integer(value, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) fail(400, "Invalid number.");
  return value;
}

function map(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(400, "Expected an object.");
  return value;
}

function question(source, academyAnswerIndex) {
  const row = map(source);
  const type = row.type ?? "single";
  if (!["single", "multiple", "true_false", "theory"].includes(type)) fail(400, "Unsupported question type.");
  const result = {type, question:text(row.question ?? row.text, 600), points:integer(row.points ?? 1, 1, 100)};
  if (row.domain !== undefined) {
    if (!DOMAINS.includes(row.domain)) fail(400, "Unsupported question domain.");
    result.domain = row.domain;
  }
  if (type === "theory") return result;
  const rawOptions = type === "true_false" ? ["True", "False"] : row.options;
  if (!Array.isArray(rawOptions) || rawOptions.length < 2 || rawOptions.length > 6) fail(400, "Provide two to six options.");
  result.options = rawOptions.map(option => text(typeof option === "object" ? option?.text ?? option?.label : option, 180));
  if (new Set(result.options.map(normalize)).size !== result.options.length) fail(400, "Options must be distinct.");
  const correct = type === "multiple" ? row.correct : [academyAnswerIndex(row)];
  if (!Array.isArray(correct) || !correct.length || correct.length > result.options.length ||
      new Set(correct).size !== correct.length) fail(400, "Invalid answer key.");
  result.correct = correct.map(index => integer(index, 0, result.options.length - 1)).sort((a,b) => a-b);
  return result;
}

function shuffled(length) {
  const order = Array.from({length}, (_, i) => i);
  const entropy = new Uint32Array(1);
  for (let i = length - 1; i > 0; i--) {
    const range = i + 1;
    const limit = 2 ** 32 - (2 ** 32 % range);
    do { crypto.getRandomValues(entropy); } while (entropy[0] >= limit);
    const j = entropy[0] % range;
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function responses(value, exam, attempt) {
  const result = {};
  for (const [position, answer] of Object.entries(map(value))) {
    if (!/^(0|[1-9][0-9]?)$/.test(position) || Number(position) >= attempt.order.length) fail(400, "Unknown question.");
    const q = exam.questions[attempt.order[position]];
    if (q.type === "theory") {
      if (typeof answer !== "string" || answer.length > 2000) fail(400, "Theory answers can contain up to 2,000 characters.");
      result[position] = answer;
    } else if (q.type === "multiple") {
      if (!Array.isArray(answer) || answer.length > q.options.length || new Set(answer).size !== answer.length) fail(400, "Invalid choices.");
      result[position] = answer.map(index => integer(index, 0, q.options.length - 1)).sort((a,b) => a-b);
    } else {
      result[position] = integer(answer, 0, q.options.length - 1);
    }
  }
  return result;
}

function grade(exam, attempt) {
  let objective = 0;
  let maximum = 0;
  let theoryPending = false;
  const domainScores = {};
  attempt.order.forEach((index, position) => {
    const q = exam.questions[index];
    maximum += q.points;
    if (q.type === "theory") {
      theoryPending = true;
      return;
    }
    const response = attempt.answers[position];
    const choices = Array.isArray(response) ? response : [response];
    const points = choices.length === q.correct.length && choices.every((choice, i) => choice === q.correct[i]) ? q.points : 0;
    objective += points;
    if (q.domain) {
      const domain = domainScores[q.domain] ??= {points:0,maximum:0};
      domain.points += points;
      domain.maximum += q.points;
    }
  });
  return {objective, maximum, domainScores, status:theoryPending ? "submitted" : "graded", total:theoryPending ? null : objective};
}

function examSummary(exam) {
  const {id, title, classLevel, opensAt, closesAt, minutes, status, createdBy} = exam;
  return {id, title, classLevel, opensAt, closesAt, minutes, status, createdBy};
}

function receipt(exam, attempt) {
  const {status, revision, deadline, startedAt, submittedAt} = attempt;
  const result = status === "released"
    ? {title:exam.title, score:attempt.total, maximum:attempt.maximum, releasedAt:attempt.releasedAt}
    : null;
  return {status, revision, deadline, startedAt, submittedAt:submittedAt ?? null, result};
}

function candidateView(exam, attempt, now) {
  const view = {...receipt(exam, attempt), serverNow:now};
  if (attempt.status !== "in_progress") return view;
  return {
    ...view, answers:attempt.answers,
    questions:attempt.order.map(index => {
      const {type, question, points, options} = exam.questions[index];
      return {type, question, points, ...(options ? {options} : {})};
    })
  };
}

function staffAttempt(attempt) {
  return {
    studentId:attempt.studentId, status:attempt.status, startedAt:attempt.startedAt,
    deadline:attempt.deadline, savedAt:attempt.savedAt, answered:Object.values(attempt.answers || {}).filter(answer =>
      Array.isArray(answer) ? answer.length > 0 : typeof answer === "string" ? Boolean(answer.trim()) : true).length,
    submittedAt:attempt.submittedAt ?? null, score:attempt.total ?? null, maximum:attempt.maximum ?? null
  };
}

const examKeyDigest = (digest, schoolId, examId, key) => digest("exams:" + schoolId + ":" + examId + ":" + key);

export async function examsRoute({action, data, user, get, list, transaction, parentLinks, digest, academyAnswerIndex, normalizeRegistration, talentEnabled = false, now = Date.now}) {
  map(data);
  const uid = id(user.uid);
  const role = roleOf(user.profile);
  if (![...STAFF, "student", "parent", "super_admin"].includes(role)) forbid();
  const schoolId = id(role === "super_admin" ? data.schoolId : user.profile.schoolId);
  const root = "examSchools/" + schoolId;
  const staff = STAFF.includes(role);
  const schoolAdmin = SCHOOL_ADMINS.includes(role);
  const central = role === "super_admin";
  const verifyScope = async reader => {
    const [profile, school] = await Promise.all([reader("users/" + uid), reader("schools/" + schoolId)]);
    if (!isApprovedProfile(profile) || roleOf(profile) !== role ||
        (!central && profile.schoolId !== schoolId) ||
        (["teacher", "student", "parent"].includes(role) && profile.schoolVerificationStatus !== "verified") ||
        !["active", "approved"].includes(normalize(school?.status))) forbid();
    return profile;
  };
  const audit = (tx, event, details, at) => tx.set(root + "/audit/" + crypto.randomUUID(), {
    event, actorUid:uid, actorRole:role, at, ...details
  });
  const write = fn => transaction(async tx => fn(tx, await verifyScope(tx.get)));
  const paged = path => {
    if (data.cursor != null && (typeof data.cursor !== "string" || data.cursor.length > 2000)) fail(400, "Invalid page cursor.");
    return list(path, 50, data.cursor || "");
  };
  const linkedStudent = async (reader, studentId) => {
    const [link, student] = await Promise.all([
      reader("parentStudentLinks/" + await digest(uid + ":" + studentId)),
      reader("users/" + studentId)
    ]);
    if (link?.parentId !== uid || link?.studentId !== studentId || normalize(link?.status) !== "approved" ||
        student?.schoolId !== schoolId || roleOf(student) !== "student" || !isApprovedProfile(student) ||
        student.schoolVerificationStatus !== "verified") forbid();
    return student;
  };

  const rosterClass = async (reader, profile, studentId) => {
    const registration = normalizeRegistration(profile.registrationNumber || profile.admissionNumber);
    if (!registration) forbid();
    const roster = await reader("schoolStudentRoster/" + await digest(schoolId + ":" + registration));
    if (roster?.schoolId !== schoolId || roster.linkedUserId !== studentId ||
        roster.status !== "active" || roster.linkedUserStatus !== "approved" || !roster.classLevel) forbid();
    return normalize(roster.classLevel);
  };

  if (action === "context") {
    await verifyScope(get);
    return {role, schoolId};
  }
  if (action === "children") {
    if (role !== "parent") forbid();
    await verifyScope(get);
    const page = await parentLinks(uid);
    const links = page.documents.filter(link => link.parentId === uid && normalize(link.status) === "approved");
    const children = await Promise.all(links.slice(0, 20).map(async ({studentId, studentName}) => {
      try {
        await linkedStudent(get, id(studentId));
        return {studentId, studentName};
      } catch (error) {
        if (error.status === 403 || error.status === 400) return null;
        throw error;
      }
    }));
    return {children:children.filter(Boolean), truncated:page.truncated || links.length > 20};
  }
  if (action === "report-card" || action === "save-notice-settings") {
    if (!["student", "parent"].includes(role)) forbid();
    const preferencePath = root + "/noticeSettings/" + uid;
    if (action === "save-notice-settings") {
      if (typeof data.schedule !== "boolean" || typeof data.results !== "boolean") fail(400, "Choose notification preferences.");
      return write(async tx => {
        const settings = {schedule:data.schedule, results:data.results};
        tx.set(preferencePath, settings);
        return {settings};
      });
    }
    await verifyScope(get);
    const studentId = role === "parent" ? id(data.studentId) : uid;
    if (role === "parent") await linkedStudent(get, studentId);
    const [page, settings] = await Promise.all([
      paged(root + "/candidateResults/" + studentId + "/records"),
      get(preferencePath)
    ]);
    return {results:page.documents.map(({id, title, classLevel, score, maximum, releasedAt}) =>
      ({id, title, classLevel, score, maximum, releasedAt})),
    settings:{schedule:settings?.schedule ?? true, results:settings?.results ?? true},
    nextCursor:page.nextCursor || ""};
  }
  if (action === "banks") {
    if (!staff) forbid();
    await verifyScope(get);
    const page = await paged(root + "/banks");
    return {banks:page.documents.map(({id, title, questions}) => ({id, title, count:questions.length})), nextCursor:page.nextCursor || ""};
  }
  if (action === "import-bank") {
    if (!staff) forbid();
    const bankId = id(data.bankId);
    const title = text(data.title, 120);
    if (!Array.isArray(data.questions) || !data.questions.length || data.questions.length > MAX_QUESTIONS) {
      fail(400, "Import between 1 and 40 questions per bank.");
    }
    const questions = data.questions.map(item => question(item, academyAnswerIndex));
    return write(async tx => {
      const path = root + "/banks/" + bankId;
      const existing = await tx.get(path);
      if (existing) {
        if (existing.createdBy !== uid || existing.title !== title ||
            JSON.stringify(existing.questions.map(item => ({
          type:item.type, question:item.question, points:item.points, ...(item.domain ? {domain:item.domain} : {}),
          ...(item.type === "theory" ? {} : {options:item.options, correct:item.correct})
        }))) !== JSON.stringify(questions)) conflict("This bank identifier is already in use.");
        return {bank:{id:bankId, title, count:questions.length}};
      }
      const at = now();
      tx.set(path, {title, questions, createdBy:uid, createdAt:at});
      audit(tx, "bank_imported", {bankId}, at);
      return {bank:{id:bankId, title, count:questions.length}};
    });
  }
  if (action === "list") {
    const profile = await verifyScope(get);
    const learner = role === "parent" ? await linkedStudent(get, id(data.studentId)) : profile;
    const classLevel = ["student", "parent"].includes(role)
      ? await rosterClass(get, learner, role === "parent" ? data.studentId : uid) : "";
    const page = await paged(root + "/exams");
    const visible = page.documents.filter(exam => {
      if (["student", "parent"].includes(role)) return !exam.talent?.schoolAccess && exam.status === "scheduled" &&
        normalize(exam.classLevel) === classLevel;
      return schoolAdmin || central || exam.createdBy === uid;
    });
    return {exams:visible.map(exam => {
      const summary = examSummary(exam);
      if (["student", "parent"].includes(role)) delete summary.createdBy;
      return summary;
    }), nextCursor:page.nextCursor || ""};
  }

  const examId = id(data.examId);
  const examPath = root + "/exams/" + examId;
  if (action === "entry") {
    if (role !== "student") forbid();
    const profile = await verifyScope(get);
    const exam = await get(examPath);
    if (!exam?.talent?.schoolAccess || exam.status !== "scheduled") missing();
    const classLevel = await rosterClass(get,profile,uid);
    const {root:programme} = await talentExamAccess({get,exam,examId,schoolId,classLevel,now:now(),enabled:talentEnabled});
    if ((await get(participantPath(programme,uid)))?.withdrawn) forbid();
    return {exam:examSummary({...exam,id:examId})};
  }
  if (action === "create") {
    if (!staff) forbid();
    const bankId = id(data.bankId);
    const title = text(data.title, 120);
    const classLevel = text(data.classLevel, 80);
    const opensAt = integer(data.opensAt, 1, 8.64e15);
    const programmeDraft = data.programmeDraft === true;
    const closesAt = integer(data.closesAt, opensAt + 60000, Math.min(opensAt + (programmeDraft ? 92 : 7) * 86400000, 8.64e15));
    const minutes = integer(data.minutes, 1, Math.min(180, Math.floor((closesAt - opensAt) / 60000)));
    return write(async tx => {
      const existing = await tx.get(examPath);
      if (existing) {
        if (existing.createdBy !== uid || existing.title !== title || existing.classLevel !== classLevel ||
            existing.opensAt !== opensAt || existing.closesAt !== closesAt || existing.minutes !== minutes ||
            existing.bankId !== bankId || Boolean(existing.programmeDraft) !== programmeDraft || existing.questionCount !== data.count) conflict("This exam identifier is already in use.");
        return {exam:examSummary({...existing, id:examId})};
      }
      if (opensAt <= now()) fail(400, "Schedule the exam to open in the future.");
      const bank = await tx.get(root + "/banks/" + bankId);
      if (!bank) fail(404, "Question bank not found.");
      const questionCount = integer(data.count, 1, bank.questions.length);
      const exam = {title, classLevel, opensAt, closesAt, minutes, questionCount, bankId, programmeDraft, status:"draft", createdBy:uid, createdAt:now()};
      tx.set(examPath, exam);
      tx.set(examPath + "/private/paper", {questions:bank.questions});
      audit(tx, "exam_created", {examId, bankId}, exam.createdAt);
      return {exam:examSummary({...exam, id:examId})};
    });
  }

  if (action === "approve" || action === "rotate-key" || action === "cancel") {
    if (!schoolAdmin) forbid();
    return write(async tx => {
      const exam = await tx.get(examPath);
      if (!exam) missing();
      const at = now();
      if (action === "cancel") {
        if (exam.status === "cancelled") return {cancelled:true};
        if (at >= exam.opensAt) conflict("The exam can only be cancelled before it opens.");
        tx.patch(examPath, {status:"cancelled"});
        audit(tx, "exam_cancelled", {examId}, at);
        return {cancelled:true};
      }
      if (action === "approve" && exam.programmeDraft && !exam.talent?.schoolAccess) conflict("Bind this draft to a school qualifying stage first.");
      if (action === "approve" && (exam.status !== "draft" || exam.createdBy === uid)) {
        conflict("A different school administrator must approve the draft.");
      }
      if (action === "rotate-key" && exam.status !== "scheduled") conflict("Schedule this exam before rotating its key.");
      if (at >= (action === "approve" ? exam.opensAt : exam.closesAt)) conflict("The requested exam window has passed.");
      const key = crypto.randomUUID();
      const keyDigest = await examKeyDigest(digest, schoolId, examId, key);
      tx.patch(examPath, {status:"scheduled", ...(action === "approve" ? {approvedBy:uid, approvedAt:at} : {})});
      if (!exam.talent) tx.set(examPath + "/private/key", {digest:keyDigest});
      audit(tx, action === "approve" ? "exam_approved" : "exam_key_rotated", {examId}, at);
      return exam.talent ? {supervised:true} : {key};
    });
  }

  const mayManage = exam => {
    if (!schoolAdmin && !(role === "teacher" && exam.createdBy === uid)) forbid();
  };
  if (action === "monitor") {
    await verifyScope(get);
    const exam = await get(examPath);
    if (!exam) missing();
    if (!central) mayManage(exam);
    const page = await paged(examPath + "/attempts");
    const counts = {};
    for (const row of page.documents) {
      const status = row.status === "in_progress" && now() >= row.deadline ? "expired" : row.status;
      counts[status] = (counts[status] || 0) + 1;
    }
    const scored = page.documents.filter(attempt => Number.isFinite(attempt.total) && attempt.maximum > 0);
    const meanPercent = scored.length ? Math.round(scored.reduce((sum,item) => sum + 100 * item.total / item.maximum,0) / scored.length) : null;
    return {counts, meanPercent:central && scored.length < 5 ? null : meanPercent, attempts:central ? [] : page.documents.map(staffAttempt), nextCursor:page.nextCursor || ""};
  }

  return write(async (tx, profile) => {
    const exam = await tx.get(examPath);
    if (!exam || exam.status !== "scheduled") missing();
    const candidate = ["start", "resume", "save", "submit"].includes(action);
    if (candidate && role !== "student") forbid();
    const studentId = candidate || (action === "result" && role === "student") ? uid : id(data.studentId);
    const attemptPath = examPath + "/attempts/" + studentId;
    if (exam.talent && ["result","approve-result","release-result"].includes(action)) {
      if (!exam.talent.schoolAccess || !talentEnabled) forbid();
      const {editionId,stageId} = exam.talent;
      const programme = stagePath(editionId,stageId);
      if (action !== "result") {
        await activeSchool(tx.get,editionId,programme,schoolId);
        const member = await tx.get(participantPath(programme,studentId));
        if (!member || member.schoolId !== schoolId || member.withdrawn) forbid();
      }
    }
    if (action === "result") {
      if (role === "parent") await linkedStudent(tx.get, studentId);
      else if (role !== "student") forbid();
      const attempt = await tx.get(attemptPath);
      if (attempt?.status !== "released") fail(404, "No released result is available.");
      return {result:receipt(exam, attempt).result};
    }
    let classLevel;
    if (candidate) {
      classLevel = await rosterClass(tx.get, profile, uid);
      if (!exam.talent?.schoolAccess && classLevel !== normalize(exam.classLevel)) forbid();
    } else mayManage(exam);
    const attempt = await tx.get(attemptPath);
    const talent = exam.talent && candidate ? await checkTalentAttempt({
      tx, exam, examId, uid, schoolId, classLevel, key:data.key, start:action === "start" && !attempt,
      now:now(), digest, enabled:talentEnabled
    }) : null;
    const finish = (record, paper, at) => {
      const completed = {...record, ...grade(paper, record), submittedAt:at};
      tx.set(attemptPath, completed);
      audit(tx, "exam_submitted", {examId, studentId}, at);
      return candidateView(exam, completed, at);
    };
    if (action === "start" && !attempt) {
      const [paper, key] = await Promise.all([tx.get(examPath + "/private/paper"), tx.get(examPath + "/private/key")]);
      const at = now();
      if (!paper) fail(503, "The exam paper is unavailable.");
      if (at < exam.opensAt || at >= exam.closesAt) conflict("The exam is outside its scheduled window.");
      if (!talent && (typeof data.key !== "string" || !/^[a-f0-9-]{36}$/.test(data.key) ||
          key?.digest !== await examKeyDigest(digest, schoolId, examId, data.key))) forbid();
      const end = at + (exam.minutes + (talent?.extraMinutes || 0)) * 60000;
      if (talent && end > exam.closesAt) conflict("There is insufficient time for this supervised sitting. Contact the invigilator.");
      const record = {
        studentId, status:"in_progress", startedAt:at, deadline:Math.min(end, exam.closesAt),
        order:shuffled(paper.questions.length).slice(0, exam.questionCount), answers:{}, revision:0, savedAt:at
      };
      talent?.consume?.();
      tx.set(attemptPath, record);
      audit(tx, "exam_started", {examId, studentId}, at);
      return candidateView(paper, record, at);
    }
    if (!attempt) missing();
    if (candidate && attempt.status !== "in_progress") return candidateView(exam, attempt, now());
    if (action === "approve-result" || action === "release-result") {
      if (!schoolAdmin) forbid();
      const next = action === "approve-result" ? "approved" : "released";
      const expected = action === "approve-result" ? "graded" : "approved";
      if (attempt.status === next || (next === "approved" && attempt.status === "released")) return {status:attempt.status};
      const at = now();
      if (at < exam.closesAt || attempt.status !== expected) conflict("Complete the previous result stage after the exam closes.");
      // A released result is a snapshot. Never replace an earlier record on replay.
      const resultPath = root + "/candidateResults/" + studentId + "/records/" + examId;
      if (next === "released") {
        if (!Number.isSafeInteger(attempt.objective) || attempt.objective < 0 || attempt.objective > attempt.total ||
            !Number.isSafeInteger(attempt.total) || !Number.isSafeInteger(attempt.maximum) ||
            attempt.maximum < 1 || attempt.total < 0 || attempt.total > attempt.maximum) {
          conflict("Review the recorded marks before release.");
        }
        if (await tx.get(resultPath)) conflict("A released record already exists.");
      }
      tx.patch(attemptPath, {status:next, ...(next === "released" ? {releasedAt:at, releasedBy:uid} : {resultApprovedAt:at, resultApprovedBy:uid})});
      if (next === "released") tx.set(resultPath, {
        examId, studentId, approvedAt:attempt.resultApprovedAt, releasedBy:uid,
        approvedBy:attempt.resultApprovedBy ?? null, gradedBy:attempt.gradedBy ?? null,
        objective:attempt.objective, written:attempt.total-attempt.objective,
        title:exam.title, classLevel:exam.classLevel, score:attempt.total, maximum:attempt.maximum, releasedAt:at
      });
      audit(tx, action, {examId, studentId}, at);
      return {status:next};
    }
    const paper = await tx.get(examPath + "/private/paper");
    const at = now();
    if (!paper) fail(503, "The exam paper is unavailable.");
    if (candidate) {
      if (at >= attempt.deadline) return finish(attempt, paper, at);
      if (action === "start" || action === "resume") return candidateView(paper, attempt, at);
      if (action === "save" && attempt.lastSaveId === id(data.operationId)) return candidateView(paper, attempt, at);
      if (integer(data.revision, 0, Number.MAX_SAFE_INTEGER) !== attempt.revision) {
        conflict("A newer saved version exists. Reconcile your answers before retrying.");
      }
      const updated = {...attempt, answers:responses(data.answers, paper, attempt), revision:attempt.revision + 1, savedAt:at};
      if (action === "submit") return finish(updated, paper, at);
      updated.lastSaveId = id(data.operationId);
      tx.set(attemptPath, updated);
      return candidateView(paper, updated, at);
    }
    if (action === "collect") {
      if (attempt.status !== "in_progress") return {status:attempt.status};
      if (at < attempt.deadline) conflict("The attempt deadline has not passed.");
      return {status:finish(attempt, paper, at).status};
    }
    if (at < exam.closesAt || !["submitted", "graded"].includes(attempt.status)) {
      conflict("Theory grading opens when the exam closes.");
    }
    const theory = attempt.order.flatMap((index, position) => {
      const q = paper.questions[index];
      return q.type === "theory" ? [{position, question:q.question, maximum:q.points, answer:attempt.answers[position] ?? "",
        mark:attempt.theoryMarks?.[position] ?? null}] : [];
    });
    if (action === "theory") return {theory};
    if (action === "grade") {
      const raw = map(data.marks);
      if (!theory.length || Object.keys(raw).length !== theory.length) fail(400, "Grade each theory question.");
      const theoryMarks = Object.fromEntries(theory.map(q => [q.position, integer(raw[q.position], 0, q.maximum)]));
      tx.patch(attemptPath, {theoryMarks, gradedBy:uid, gradedAt:at, total:attempt.objective + Object.values(theoryMarks).reduce((a,b) => a+b, 0), status:"graded"});
      audit(tx, "theory_graded", {examId, studentId}, at);
      return {status:"graded"};
    }
    fail(404, "Exam endpoint not found.");
  });
}
