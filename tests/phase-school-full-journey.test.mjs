import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {WELLBEING_SUBJECT_ID,wellbeingMeta,wellbeingGradeLabel} from "../js/wellbeing-strand.js";
import {wellbeingLessonSections} from "../workers/platform-api/src/wellbeing-curriculum.js";
import {communityProgressionRoute} from "../workers/platform-api/src/community-progression.js";
const root="communityAcademic/v1/",uid="synthetic-learner",school="synthetic-centre",version="pilot-2027",now=100000,commit="a".repeat(40),env={FIREBASE_PROJECT_ID:"speakout-portal-staging",COMMUNITY_PROGRESSION_SYNTHETIC_PILOT:"true"};
const digest=async x=>createHash("sha256").update(x).digest("hex"),normalizeRegistration=x=>String(x||"").trim().toUpperCase();
const profile=(role,extra={})=>({role,status:"approved",syntheticOnly:true,...extra});
const examRoot="examSchools/"+school;
const gradeLabel=g=>g.replace("-"," ");
const wbIds=(g,t)=>Array.from({length:10},(_,w)=>wellbeingMeta(wellbeingGradeLabel(g),t,w+1).id);
const policy=g=>({assessmentMode:"exam",minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60,terms:[1,2,3].map(term=>({term,lessons:[g+"-l"+term,...wbIds(g,term)],assignments:[g+"-a"+term],subjects:["math","english",WELLBEING_SUBJECT_ID]}))});
const plan=(g,t)=>({subjects:{math:{continuousExamId:g+"-math-ca-"+t,subjectExamId:g+"-math-exam-"+t},english:{continuousExamId:g+"-english-ca-"+t,subjectExamId:g+"-english-exam-"+t},[WELLBEING_SUBJECT_ID]:{continuousExamId:g+"-wb-ca-"+t,subjectExamId:g+"-wb-exam-"+t}},termExamId:g+"-term-"+t,...(t===3?{promotionExamId:g+"-promotion"}:{})});
const examIds=p=>[p.termExamId,...(p.promotionExamId?[p.promotionExamId]:[]),...Object.values(p.subjects).flatMap(x=>[x.continuousExamId,x.subjectExamId])];
async function scenario(){
 const db=new Map(),get=async k=>structuredClone(db.get(k)??null),set=async(k,v)=>db.set(k,structuredClone(v));let serial=Promise.resolve(),maxBatch=0,writes=0;
 const transaction=fn=>{const r=serial.then(async()=>{const changes=[];const result=await fn({get,getMany:async ks=>{assert.equal(new Set(ks).size,ks.length);maxBatch=Math.max(maxBatch,ks.length);return Promise.all(ks.map(get));},set:(k,v)=>changes.push([k,v])});for(const [k,v] of changes){writes++;await set(k,v);}return result;});serial=r.catch(()=>{});return r;};
 const call=(action,data={},actor=uid,overrides={})=>communityProgressionRoute({path:"/v1/community-progression/"+action,data,user:{uid:actor},env,transaction,digest,normalizeRegistration,now,...overrides});
 await set("users/"+uid,profile("student",{schoolId:school,schoolVerificationStatus:"verified",registrationNumber:"ABC",classLevel:"SS 1"}));
 for(const admin of ["admin-a","admin-b"])await set("users/"+admin,profile("super_admin"));
 await set("users/staff-a",profile("school_admin",{schoolId:school,schoolVerificationStatus:"verified"}));
 await set("users/staff-b",profile("school_admin",{schoolId:"other",schoolVerificationStatus:"verified"}));
 await set("users/parent-a",profile("parent",{schoolId:school,schoolVerificationStatus:"verified"}));
 await set("schools/"+school,{status:"approved"});
 const rosterPath="schoolStudentRoster/"+await digest(school+":ABC");await set(rosterPath,{schoolId:school,linkedUserId:uid,status:"active",linkedUserStatus:"approved",classLevel:"SS 1"});
 const publish=async grade=>{await call("operator-policy-propose",{grade,version,sourceCommit:commit,reviewRef:"curriculum-"+grade,policy:policy(grade)},"admin-a");await call("operator-policy-approve",{grade,version},"admin-b");};
 const releaseExam=async(g,eid,score)=>{const path=examRoot+"/exams/"+eid;await set(path,{title:eid,classLevel:gradeLabel(g),status:"scheduled",createdBy:"exam-teacher",approvedBy:"exam-manager"});await set(path+"/attempts/"+uid,{studentId:uid,status:"released",total:score,maximum:100,releasedAt:now-1});await set(examRoot+"/candidateResults/"+uid+"/records/"+eid,{title:eid,classLevel:gradeLabel(g),score,maximum:100,releasedAt:now-1});};
 const prepareTerm=async(g,t,fail=false)=>{
  const p=plan(g,t);for(const eid of examIds(p))await releaseExam(g,eid,fail&&eid===p.termExamId?40:85);
  await call("operator-assessment-plan",{grade:g,version,term:t,schoolId:school,plan:p},"admin-a");
  const lessonId=g+"-l"+t,body={title:"Synthetic reviewed lesson "+g+" term "+t,sections:[{heading:"Learning goal",text:"Demonstrate a synthetic exercise."}]};
  await call("private-lesson-propose",{grade:g,version,term:t,lessonId,sourceCommit:commit,reviewRef:"lesson-"+lessonId,body},"admin-a");
  await call("private-lesson-approve",{grade:g,version,term:t,lessonId},"admin-b");
  assert.equal((await call("private-lesson",{grade:g,term:t,lessonId})).body.title,body.title);
  await call("learner-mark",{grade:g,term:t,kind:"lesson",activityId:lessonId,marked:true});
  for(const id of wbIds(g,t)){
   const draft=await call("wellbeing-draft",{lessonId:id},"admin-a");const body={title:draft.lesson.title,sections:wellbeingLessonSections(draft.lesson)};
   await call("private-lesson-propose",{grade:g,version,term:t,lessonId:id,sourceCommit:commit,reviewRef:"fixture-"+id,body},"admin-a");
   await call("private-lesson-approve",{grade:g,version,term:t,lessonId:id},"admin-b");
   assert.equal((await call("private-lesson",{grade:g,term:t,lessonId:id})).body.sections.length,10);
   await call("learner-mark",{grade:g,term:t,kind:"lesson",activityId:id,marked:true});
  }
  await call("learner-mark",{grade:g,term:t,kind:"assignment",activityId:g+"-a"+t,marked:true});
  const base={grade:g,version,term:t,studentId:uid},submission=(n)=>({...base,submissionId:g+"-sub-"+t+"-"+n,completedLessons:[lessonId,...wbIds(g,t)],submittedAssignments:[g+"-a"+t],attestationRef:g+"-work-"+t+"-"+n});
  const review=(n)=>call("operator-review",{...base,submissionId:submission(n).submissionId,reviewId:g+"-review-"+t+"-"+n,decision:"approved"},"admin-b");
  await call("staff-submit",submission(1),"staff-a");await review(1);
  if(fail){
   const report=await call("school-results",{grade:g});assert.equal(report.report.terms[t-1].status,"verified-not-passed");assert.equal(report.report.terms[t-1].termExamination,40);
   await assert.rejects(call("advance",{grade:g,term:t}),{status:409});const eid=g+"-retake-"+t;await releaseExam(g,eid,90);
   await call("operator-reassessment-plan",{...base,reviewId:g+"-retake-review-"+t,replacements:{[p.termExamId]:eid}},"admin-a");
   assert.equal((await call("school-results",{grade:g})).report.terms[t-1].status,"revoked");
   await call("staff-submit",submission(2),"staff-a");await review(2);
  }
  return p;
 };
 return {call,get,set,publish,prepareTerm,rosterPath,stats:()=>({writes,maxBatch})};
}
test("full synthetic SS1-to-SS3 journey: direct admission, secure content, term report, retake, roster promotion, transcript and completion statement",async()=>{
 const f=await scenario();
 const g1="ss-1";
 await f.call("admission-request",{grade:g1,requestId:"starting-class",ageBand:"adult"});
 await f.call("admission-approve",{studentId:uid,requestId:"starting-class",safeguard:"adult-verified",consentRef:""},"admin-a");
 assert.equal((await f.call("school-status")).application.status,"admitted");
 await assert.rejects(f.call("school-results",{grade:g1}),{status:409});
 for(const grade of ["ss-1","ss-2","ss-3"])await f.publish(grade);
 await f.call("operator-place",{grade:g1,version,studentId:uid,schoolId:school,placementRef:"checked-placement",expiresAt:now+100000},"admin-a");await f.call("enrol");
 await assert.rejects(f.call("access",{grade:"ss-2",term:1}),{status:403});await assert.rejects(f.call("private-lesson",{grade:"ss-2",term:1,lessonId:wbIds("ss-2",1)[0]}),{status:403});await assert.rejects(f.call("school-results",{grade:"jss-3"}),{status:403});
 await assert.rejects(f.call("school-results",{grade:"ss-2"}),{status:403});
 await assert.rejects(f.call("school-completion-issue"),{status:409});
 await assert.rejects(f.call("school-results",{studentId:uid,grade:g1},"staff-b"),{status:403});
 await assert.rejects(f.call("school-transcript",{studentId:uid},"parent-a"),{status:403});
 await f.set("parentStudentLinks/"+await digest("parent-a:"+uid),{parentId:"parent-a",studentId:uid,schoolId:school,status:"approved",reviewSource:"school",reviewedBy:"staff-a"});
 assert.equal((await f.call("school-results",{studentId:uid,grade:g1},"parent-a")).report.terms[0].status,"awaiting-verification");
 for(const grade of ["ss-1","ss-2","ss-3"]){
  for(const term of [1,2,3]){
   await f.prepareTerm(grade,term,grade===g1&&term===1);
   const report=await f.call("school-results",{grade});assert.equal(report.report.terms[term-1].status,"eligible-to-advance");
   if(grade===g1&&term===3){const roster=await f.get(f.rosterPath);await f.set(f.rosterPath,{...roster,classLevel:"SS 3"});await assert.rejects(f.call("advance",{grade,term}),{status:409});await f.set(f.rosterPath,roster);}
   await f.call("advance",{grade,term});assert.equal((await f.call("school-results",{grade})).report.terms[term-1].status,"completed");
  }
  if(grade!=="ss-3"){const next=grade==="ss-1"?"SS 2":"SS 3";assert.equal((await f.get(f.rosterPath)).classLevel,next);assert.equal((await f.get("users/"+uid)).classLevel,next);}
 }
 const transcript=await f.call("school-transcript");assert.equal(transcript.graduated,true);assert.equal(transcript.reports.length,3);assert.ok(transcript.reports.every(r=>r.completed));assert.equal(transcript.syntheticOnly,true);
 assert.equal((await f.call("school-completion")).status,"ready-to-issue");
 await assert.rejects(f.call("school-completion-issue",{studentId:uid},"admin-a"),{status:403});
 const issued=await f.call("school-completion-issue"),writes=f.stats().writes;assert.equal(issued.statement.completedTerms,9);assert.match(issued.statement.reference,/^SO-PILOT-/);assert.equal((await f.call("school-completion-issue")).statement.reference,issued.statement.reference);assert.equal(f.stats().writes,writes);
 assert.equal((await f.call("school-completion",{studentId:uid},"admin-a")).statement.reference,issued.statement.reference);
 assert.equal((await f.call("school-transcript",{studentId:uid},"staff-a")).reports.length,3);
 assert.ok(f.stats().maxBatch<=186);
 const ep=root+"progressionEvidence/"+uid+"/records/ss-1--"+version+"--1";const e=await f.get(ep);await f.set(ep,{...e,status:"revoked"});
 assert.equal((await f.call("school-completion")).status,"withheld");
 assert.equal((await f.call("school-transcript")).reports[0].terms[0].status,"review-required");
 await assert.rejects(f.call("school-completion-issue"),{status:409});
 await assert.rejects(f.call("school-transcript",{},uid,{env:{...env,FIREBASE_PROJECT_ID:"speaakout-portal"}}),{status:503});
});
