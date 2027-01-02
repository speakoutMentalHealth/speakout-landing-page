// Structured School admission and protected study workspace. Library is separate.
// Direct class admission is distinct from formal academic release. Official tracking/content remain isolated to the
// synthetic progression environment until reviewed curriculum and release admission.
import {isApprovedProfile} from "../../../js/profile-approval.js";
import {buildWellbeingLesson} from "./wellbeing-curriculum.js";
import {wellbeingMetaById} from "../../../js/wellbeing-strand.js";
import {academicRecords,RECORD_ACTIONS} from "./community-academic-records.js";
import {assertAutomationAccess} from "./community-automated-academics.js";
const root="communityAcademic/v1/";
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!/^__.*__$/.test(v)&&!["constructor","prototype"].includes(v);
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const student=p=>isApprovedProfile(p)&&p.role==="student"&&!p.supportMode;
const central=p=>isApprovedProfile(p)&&p.role==="super_admin"&&!p.supportMode;
const staff=p=>isApprovedProfile(p)&&p.role==="school_admin"&&!p.supportMode&&p.schoolVerificationStatus==="verified"&&id(p.schoolId);
const validTerm=t=>Number.isInteger(t)&&t>=1&&t<=3;
const applicationPath=uid=>root+"structuredApplications/"+uid;
const grantPath=uid=>root+"progressionGrants/"+uid;
const enrolPath=uid=>root+"progressionEnrollments/"+uid;
const policyPath=(grade,version)=>root+"progressionPolicies/"+grade+"--"+version;
const termKey=(uid,grade,version,term)=>uid+"/records/"+grade+"--"+version+"--"+term;
const studyPath=(uid,grade,version,term)=>root+"structuredStudy/"+termKey(uid,grade,version,term);
const evidencePath=(uid,grade,version,term)=>root+"progressionEvidence/"+termKey(uid,grade,version,term);
const submissionPath=(uid,grade,version,term)=>root+"progressionSubmissions/"+termKey(uid,grade,version,term);
const contentPath=(grade,version,term,lessonId)=>root+"structuredLessons/"+grade+"--"+version+"--"+term+"/items/"+lessonId;
const ageBands=["adult","minor","unspecified"];
const safeApplication=a=>a?{grade:a.grade,mode:a.mode,status:a.status,requestId:a.requestId,ageBand:a.ageBand||"unspecified",createdAt:a.createdAt,updatedAt:a.updatedAt,...(a.status==="admitted"?{admittedAt:a.admittedAt,initialGrade:a.grade,term:1}: {})}:null;
const classesFor=(levels,a,academic=null)=>academic?levels.map(grade=>({grade,state:academic.graduated||levels.indexOf(grade)<levels.indexOf(academic.grade)?"revision":grade===academic.grade?"current":"locked"})):a?.status==="admitted"?levels.map(grade=>({grade,state:grade===a.grade?"admitted":levels.indexOf(grade)<levels.indexOf(a.grade)?"revision-pending":"locked"})):[];
const liveProject=e=>["speaakout-portal","speakout-portal-staging"].includes(e?.FIREBASE_PROJECT_ID);
export const STRUCTURED_ACTIONS=Object.freeze([...RECORD_ACTIONS,"wellbeing-draft","school-attendance","school-attendance-mark","school-status","admission-request","admission-withdraw","admission-review","admission-approve","school-record","school-queue","learner-study","learner-mark","revision-plan","private-lesson","private-lesson-propose","private-lesson-approve"]);
function scopeRecord(grant,record,uid,now,levels){
 return grant?.uid===uid&&grant.active===true&&grant.syntheticOnly===true&&grant.expiresAt>now&&record?.uid===uid&&record.syntheticOnly===true&&levels.includes(record.grade)&&id(record.version)&&record.version===grant.version&&validTerm(record.term);
}
const safeSet=(values,required)=>Array.isArray(values)?[...new Set(values.filter(v=>required.includes(v)))]:[];
async function academicSummary(tx,uid,now,levels,validatePolicy,stage){
 if(!stage)return null;
 const [grant,record]=await Promise.all([tx.get(grantPath(uid)),tx.get(enrolPath(uid))]);
 if(!scopeRecord(grant,record,uid,now,levels))return null;
 const policy=validatePolicy(await tx.get(policyPath(record.grade,record.version)),record.grade,record.version);
 const req=policy.terms[record.term-1];
 if(record.academicMode==="independent-automation-v1"){
  const key=record.grade+"--"+record.version+"--"+record.term;
  const [state,plan,admission]=await Promise.all([tx.get(root+"automationStates/"+uid+"/terms/"+key),tx.get(root+"automationPlans/"+key),tx.get(root+"automationAdmissions/"+uid)]);
  const valid=state?.uid===uid&&state?.grade===record.grade&&state?.version===record.version&&state?.term===record.term&&state?.syntheticOnly===true&&plan?.status==="approved"&&plan.sourceCommit===policy.sourceCommit&&admission?.status==="approved";
  const counts=(ids,prefix)=>({total:ids.length,reported:0,verified:valid?ids.filter(activity=>typeof state.slots?.[prefix+":"+activity]?.best==="number"&&state.slots[prefix+":"+activity].best>=policy.minimumCA).length:0});
  return {grade:record.grade,initialGrade:grant.initialGrade,term:record.term,graduated:record.graduated===true,version:record.version,academicMode:record.academicMode,lessons:counts(req.lessons,"lesson"),assignments:counts(req.assignments,"assignment"),reviewStatus:admission?.status||"not-admitted",evidenceStatus:valid?"server-marked":"not-verified"};
 }
 const [study,evidence,submission]=await Promise.all([tx.get(studyPath(uid,record.grade,record.version,record.term)),tx.get(evidencePath(uid,record.grade,record.version,record.term)),tx.get(submissionPath(uid,record.grade,record.version,record.term))]);
 return {grade:record.grade,initialGrade:grant.initialGrade,term:record.term,graduated:record.graduated===true,version:record.version,lessons:{total:req.lessons.length,reported:safeSet(study?.lessons,req.lessons).length,verified:evidence?.status==="verified"?safeSet(evidence.completedLessons,req.lessons).length:0},assignments:{total:req.assignments.length,reported:safeSet(study?.assignments,req.assignments).length,verified:evidence?.status==="verified"?safeSet(evidence.submittedAssignments,req.assignments).length:0},reviewStatus:submission?.status||"not-submitted",evidenceStatus:evidence?.status||"not-verified"};
}
async function scopedReader(tx,p,actor,uid,digest){
 const target=await tx.get("users/"+uid);
 check(student(target),404,"Approved learner record unavailable.");
 if(central(p))return target;
 check(id(target.schoolId)&&target.schoolVerificationStatus==="verified"&&target.schoolId===p.schoolId,403,"Verified school scope required.");
 const school=await tx.get("schools/"+target.schoolId);
 check(["approved","active"].includes(school?.status),403,"Current institution required.");
 if(staff(p))return target;
 check(p.role==="parent"&&isApprovedProfile(p)&&!p.supportMode&&p.schoolVerificationStatus==="verified",403,"Approved parent required.");
 const link=await tx.get("parentStudentLinks/"+await digest(actor+":"+uid));
 // A learner's self-approved link does not confer Structured School guardian access.
 check(link?.parentId===actor&&link.studentId===uid&&link.schoolId===p.schoolId&&link.status==="approved"&&link.reviewSource==="school"&&id(link.reviewedBy)&&![actor,uid].includes(link.reviewedBy),403,"School-verified parent-child link required.");
 const reviewer=await tx.get("users/"+link.reviewedBy);
 check(central(reviewer)||(staff(reviewer)&&reviewer.schoolId===p.schoolId),403,"Current school reviewer required.");
 return target;
}
function validateBody(body){
 check(exact(body,["title","sections"])&&typeof body.title==="string"&&body.title.trim().length>0&&body.title.length<=160&&Array.isArray(body.sections)&&body.sections.length>0&&body.sections.length<=16,400,"Approved lesson text required.");
 check(body.sections.every(s=>exact(s,["heading","text"])&&typeof s.heading==="string"&&s.heading.trim().length>0&&s.heading.length<=160&&typeof s.text==="string"&&s.text.trim().length>0&&s.text.length<=4000)&&JSON.stringify(body).length<=32000,400,"Private lesson content exceeds the allowed format.");
}
export async function structuredSchool({action,data,user,env,transaction,listApplications,digest,normalizeRegistration,now,levels,validatePolicy,evaluate,stage}){
 check(liveProject(env)&&id(user?.uid)&&!user?.supportMode&&!user?.profile?.supportMode&&obj(data),403,"Approved academic account required.");
 const actor=user.uid;
 if(action==="school-queue"){
  check(exact(data,["cursor"])&&typeof data.cursor==="string"&&data.cursor.length<=1024&&typeof listApplications==="function",400,"Invalid queue cursor.");
  await transaction(async tx=>check(central(await tx.get("users/"+actor)),403,"Central academic administrator required."));
  const page=await listApplications(data.cursor);
  // One bounded page and one current-role check; only central staff see learner identity.
  return transaction(async tx=>{
   check(central(await tx.get("users/"+actor)),403,"Central academic administrator required.");
   const valid=page.documents.slice(0,25).filter(a=>id(a.id)&&a.uid===a.id);
   const profiles=valid.length?(typeof tx.getMany==="function"?await tx.getMany(valid.map(a=>"users/"+a.id)):await Promise.all(valid.map(a=>tx.get("users/"+a.id)))):[];
   const items=valid.map((a,i)=>{
    const p=profiles[i];
    const name=String(p?.fullName||p?.displayName||p?.name||"").trim().slice(0,120);
    return {studentId:a.id,studentName:name,accountApproved:student(p),...safeApplication(a)};
   });
   return {items,nextCursor:page.nextCursor||""};
  });
 }
 return transaction(async tx=>{
  const profile=await tx.get("users/"+actor);
  check(isApprovedProfile(profile)&&!profile.supportMode,403,"Current approved account required.");
  if(action==="wellbeing-draft"){
   check(central(profile),403,"Central curriculum reviewer required.");
   const meta=wellbeingMetaById(data.lessonId);
   check(exact(data,["lessonId"])&&meta,400,"Choose a valid linked wellbeing lesson.");
   return {status:"educator-review-pending",lesson:buildWellbeingLesson(meta.grade,meta.term,meta.week)};
  }
  if(action==="school-attendance"||action==="school-attendance-mark"){
   const mark=action==="school-attendance-mark",self=student(profile);
   check(stage,503,"Verified school attendance awaits programme release.");
   const fields=mark?["studentId","grade","term","week","state"]:self?["grade","term"]:["studentId","grade","term"];
   check(exact(data,fields)&&levels.includes(data.grade)&&validTerm(data.term)&&(!self||!mark)&& (self||id(data.studentId)),400,"Valid scoped attendance request required.");
   if(mark)check(staff(profile)&&profile.syntheticOnly===true&&Number.isInteger(data.week)&&data.week>=1&&data.week<=10&&["present","absent","excused","unrecorded"].includes(data.state),403,"Verified school administrator required to record attendance.");
   const uid=self?actor:data.studentId,target=self?profile:await scopedReader(tx,profile,actor,uid,digest);
   const [grant,record]=await Promise.all([tx.get(grantPath(uid)),tx.get(enrolPath(uid))]);
   check(target.syntheticOnly===true&&scopeRecord(grant,record,uid,now,levels),403,"Current verified synthetic placement required.");
   check(self||central(profile)||grant.schoolId===target.schoolId,403,"Attendance is limited to the current verified school scope.");
   const g=levels.indexOf(data.grade),first=levels.indexOf(grant.initialGrade),current=levels.indexOf(record.grade);
   check(g>=first&&g<=current&&(g<current||data.term<=record.term),403,"Attendance is limited to enrolled terms.");
   if(mark)check(grant.schoolId===profile.schoolId&&target.schoolId===profile.schoolId&&target.schoolVerificationStatus==="verified"&&g===current&&data.term===record.term&&!record.graduated,403,"Only the current enrolled term at your school may be recorded.");
   const path=root+"structuredAttendance/"+termKey(uid,data.grade,record.version,data.term),prior=await tx.get(path);
   check(!prior||(prior.uid===uid&&prior.grade===data.grade&&prior.term===data.term&&prior.version===record.version&&prior.schoolId===grant.schoolId&&prior.syntheticOnly===true),409,"Attendance record requires review.");
   const validStates=["present","absent","excused"];const entries={};
   for(let i=1;i<=10;i++){const value=prior?.entries?.[i];if(validStates.includes(value))entries[i]=value;}
   if(mark&&(entries[data.week]||"unrecorded")!==data.state){
    if(data.state==="unrecorded")delete entries[data.week];else entries[data.week]=data.state;
    tx.set(path,{uid,grade:data.grade,term:data.term,version:record.version,schoolId:grant.schoolId,entries,updatedBy:actor,updatedAt:now,syntheticOnly:true});
   }
   return {grade:data.grade,term:data.term,weeks:Array.from({length:10},(_,i)=>({week:i+1,state:entries[i+1]||"unrecorded"})),recorded:Object.keys(entries).length,present:Object.values(entries).filter(state=>state==="present").length,syntheticOnly:true,academicCredit:false};
  }
  if(RECORD_ACTIONS.includes(action)){
   const report=action==="school-results",self=student(profile);
   const fields=[...(self?[]:["studentId"]),...(report?["grade"]:[])];
   check(exact(data,fields)&&(self||id(data.studentId))&&(!report||levels.includes(data.grade)),400,"Valid scoped academic record request required.");
   check(stage,503,"Official academic records await reviewed curriculum and assessment release.");
   const uid=self?actor:data.studentId,target=self?profile:await scopedReader(tx,profile,actor,uid,digest);
   return academicRecords({action,data,tx,uid,profile:target,levels,now,validatePolicy,evaluate,digest,stage,self});
  }
  if(action==="school-record"){
   check(exact(data,["studentId"])&&id(data.studentId),400,"Valid learner identifier required.");
   await scopedReader(tx,profile,actor,data.studentId,digest);
   const app=await tx.get(applicationPath(data.studentId));
   const academic=await academicSummary(tx,data.studentId,now,levels,validatePolicy,stage);
   return {application:safeApplication(app),classes:classesFor(levels,app,academic),academic,officialProgressionAvailable:stage};
  }
  if(action==="admission-approve"){
   check(central(profile),403,"Central admission approval required.");
   check(exact(data,["studentId","requestId","safeguard","consentRef"])&&id(data.studentId)&&id(data.requestId)&&["adult-verified","guardian-consent"].includes(data.safeguard)&&(data.safeguard==="guardian-consent"?id(data.consentRef):data.consentRef===""),400,"Verify adult status or provide a guardian consent record reference.");
   const uid=data.studentId;
   const [app,target,grant,record]=await Promise.all([tx.get(applicationPath(uid)),tx.get("users/"+uid),tx.get(grantPath(uid)),tx.get(enrolPath(uid))]);
   check(student(target)&&app?.uid===uid&&app.requestId===data.requestId&&levels.includes(app.grade)&&id(app.requestId),409,"Current application and approved learner required.");
   check(!grant&&!record,409,"Existing academic placement must be managed separately.");
   check((app.ageBand!=="minor"||data.safeguard==="guardian-consent")&&(app.ageBand!=="adult"||data.safeguard==="adult-verified"),409,"Safeguarding confirmation must match the declared age band.");
   if(app.status==="admitted"){
    check(app.safeguard===data.safeguard&&app.consentRef===data.consentRef,409,"Admission already approved.");
    return {application:safeApplication(app),classes:classesFor(levels,app)};
   }
   check(["requested","placement-review"].includes(app.status),409,"Current pending application required.");
   const next={...app,status:"admitted",admittedAt:now,admittedBy:actor,safeguard:data.safeguard,consentRef:data.consentRef,updatedAt:now};
   tx.set(applicationPath(uid),next);
   tx.set(root+"structuredApplicationAudits/"+uid+"/events/"+app.requestId+"--admitted",{uid,grade:app.grade,action:"admitted",actor,at:now,safeguard:data.safeguard,consentRef:data.consentRef});
   return {application:safeApplication(next),classes:classesFor(levels,next)};
  }
  if(action==="admission-review"){
   check(central(profile)&&(exact(data,["studentId","decision"])||exact(data,["studentId","decision","requestId"])&&id(data.requestId))&&id(data.studentId)&&["placement-review","closed"].includes(data.decision),403,"Central admission review required.");
   const uid=data.studentId,app=await tx.get(applicationPath(uid));
   check(student(await tx.get("users/"+uid))&&app?.uid===uid&&(!data.requestId||app.requestId===data.requestId)&&["requested","placement-review"].includes(app.status),409,"Current application required.");
   // No application-review action creates an enrollment or promotes a learner.
   check(!await tx.get(grantPath(uid))&&!await tx.get(enrolPath(uid)),409,"Existing placement must be managed separately.");
   if(app.status===data.decision)return {application:safeApplication(app)};
   tx.set(applicationPath(uid),{...app,status:data.decision,updatedAt:now,reviewedBy:actor,reviewedAt:now});
   tx.set(root+"structuredApplicationAudits/"+uid+"/events/"+app.requestId+"--"+data.decision,{uid,grade:app.grade,action:data.decision,actor,at:now});
   return {application:safeApplication({...app,status:data.decision,updatedAt:now})};
  }
  if(action==="private-lesson-propose"||action==="private-lesson-approve"){
   check(stage&&central(profile)&&profile.syntheticOnly===true,403,"Approved synthetic content operator required.");
   const {grade,version,term,lessonId}=data;
   check(levels.includes(grade)&&id(version)&&validTerm(term)&&id(lessonId),400,"Valid pinned lesson required.");
   const p=validatePolicy(await tx.get(policyPath(grade,version)),grade,version);
   check(p.terms[term-1].lessons.includes(lessonId),409,"Lesson is not part of the approved requirements.");
   const path=contentPath(grade,version,term,lessonId),prior=await tx.get(path);
   if(action==="private-lesson-propose"){
    check(exact(data,["grade","version","term","lessonId","sourceCommit","reviewRef","body"])&&/^[a-f0-9]{40}$/.test(data.sourceCommit)&&data.sourceCommit===p.sourceCommit&&id(data.reviewRef),400,"Pinned source and review required.");
    validateBody(data.body);
    check(!prior,409,"Lesson version already exists; do not overwrite reviewed content.");
    tx.set(path,{grade,version,term,lessonId,sourceCommit:data.sourceCommit,reviewRef:data.reviewRef,body:data.body,syntheticOnly:true,status:"pending",proposedBy:actor,createdAt:now});
    return {status:"pending"};
   }
   check(exact(data,["grade","version","term","lessonId"])&&prior?.status==="pending"&&prior.syntheticOnly===true&&prior.proposedBy!==actor&&prior.sourceCommit===p.sourceCommit,409,"Independent source-matched approval required.");
   validateBody(prior.body);
   tx.set(path,{...prior,status:"approved",approvedBy:actor,approvedAt:now});
   return {status:"approved"};
  }
  check(student(profile),403,"Approved student required.");
  if(action==="school-status"){
   check(exact(data,[]),400,"Invalid status request.");
   const app=await tx.get(applicationPath(actor));
   const academic=await academicSummary(tx,actor,now,levels,validatePolicy,stage);
   return {mode:"structured-school",application:safeApplication(app),classes:classesFor(levels,app,academic),academic,officialProgressionAvailable:stage};
  }
  if(action==="admission-request"||action==="admission-withdraw"){
   check(action==="admission-request"?(exact(data,["grade","requestId"])||exact(data,["grade","requestId","ageBand"])&&ageBands.includes(data.ageBand))&&levels.includes(data.grade)&&id(data.requestId):exact(data,[]),400,"Valid class request required.");
   const [app,grant,record]=await Promise.all([tx.get(applicationPath(actor)),tx.get(grantPath(actor)),tx.get(enrolPath(actor))]);
   check(!grant&&!record,409,"You already have an academic placement. Contact your institution for changes.");
   if(action==="admission-withdraw"){
    check(app?.uid===actor&&["requested","placement-review"].includes(app.status),409,"No current request to withdraw.");
    tx.set(applicationPath(actor),{...app,status:"withdrawn",updatedAt:now});
    tx.set(root+"structuredApplicationAudits/"+actor+"/events/"+app.requestId+"--withdrawn",{uid:actor,grade:app.grade,action:"withdrawn",actor,at:now});
    return {application:safeApplication({...app,status:"withdrawn",updatedAt:now})};
   }
   if(app?.uid===actor&&app.requestId===data.requestId&&app.grade===data.grade&&(app.ageBand||"unspecified")===(data.ageBand||"unspecified")&&["requested","placement-review","admitted"].includes(app.status))return {application:safeApplication(app)};
   check(!app||["withdrawn","closed"].includes(app.status),409,"You already have a class admission or pending request. Only pending requests may be withdrawn.");
   check(!app||Number.isSafeInteger(app.updatedAt)&&now-app.updatedAt>=60000,409,"Wait at least one minute before submitting a new placement request.");
   const audit=root+"structuredApplicationAudits/"+actor+"/events/"+data.requestId+"--requested";
   check(!await tx.get(audit),409,"Request identifier already used.");
   let mode="independent";
   if(profile.schoolVerificationStatus==="verified"&&id(profile.schoolId)){
    const school=await tx.get("schools/"+profile.schoolId);
    if(["approved","active"].includes(school?.status))mode="school";
   }
   const next={uid:actor,grade:data.grade,mode,status:"requested",ageBand:data.ageBand||"unspecified",requestId:data.requestId,createdAt:now,updatedAt:now};
   tx.set(applicationPath(actor),next);tx.set(audit,{uid:actor,grade:data.grade,action:"requested",actor,at:now});
   return {application:safeApplication(next)};
  }
  check(stage,503,"Official learning is not yet admitted for this account.");
  const [grant,record]=await Promise.all([tx.get(grantPath(actor)),tx.get(enrolPath(actor))]);
  check(scopeRecord(grant,record,actor,now,levels)&&profile.syntheticOnly===true,403,"Current synthetic placement required.");
  if(record.academicMode==="independent-automation-v1"){
   check(["private-lesson","revision-plan"].includes(action),409,"Independent automation uses server-marked checkpoints instead of learner-reported credit.");
   await assertAutomationAccess({tx,uid:actor,env,now,digest,normalizeRegistration,levels});
  }
  const {grade,term}=data,version=record.version;
  check(levels.includes(grade)&&validTerm(term),400,"Class and term required.");
  const current=grade===record.grade&&term===record.term&&!record.graduated;
  const revision=levels.indexOf(grade)<levels.indexOf(record.grade)||grade===record.grade&&(term<record.term||record.graduated);
  check(current||(["private-lesson","revision-plan"].includes(action)&&revision),403,"Complete current requirements to unlock this class or term; revision does not earn current-term credit.");
  const policy=validatePolicy(await tx.get(policyPath(grade,version)),grade,version),req=policy.terms[term-1];
  if(action==="revision-plan"){
   check(exact(data,["grade","term"])&&revision,403,"Only previously unlocked classes or terms are available for revision.");
   return {grade,term,requiredLessons:req.lessons,revision:true};
  }
  if(action==="private-lesson"){
   check(exact(data,["grade","term","lessonId"])&&req.lessons.includes(data.lessonId),403,"Pinned lesson required.");
   const lesson=await tx.get(contentPath(grade,version,term,data.lessonId));
   check(lesson?.status==="approved"&&lesson.syntheticOnly===true&&lesson.grade===grade&&lesson.version===version&&lesson.term===term&&lesson.lessonId===data.lessonId&&lesson.sourceCommit===policy.sourceCommit&&id(lesson.approvedBy)&&lesson.approvedBy!==lesson.proposedBy,404,"Reviewed private lesson unavailable.");
   validateBody(lesson.body);
   return {lessonId:lesson.lessonId,body:lesson.body,revision:!current};
  }
  check(current,403,"Revision does not earn credit for the current term.");
  const path=studyPath(actor,grade,version,term),prior=await tx.get(path);
  const lessons=safeSet(prior?.lessons,req.lessons),assignments=safeSet(prior?.assignments,req.assignments);
  const response=()=>({grade,term,version,requiredLessons:req.lessons,requiredAssignments:req.assignments,reportedLessons:lessons,reportedAssignments:assignments,verified:false});
  if(action==="learner-study"){
   check(exact(data,["grade","term"]),400,"Invalid study request.");
   return response();
  }
  check(action==="learner-mark"&&exact(data,["grade","term","kind","activityId","marked"])&&["lesson","assignment"].includes(data.kind)&&id(data.activityId)&&typeof data.marked==="boolean",400,"Valid study activity required.");
  const required=data.kind==="lesson"?req.lessons:req.assignments,values=data.kind==="lesson"?lessons:assignments;
  check(required.includes(data.activityId),403,"Only pinned activities may be reported.");
  const before=values.includes(data.activityId);
  if(before!==data.marked){
   if(data.marked)values.push(data.activityId);else values.splice(values.indexOf(data.activityId),1);
   tx.set(path,{uid:actor,grade,version,term,lessons,assignments,updatedAt:now,syntheticOnly:true,kind:"learner-reported-v1"});
  }
  return response();
 });
}
