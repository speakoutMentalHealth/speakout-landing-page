// Academic progression is distinct from unreviewed personal practice.
// All placement, curriculum policy and assessment evidence are server-owned records.
import {WELLBEING_SUBJECT_ID,wellbeingMeta,wellbeingGradeLabel} from "../../../js/wellbeing-strand.js";
import {isApprovedProfile} from "../../../js/profile-approval.js";
import {structuredSchool,STRUCTURED_ACTIONS} from "./community-structured-school.js";
import {automatedAcademics,AUTOMATION_ACTIONS,assertAutomationAccess} from "./community-automated-academics.js";
import {progressionOperator} from "./community-progression-operator.js";
export const LEVELS=Object.freeze([...Array.from({length:3},(_,i)=>"nursery-"+(i+1)),...Array.from({length:6},(_,i)=>"primary-"+(i+1)),...Array.from({length:3},(_,i)=>"jss-"+(i+1)),...Array.from({length:3},(_,i)=>"ss-"+(i+1))]);
const root="communityAcademic/v1/";
const validId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!/^__.*__$/.test(v)&&!["constructor","prototype"].includes(v);
const number=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100;
const term=v=>Number.isInteger(v)&&v>=1&&v<=3;
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const unique=a=>Array.isArray(a)&&a.length>0&&a.length<=1000&&a.every(validId)&&new Set(a).size===a.length;
const keys=(o,allowed)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const policyPath=(grade,version)=>root+"progressionPolicies/"+grade+"--"+version;
const evidencePath=(uid,grade,t,version)=>root+"progressionEvidence/"+uid+"/records/"+grade+"--"+version+"--"+t;
const enrollmentPath=uid=>root+"progressionEnrollments/"+uid;
const grantPath=uid=>root+"progressionGrants/"+uid;
const allowed=(record,grade,t)=>LEVELS.includes(grade)&&term(t)&&(record.graduated||LEVELS.indexOf(grade)<LEVELS.indexOf(record.grade)||grade===record.grade&&t<=record.term);
export const enabled=env=>env?.FIREBASE_PROJECT_ID==="speakout-portal-staging"&&env.COMMUNITY_PROGRESSION_SYNTHETIC_PILOT==="true";
function validRecord(record,uid){
 check(record?.uid===uid&&record.syntheticOnly===true&&LEVELS.includes(record.grade)&&term(record.term)&&validId(record.version)&&typeof record.graduated==="boolean"&&(!record.graduated||record.grade==="ss-3"&&record.term===3),409,"Academic record requires review.");
 return record;
}
function validatePolicy(p,grade,version){
 check(p?.approved===true&&p.grade===grade&&p.version===version&&(grade.startsWith("nursery-")?p.assessmentMode==="observation":p.assessmentMode==="exam")&&number(p.minimumCA)&&number(p.minimumSubject)&&number(p.minimumOverall)&&number(p.minimumExam)&&Array.isArray(p.terms)&&p.terms.length===3,409,"Approved curriculum policy is not available.");
 for(const [i,t] of p.terms.entries()){
  check(t.term===i+1&&unique(t.lessons)&&unique(t.assignments)&&unique(t.subjects)&&t.subjects.length<=30,409,"Curriculum requirements are incomplete.");
  const wellbeing=t.lessons.filter(id=>id.startsWith("wb-"));
  if(t.subjects.includes(WELLBEING_SUBJECT_ID)){
   const required=Array.from({length:10},(_,w)=>wellbeingMeta(wellbeingGradeLabel(grade),i+1,w+1)?.id);
   check(wellbeing.length===10&&required.every(id=>wellbeing.includes(id)),409,"The wellbeing strand requires all ten pinned lessons for this class and term.");
  }else check(wellbeing.length===0,409,"Wellbeing lesson IDs require their reviewed subject binding.");
 }
 return p;
}
// Evidence is a private, externally verified projection of the pinned curriculum and exam.
// A self-reported practice marker, public quiz result, or request-supplied score is never used.
function evaluate(p,t,e,uid){
 const req=p.terms[t-1];
 const missing=[];
 if(!e||e.uid!==uid||e.grade!==p.grade||e.version!==p.version||e.term!==t||e.status!=="verified"||e.syntheticOnly!==true||!validId(e.reviewId)||!validId(e.verifiedBy)||e.verifiedBy===uid)return {passed:false,missing:["Verified academic evidence"]};
 const complete=(expected,actual)=>Array.isArray(actual)&&actual.length<=1000&&expected.every(id=>actual.includes(id));
 if(!complete(req.lessons,e.completedLessons))missing.push("Required lessons");
 if(!complete(req.assignments,e.submittedAssignments))missing.push("Required assignments");
 if(p.assessmentMode==="observation"){
  if(e.source!=="educator-observation-v1"||e.readinessConfirmed!==true||!complete(req.subjects,e.observedSubjects))missing.push("Reviewed educator readiness observations");
  return {passed:missing.length===0,missing};
 }
 if(!e.subjectScores||typeof e.subjectScores!=="object"||Array.isArray(e.subjectScores)||req.subjects.some(id=>!Object.hasOwn(e.subjectScores,id)||!number(e.subjectScores[id])||e.subjectScores[id]<p.minimumSubject))missing.push("Subject performance");
 if(!e.continuousScores||typeof e.continuousScores!=="object"||Array.isArray(e.continuousScores)||req.subjects.some(id=>!Object.hasOwn(e.continuousScores,id)||!number(e.continuousScores[id])||e.continuousScores[id]<p.minimumCA))missing.push("Continuous assessments");
 const scores=req.subjects.map(id=>e.subjectScores?.[id]);
 if(!scores.every(number)||scores.reduce((a,b)=>a+b,0)/scores.length<p.minimumOverall)missing.push("Overall academic performance");
 if(!number(e.examScore)||e.examScore<p.minimumExam||!validId(e.examResultId)||e.examReleased!==true)missing.push("Released term examination");
 if(t===3&&(!number(e.promotionScore)||e.promotionScore<p.minimumExam||!validId(e.promotionResultId)||e.promotionReleased!==true||e.promotionResultId===e.examResultId))missing.push("Released promotion examination");
 return {passed:missing.length===0,missing};
}
async function readiness(tx,record){
 if(record.graduated)return {passed:false,missing:[]};
 const p=await tx.get(policyPath(record.grade,record.version));
 if(!p)return {passed:false,missing:["Approved curriculum policy"]};
 validatePolicy(p,record.grade,record.version);
 // Recheck all completed terms at advancement; corrected/revoked evidence cannot be ignored.
 const checks=await Promise.all(Array.from({length:record.term},async(_,i)=>evaluate(p,i+1,await tx.get(evidencePath(record.uid,record.grade,i+1,record.version)),record.uid)));
 const missing=checks.flatMap((c,i)=>c.missing.map(m=>"Term "+(i+1)+": "+m));
 return {passed:missing.length===0,missing};
}
async function synchronizeRoster(tx,profile,grant,record,next,digest,normalizeRegistration,now){
 // Only actual operator placements have a verified roster; synthetic unit fixtures
 // without operator placement references do not participate in institutional sync.
 if(!grant.placementRef||next.grade===record.grade)return;
 check(profile.syntheticOnly===true&&profile.schoolId===grant.schoolId&&profile.schoolVerificationStatus==="verified"&&validId(grant.schoolId)&&typeof digest==="function"&&typeof normalizeRegistration==="function",403,"Verified school placement required for promotion.");
 const registration=normalizeRegistration(profile.registrationNumber||profile.admissionNumber);
 check(typeof registration==="string"&&registration.length>0&&registration.length<=100,403,"Verified roster registration required.");
 const path="schoolStudentRoster/"+await digest(grant.schoolId+":"+registration);
 const [roster,school]=await Promise.all([tx.get(path),tx.get("schools/"+grant.schoolId)]);
 check(["active","approved"].includes(school?.status)&&roster?.schoolId===grant.schoolId&&roster.linkedUserId===record.uid&&roster.status==="active"&&roster.linkedUserStatus==="approved"&&String(roster.classLevel).trim().toLowerCase().replace(/\s+/g,"-")===record.grade,409,"Current institution roster class requires review before promotion.");
 const classLevel=next.grade.replace(/^(nursery|primary|jss|ss)-/,(_,g)=>(g.length<=3?g.toUpperCase():g[0].toUpperCase()+g.slice(1))+" ");
 const gradeEvent={uid:record.uid,schoolId:grant.schoolId,fromGrade:record.grade,toGrade:next.grade,at:now,syntheticOnly:true};
 if(typeof tx.patch==="function"){
  tx.patch(path,{classLevel,updatedAt:now});
  tx.patch("users/"+record.uid,{classLevel,level:classLevel});
 }else{
  tx.set(path,{...roster,classLevel,updatedAt:now});
  tx.set("users/"+record.uid,{...profile,classLevel,level:classLevel});
 }
 tx.set(root+"progressionRosterAudits/"+record.uid+"/events/"+record.grade,gradeEvent);
}
function publicState(record,grant,ready){
 return {enabled:true,placement:grant.initialGrade,record:record?{grade:record.grade,term:record.term,graduated:record.graduated}:null,
  readiness:ready??{passed:false,missing:[]},classes:LEVELS.map(grade=>({grade,state:!record?"placement":record.graduated||LEVELS.indexOf(grade)<LEVELS.indexOf(record.grade)?"revision":grade===record.grade?"current":"locked"}))};
}
export async function communityProgressionRoute({path,data,user,env,transaction,digest,normalizeRegistration,listApplications,now=Date.now()}){
 const action=path.slice("/v1/community-progression/".length);
 if(AUTOMATION_ACTIONS.has(action))return automatedAcademics({action,data,user,env,transaction,digest,normalizeRegistration,now,levels:LEVELS,validatePolicy});
 if(STRUCTURED_ACTIONS.includes(action))return structuredSchool({action,data,user,env,transaction,digest,normalizeRegistration,listApplications,now,levels:LEVELS,validatePolicy,evaluate,stage:enabled(env)});
 if(["operator-policy-propose","operator-policy-approve","operator-place","operator-assessment-plan","staff-submit","operator-review","operator-revoke","operator-reassessment-plan"].includes(action)){
  check(enabled(env),503,"Academic progression is not enabled.");
  return progressionOperator({action,data,user,transaction,digest,normalizeRegistration,now,levels:LEVELS,validatePolicy});
 }
 check(["status","enrol","access","advance"].includes(action),404,"Unknown progression action.");
 const fields=action==="access"||action==="advance"?["grade","term"]:[];
 check(keys(data,fields),400,"Invalid academic request.");
 if(!enabled(env)){if(action==="status")return {enabled:false};check(false,503,"Academic progression is not enabled.");}
 check(validId(user?.uid),403,"Approved student required.");
 const uid=user.uid;
 return transaction(async tx=>{
  const [profile,grant,existing]=await Promise.all([tx.get("users/"+uid),tx.get(grantPath(uid)),tx.get(enrollmentPath(uid))]);
  check(isApprovedProfile(profile)&&profile.role==="student"&&!profile.supportMode&&(!profile.uid||profile.uid===uid),403,"Approved student required.");
  if(!grant&&!existing&&action==="status")return {enabled:false};
  check(grant?.uid===uid&&grant.active===true&&grant.syntheticOnly===true&&Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now&&LEVELS.includes(grant.initialGrade)&&validId(grant.version),403,"Current approved placement required.");
  const record=existing?validRecord(existing,uid):null;
  if(action==="status")return publicState(record,grant,record?await readiness(tx,record):null);
  if(action==="enrol"){
   if(record)return publicState(record,grant,await readiness(tx,record));
   validatePolicy(await tx.get(policyPath(grant.initialGrade,grant.version)),grant.initialGrade,grant.version);
   const next={uid,grade:grant.initialGrade,term:1,version:grant.version,graduated:false,syntheticOnly:true,startedAt:now,updatedAt:now};
   tx.set(enrollmentPath(uid),next);
   tx.set(root+"progressionAudits/"+uid+"/events/enrol",{uid,grade:next.grade,term:1,action:"enrol",at:now});
   return publicState(next,grant,{passed:false,missing:["Verified academic evidence"]});
  }
  check(record,409,"Complete your approved enrolment first.");
  check(LEVELS.includes(data.grade)&&term(data.term),400,"Invalid class or term.");
  if(action==="access"){
   if(record.academicMode==="independent-automation-v1")await assertAutomationAccess({tx,uid,env,now,digest,normalizeRegistration,levels:LEVELS});
   check(allowed(record,data.grade,data.term),403,"Complete your current academic requirements to unlock this class or term.");
   return {allowed:true,grade:data.grade,maximumTerm:record.graduated||data.grade!==record.grade?3:record.term,currentTerm:data.grade===record.grade?record.term:1};
  }
  check(record.academicMode!=="independent-automation-v1",409,"Independent automation advances only from server-marked assessments.");
 check(!record.graduated&&record.grade===data.grade&&record.term===data.term,409,"Your academic record has changed. Refresh before continuing.");
  const ready=await readiness(tx,record);
  check(ready.passed,409,"Complete the outstanding verified academic requirements first.");
  let next={...record,updatedAt:now};
  if(record.term<3)next.term++;
  else if(record.grade==="ss-3")next.graduated=true;
  else{
   next.grade=LEVELS[LEVELS.indexOf(record.grade)+1];next.term=1;
   validatePolicy(await tx.get(policyPath(next.grade,record.version)),next.grade,record.version);
  }
  await synchronizeRoster(tx,profile,grant,record,next,digest,normalizeRegistration,now);
  tx.set(enrollmentPath(uid),next);
  tx.set(root+"progressionAudits/"+uid+"/events/"+record.grade+"--"+record.term,{uid,action:"advance",fromGrade:record.grade,fromTerm:record.term,toGrade:next.grade,toTerm:next.term,graduated:next.graduated,version:record.version,at:now});
  return publicState(next,grant,{passed:false,missing:next.graduated?[]:["Refresh for current requirements"]});
 });
}
