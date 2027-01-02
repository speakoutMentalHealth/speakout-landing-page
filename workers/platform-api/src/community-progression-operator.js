// Staging-only, authorised evidence producer. Never accept student-supplied scores.
// All writes are inside protected communityAcademic; approval is independent of submission.
import {isApprovedProfile} from "../../../js/profile-approval.js";
const root="communityAcademic/v1/";
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!/^__.*__$/.test(v)&&!["constructor","prototype"].includes(v);
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const object=v=>v&&typeof v==="object"&&!Array.isArray(v);
const exact=(o,keys)=>object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const unique=(value,max=1000)=>Array.isArray(value)&&value.length<=max&&value.every(id)&&new Set(value).size===value.length;
const classSlug=v=>typeof v==="string"?v.trim().toLowerCase().replace(/\s+/g,"-"):"";
const gradePolicy=(grade,version)=>root+"progressionPolicies/"+grade+"--"+version;
const recordKey=(uid,grade,version,term)=>uid+"/records/"+grade+"--"+version+"--"+term;
const planKey=(school,grade,version,term)=>school+"/records/"+grade+"--"+version+"--"+term;
const stageProfile=p=>isApprovedProfile(p)&&!p.supportMode&&p.syntheticOnly===true;
const schoolScope=(profile,school)=>profile?.schoolVerificationStatus==="verified"&&id(profile.schoolId)&&["active","approved"].includes(school?.status);
const termNumber=t=>Number.isInteger(t)&&t>=1&&t<=3;
const boundedPercent=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=100;
function validExam(exam,grade){return exam?.status==="scheduled"&&!exam.talent&&!exam.programmeDraft&&classSlug(exam.classLevel)===grade&&id(exam.approvedBy)&&exam.approvedBy!==exam.createdBy;}
async function currentStudent(tx,uid,schoolId,digest,normalizeRegistration,grade){
 const [student,school]=await Promise.all([tx.get("users/"+uid),tx.get("schools/"+schoolId)]);
 check(stageProfile(student)&&student.role==="student"&&student.schoolId===schoolId&&schoolScope(student,school),403,"Active synthetic student and verified institution required.");
 const registration=normalizeRegistration(student.registrationNumber||student.admissionNumber);
 check(typeof registration==="string"&&registration.length>0&&registration.length<=100,403,"Verified roster required.");
 const rosterId=await digest(schoolId+":"+registration);
 const roster=await tx.get("schoolStudentRoster/"+rosterId);
 check(roster?.schoolId===schoolId&&roster.linkedUserId===uid&&roster.status==="active"&&roster.linkedUserStatus==="approved"&&classSlug(roster.classLevel)===grade,403,"Current school roster class required.");
 return {student,school,roster,rosterId};
}
async function enrolment(tx,uid,grade,version,term,now){
 const [grant,record]=await Promise.all([tx.get(root+"progressionGrants/"+uid),tx.get(root+"progressionEnrollments/"+uid)]);
 check(grant?.uid===uid&&grant.syntheticOnly===true&&grant.active===true&&grant.expiresAt>now&&record?.uid===uid&&record.syntheticOnly===true&&!record.graduated&&record.grade===grade&&record.version===version&&Number.isInteger(record.term)&&term<=record.term,409,"Current enrolment and active placement required.");
 return {grant,record};
}
const getMany=(tx,paths)=>typeof tx.getMany==="function"?tx.getMany(paths):Promise.all(paths.map(path=>tx.get(path)));
function releasedExam(exam,attempt,result,uid,grade,now){
 check(validExam(exam,grade)&&attempt?.studentId===uid&&attempt.status==="released"&&classSlug(result?.classLevel)===grade&&Number.isFinite(result?.score)&&Number.isFinite(result.maximum)&&result.maximum>0&&result.score>=0&&result.score<=result.maximum&&result.score===attempt.total&&result.maximum===attempt.maximum&&Number.isFinite(result.releasedAt)&&result.releasedAt===attempt.releasedAt&&result.releasedAt<=now,409,"A verified released examination result is required.");
 return 100*result.score/result.maximum;
}
function subjectPlanValid(plan,subjects,t){
 const expected=t===3?["subjects","termExamId","promotionExamId"]:["subjects","termExamId"];
 if(!exact(plan,expected)||!exact(plan.subjects,subjects))return false;
 const ids=[plan.termExamId,...(t===3?[plan.promotionExamId]:[])];
 for(const subject of subjects){const item=plan.subjects[subject];if(!exact(item,["continuousExamId","subjectExamId"]))return false;ids.push(item.continuousExamId,item.subjectExamId);}
 return unique(ids,62);
}
function examIds(plan){return [plan.termExamId,...(plan.promotionExamId?[plan.promotionExamId]:[]),...Object.values(plan.subjects).flatMap(x=>[x.continuousExamId,x.subjectExamId])];}
const objReplacements=v=>object(v)&&Object.keys(v).length>0&&Object.keys(v).length<=62&&Object.entries(v).every(([k,val])=>id(k)&&id(val));
const actorOk=(p,role)=>stageProfile(p)&&p.role===role;
export async function progressionOperator({action,data,user,transaction,digest,normalizeRegistration,now,levels,validatePolicy}){
 check(typeof digest==="function"&&typeof normalizeRegistration==="function",503,"Academic integration unavailable.");
 check(id(user?.uid)&&!user?.supportMode&&object(data),403,"Approved academic operator required.");
 const actor=user.uid;
 return transaction(async tx=>{
  const profile=await tx.get("users/"+actor);
  const staff=action==="staff-submit";
  check(staff?actorOk(profile,"school_admin")&&profile.schoolVerificationStatus==="verified":actorOk(profile,"super_admin"),403,"Current synthetic academic operator required.");
  const grade=data.grade,version=data.version,t=data.term;
  check(levels.includes(grade)&&id(version),400,"Valid class and curriculum version required.");
  const key=grade+"--"+version,pPath=gradePolicy(grade,version);
  if(action==="operator-policy-propose"){
   check(exact(data,["grade","version","sourceCommit","reviewRef","policy"])&&/^[a-f0-9]{40}$/.test(data.sourceCommit)&&id(data.reviewRef),400,"Pinned curriculum source and review reference required.");
   const p=data.policy;
   check(exact(p,["assessmentMode","minimumCA","minimumSubject","minimumOverall","minimumExam","terms"])&&Array.isArray(p.terms)&&p.terms.every(x=>exact(x,["term","lessons","assignments","subjects"])),400,"Invalid policy structure.");
   const policy=validatePolicy({...p,grade,version,approved:true},grade,version);
   const proposal=root+"progressionPolicyProposals/"+key;
   check(!await tx.get(pPath)&&!await tx.get(proposal),409,"This version already exists; publish a new version for corrections.");
   tx.set(proposal,{policy:{...policy,approved:false},sourceCommit:data.sourceCommit,reviewRef:data.reviewRef,proposedBy:actor,status:"pending",createdAt:now});
   return {status:"pending",grade,version};
  }
  if(action==="operator-policy-approve"){
   check(exact(data,["grade","version"]),400,"Invalid policy approval.");
   const proposal=root+"progressionPolicyProposals/"+key,p=await tx.get(proposal);
   check(p?.status==="pending"&&p.proposedBy!==actor&&!await tx.get(pPath),409,"Independent policy approval required.");
   const approved=validatePolicy({...p.policy,approved:true},grade,version);
   tx.set(pPath,{...approved,sourceCommit:p.sourceCommit,reviewRef:p.reviewRef,proposedBy:p.proposedBy,approvedBy:actor,approvedAt:now});
   tx.set(proposal,{...p,status:"approved",approvedBy:actor,approvedAt:now});
   return {status:"approved",grade,version};
  }
  const policy=validatePolicy(await tx.get(pPath),grade,version);
  if(action==="operator-place"){
   check(exact(data,["grade","version","studentId","schoolId","placementRef","expiresAt"])&&id(data.studentId)&&id(data.schoolId)&&id(data.placementRef)&&Number.isSafeInteger(data.expiresAt)&&data.expiresAt>now&&data.expiresAt<=now+366*86400000,400,"Valid placement and expiry required.");
   const scope=await currentStudent(tx,data.studentId,data.schoolId,digest,normalizeRegistration,grade);
   const appPath=root+"structuredApplications/"+data.studentId,app=await tx.get(appPath);
   if(app){
    check(app.uid===data.studentId&&app.grade===grade&&["placement-review","admitted"].includes(app.status)&&id(app.requestId),409,"Current reviewed placement application required.");
    if(app.mode==="independent"){
     const centre=await tx.get(root+"enrolmentPilotCentres/"+data.schoolId),consentRef=scope.roster.managedLearner?.consentRef;
     check(scope.school.institutionType==="community_learning_centre"&&scope.school.communityLearning?.approved===true&&scope.school.communityLearning?.safeguardingReady===true&&scope.roster.source==="community_managed"&&centre?.schoolId===data.schoolId&&centre.syntheticOnly===true&&centre.status==="approved"&&centre.expiresAt>now&&id(centre.programmeId)&&scope.roster.managedLearner?.programmeId===centre.programmeId&&id(consentRef),403,"Approved supervised learning centre and verified managed roster required.");
     const [consent,programme]=await Promise.all([tx.get(root+"consents/"+consentRef),tx.get("programmes/"+centre.programmeId)]);
     check(programme?.schoolId===data.schoolId&&programme.status==="active",403,"Current supervised centre programme required.");
     check(consent?.status==="verified"&&consent.syntheticOnly===true&&consent.scope==="academic-records"&&consent.schoolId===data.schoolId&&consent.programmeId===centre.programmeId&&consent.rosterId===scope.rosterId&&consent.expiresAt>now&&id(consent.verifiedBy)&&consent.verifiedBy!==actor&&classSlug(consent.classLevel)===grade,403,"Current independent consent evidence required.");
    }else check(app.mode==="school",409,"Unknown application route.");
   }
   const grantPath=root+"progressionGrants/"+data.studentId;
   const [previous,record]=await Promise.all([tx.get(grantPath),tx.get(root+"progressionEnrollments/"+data.studentId)]);
   check(!previous&&!record,409,"Existing placement cannot be changed by this action.");
   tx.set(grantPath,{uid:data.studentId,schoolId:data.schoolId,initialGrade:grade,version,active:true,syntheticOnly:true,expiresAt:data.expiresAt,placementRef:data.placementRef,approvedBy:actor,approvedAt:now});
   if(app){tx.set(appPath,{...app,status:"placed",updatedAt:now});tx.set(root+"structuredApplicationAudits/"+data.studentId+"/events/"+app.requestId+"--placed",{uid:data.studentId,grade,action:"placed",actor,at:now});}
   return {status:"placed",grade,version};
  }
  check(termNumber(t),400,"Valid term required.");
  const req=policy.terms[t-1],observational=policy.assessmentMode==="observation";
  if(action==="operator-assessment-plan"){
   check(!observational&&exact(data,["grade","version","term","schoolId","plan"])&&id(data.schoolId)&&subjectPlanValid(data.plan,req.subjects,t),400,"Valid distinct assessment bindings required.");
   const school=await tx.get("schools/"+data.schoolId);
   check(["active","approved"].includes(school?.status),403,"Approved institution required.");
   const path=root+"progressionAssessmentPlans/"+planKey(data.schoolId,grade,version,t),ids=examIds(data.plan);
   check(!await tx.get(path),409,"Existing assessment plan is immutable.");
   const records=await getMany(tx,ids.flatMap(eid=>["examSchools/"+data.schoolId+"/exams/"+eid,root+"progressionExamBindings/"+data.schoolId+"/records/"+eid]));
   const bindings=ids.map((eid,i)=>({eid,exam:records[2*i],binding:records[2*i+1]}));
   check(bindings.every(b=>validExam(b.exam,grade)&&!b.binding),409,"Already bound, unapproved, unrelated or invalid examination.");
   tx.set(path,{schoolId:data.schoolId,grade,version,term:t,plan:data.plan,approvedBy:actor,approvedAt:now});
   for(const {eid} of bindings)tx.set(root+"progressionExamBindings/"+data.schoolId+"/records/"+eid,{grade,version,term:t,schoolId:data.schoolId});
   return {status:"approved",grade,term:t};
  }
  check(id(data.studentId),400,"Student identifier required.");
  const uid=data.studentId,{grant,record}=await enrolment(tx,uid,grade,version,t,now);
  check(record.academicMode!=="independent-automation-v1",409,"Use independent automation oversight for this learner; institutional marks cannot be mixed.");
  const schoolId=staff?profile.schoolId:grant.schoolId;
  check(id(schoolId)&&grant.schoolId===schoolId,403,"Assigned institution required.");
  await currentStudent(tx,uid,schoolId,digest,normalizeRegistration,grade);
  const rKey=recordKey(uid,grade,version,t),subPath=root+"progressionSubmissions/"+rKey,ePath=root+"progressionEvidence/"+rKey;
  const [prior,previousEvidence]=await Promise.all([tx.get(subPath),tx.get(ePath)]);
  if(action==="operator-reassessment-plan"){
   check(!observational&&exact(data,["grade","version","term","studentId","reviewId","replacements"])&&id(data.reviewId)&&objReplacements(data.replacements),400,"Valid reassessment plan required.");
   check(previousEvidence?.status==="verified"&&previousEvidence.uid===uid&&previousEvidence.schoolId===schoolId,409,"Review the current released results before reassessment.");
   const initial=await tx.get(root+"progressionAssessmentPlans/"+planKey(schoolId,grade,version,t));
   const rp=root+"progressionReassessmentPlans/"+rKey,priorPlan=await tx.get(rp);
   const original=priorPlan?.plan||initial?.plan;
   check(initial?.schoolId===schoolId&&subjectPlanValid(original,req.subjects,t),409,"Approved original assessment required.");
   const slots=new Map();
   const overall=req.subjects.reduce((sum,s)=>sum+(Number(previousEvidence.subjectScores?.[s])||0),0)/req.subjects.length;
   for(const subject of req.subjects){
    if(previousEvidence.continuousScores?.[subject]<policy.minimumCA)slots.set(original.subjects[subject].continuousExamId,{subject,key:"continuousExamId"});
    if(previousEvidence.subjectScores?.[subject]<policy.minimumSubject||overall<policy.minimumOverall)slots.set(original.subjects[subject].subjectExamId,{subject,key:"subjectExamId"});
   }
   if(previousEvidence.examScore<policy.minimumExam)slots.set(original.termExamId,{key:"termExamId"});
   if(t===3&&previousEvidence.promotionScore<policy.minimumExam)slots.set(original.promotionExamId,{key:"promotionExamId"});
   const oldIds=Object.keys(data.replacements),newIds=Object.values(data.replacements);
   check(oldIds.every(eid=>slots.has(eid))&&unique(newIds,62)&&newIds.length>0&&newIds.every(eid=>!examIds(original).includes(eid)),409,"Replace only failed assessment slots with distinct new examinations.");
   const records=await getMany(tx,newIds.flatMap(eid=>["examSchools/"+schoolId+"/exams/"+eid,root+"progressionExamBindings/"+schoolId+"/records/"+eid]));
   check(newIds.every((eid,i)=>validExam(records[2*i],grade)&&!records[2*i+1]),409,"Replacement examination is already bound or not approved.");
   const audit=root+"progressionReviewAudit/"+uid+"/events/"+data.reviewId;
   check(!await tx.get(audit),409,"Reassessment reference already used.");
   const plan=structuredClone(original);
   for(const oldId of oldIds){const {subject,key}=slots.get(oldId);if(subject)plan.subjects[subject][key]=data.replacements[oldId];else plan[key]=data.replacements[oldId];}
   check(subjectPlanValid(plan,req.subjects,t),409,"Invalid reassessment bindings.");
   tx.set(rp,{uid,schoolId,grade,version,term:t,plan,reviewId:data.reviewId,approvedBy:actor,approvedAt:now});
   for(const eid of newIds)tx.set(root+"progressionExamBindings/"+schoolId+"/records/"+eid,{grade,version,term:t,schoolId,studentId:uid,reassessment:true});
   tx.set(ePath,{...previousEvidence,status:"revoked",revokedBy:actor,revokedAt:now});
   tx.set(audit,{action:"reassessment",uid,grade,version,term:t,actor,at:now,oldPlan:original,replacements:data.replacements,previousEvidence});
   return {status:"reassessment-assigned",grade,term:t};
  }
  if(action==="staff-submit"){
   const fields=["grade","version","term","studentId","submissionId","completedLessons","submittedAssignments","attestationRef",...(observational?["observedSubjects","readinessConfirmed"]:[])];
   check(exact(data,fields)&&id(data.submissionId)&&id(data.attestationRef)&&unique(data.completedLessons)&&unique(data.submittedAssignments)&&data.completedLessons.every(v=>req.lessons.includes(v))&&data.submittedAssignments.every(v=>req.assignments.includes(v)),400,"Only pinned activities and a reviewable attestation may be submitted.");
   if(observational)check(unique(data.observedSubjects,30)&&data.observedSubjects.every(v=>req.subjects.includes(v))&&typeof data.readinessConfirmed==="boolean",400,"Valid adult-guided observations required.");
   check(previousEvidence?.status!=="verified",409,"Revoke verified evidence before submitting corrections.");
   check((!prior||prior.submissionId!==data.submissionId)&&!await tx.get(root+"progressionReviewAudit/"+uid+"/events/"+data.submissionId),409,"Submission identifier already used.");
   const submission={uid,schoolId,grade,version,term:t,submissionId:data.submissionId,attestationRef:data.attestationRef,completedLessons:data.completedLessons,submittedAssignments:data.submittedAssignments,...(observational?{observedSubjects:data.observedSubjects,readinessConfirmed:data.readinessConfirmed}:{}),submittedBy:actor,submittedAt:now,status:"pending"};
   tx.set(subPath,submission);
   tx.set(root+"progressionReviewAudit/"+uid+"/events/"+data.submissionId,{action:"submitted",uid,grade,version,term:t,actor,at:now});
   return {status:"pending",grade,term:t};
  }
  if(action==="operator-revoke"){
   check(exact(data,["grade","version","term","studentId","reviewId"])&&id(data.reviewId)&&previousEvidence?.status==="verified",409,"Current verified evidence required.");
   const audit=root+"progressionReviewAudit/"+uid+"/events/"+data.reviewId;
   check(!await tx.get(audit),409,"Review reference already used.");
   tx.set(ePath,{...previousEvidence,status:"revoked",revokedBy:actor,revokedAt:now});
   tx.set(audit,{action:"revoked",uid,grade,version,term:t,actor,at:now});
   return {status:"revoked",grade,term:t};
  }
  check(action==="operator-review"&&exact(data,["grade","version","term","studentId","submissionId","reviewId","decision"])&&id(data.submissionId)&&id(data.reviewId)&&["approved","rejected"].includes(data.decision),400,"Valid independent decision required.");
  check(prior?.status==="pending"&&prior.uid===uid&&prior.schoolId===schoolId&&prior.grade===grade&&prior.version===version&&prior.term===t&&prior.submissionId===data.submissionId&&prior.submittedBy!==actor&&previousEvidence?.status!=="verified",409,"Current independent submission review required.");
  const submitter=await tx.get("users/"+prior.submittedBy);
  check(actorOk(submitter,"school_admin")&&submitter.schoolId===schoolId&&submitter.schoolVerificationStatus==="verified",403,"Current scoped submitter required.");
  const audit=root+"progressionReviewAudit/"+uid+"/events/"+data.reviewId;
  check(!await tx.get(audit),409,"Review reference already used.");
  let result;
  if(data.decision==="approved"){
   const base={uid,schoolId,grade,version,term:t,status:"verified",syntheticOnly:true,reviewId:data.reviewId,verifiedBy:actor,verifiedAt:now,sourceSubmissionId:prior.submissionId,completedLessons:prior.completedLessons,submittedAssignments:prior.submittedAssignments};
   if(observational)result={...base,source:"educator-observation-v1",observedSubjects:prior.observedSubjects,readinessConfirmed:prior.readinessConfirmed};
   else{
    const assigned=await tx.get(root+"progressionAssessmentPlans/"+planKey(schoolId,grade,version,t));
    check(assigned?.schoolId===schoolId&&assigned.grade===grade&&assigned.version===version&&assigned.term===t&&subjectPlanValid(assigned.plan,req.subjects,t),409,"Approved assessment plan required.");
    const retake=await tx.get(root+"progressionReassessmentPlans/"+rKey);
    if(retake)check(retake.uid===uid&&retake.schoolId===schoolId&&retake.grade===grade&&retake.version===version&&retake.term===t&&subjectPlanValid(retake.plan,req.subjects,t),409,"Invalid learner reassessment plan.");
    const plan=retake?.plan||assigned.plan,ids=examIds(plan);
    const examRoot="examSchools/"+schoolId,docs=await getMany(tx,ids.flatMap(eid=>[examRoot+"/exams/"+eid,examRoot+"/exams/"+eid+"/attempts/"+uid,examRoot+"/candidateResults/"+uid+"/records/"+eid]));
    const scores=new Map(ids.map((eid,i)=>[eid,releasedExam(docs[3*i],docs[3*i+1],docs[3*i+2],uid,grade,now)]));
    result={...base,source:"released-exams-v1",subjectScores:Object.fromEntries(req.subjects.map(s=>[s,scores.get(plan.subjects[s].subjectExamId)])),continuousScores:Object.fromEntries(req.subjects.map(s=>[s,scores.get(plan.subjects[s].continuousExamId)])),examReleased:true,examResultId:plan.termExamId,examScore:scores.get(plan.termExamId),...(t===3?{promotionReleased:true,promotionResultId:plan.promotionExamId,promotionScore:scores.get(plan.promotionExamId)}:{}),sourceExamIds:ids};
    check([...scores.values()].every(boundedPercent),409,"Invalid released scores.");
   }
   tx.set(ePath,result);
  }
  tx.set(subPath,{...prior,status:data.decision,reviewedBy:actor,reviewId:data.reviewId,reviewedAt:now});
  tx.set(audit,{action:data.decision,uid,grade,version,term:t,actor,submissionId:prior.submissionId,at:now});
  return {status:data.decision,grade,term:t};
 });
}
