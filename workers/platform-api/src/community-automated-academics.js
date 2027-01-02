// Independent-learner automation. Never imports public practice marks or changes institutional CBT release.
// All documents are server-owned, under the existing client-denied academic namespace.
import {isApprovedProfile} from '../../../js/profile-approval.js';
const root='communityAcademic/v1/';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!/^__.*__$/.test(v)&&!['constructor','prototype'].includes(v);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>object(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const profileOK=(p,role)=>isApprovedProfile(p)&&p.syntheticOnly===true&&!p.supportMode&&p.role===role;
const validTerm=t=>Number.isInteger(t)&&t>=1&&t<=3;
const percent=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
const slug=v=>typeof v==='string'?v.trim().toLowerCase().replace(/\s+/g,'-'):'';
const getMany=(tx,paths)=>typeof tx.getMany==='function'?tx.getMany(paths):Promise.all(paths.map(p=>tx.get(p)));
const termKey=(grade,version,t)=>`${grade}--${version}--${t}`;
const policyPath=(grade,version)=>root+'progressionPolicies/'+grade+'--'+version;
const planPath=(grade,version,t)=>root+'automationPlans/'+termKey(grade,version,t);
const bankPath=(grade,version,t,slot)=>planPath(grade,version,t)+'/banks/'+slot;
const statePath=(uid,grade,version,t)=>root+'automationStates/'+uid+'/terms/'+termKey(grade,version,t);
const attemptPath=(uid,attemptId)=>root+'automationAttempts/'+uid+'/records/'+attemptId;
const enrolPath=uid=>root+'progressionEnrollments/'+uid;
const grantPath=uid=>root+'progressionGrants/'+uid;
const admissionPath=uid=>root+'automationAdmissions/'+uid;
const cooldown=60000;
export const automationEnabled=env=>env?.FIREBASE_PROJECT_ID==='speakout-portal-staging'&&env.COMMUNITY_PROGRESSION_SYNTHETIC_PILOT==='true'&&env.COMMUNITY_AUTOMATED_ACADEMICS_SYNTHETIC_PILOT==='true';
export const AUTOMATION_ACTIONS=new Set(['auto-status','auto-start','auto-save','auto-submit','auto-refresh','auto-history','auto-result','auto-admit','auto-plan-propose','auto-plan-approve','auto-plan-suspend','auto-bank-propose','auto-bank-approve','auto-admission-revoke']);
const slotId=s=>typeof s==='string'&&(/^(lesson|assignment|ca|subject):[A-Za-z0-9_-]{1,128}$/.test(s)||['term-exam','promotion-exam'].includes(s));
function slotsFor(policy,t){
 const r=policy.terms[t-1];
 const all=[...r.lessons.map(x=>({id:'lesson:'+x,kind:'lesson',activityId:x,minimum:policy.minimumCA})),...r.assignments.map(x=>({id:'assignment:'+x,kind:'assignment',activityId:x,minimum:policy.minimumCA})),...r.subjects.flatMap(x=>[{id:'ca:'+x,kind:'ca',activityId:x,minimum:policy.minimumCA},{id:'subject:'+x,kind:'subject',activityId:x,minimum:policy.minimumSubject}]),{id:'term-exam',kind:'term-exam',minimum:policy.minimumExam},...(t===3?[{id:'promotion-exam',kind:'promotion-exam',minimum:policy.minimumExam}]:[])];
 check(all.length<=750,409,'Reviewed term exceeds the bounded assessment manifest. Split curriculum activities before admission.');
 return all;
}
function reviewedPolicy(p,grade,version,validatePolicy){
 const policy=validatePolicy(p,grade,version);
 check(policy.assessmentMode==='exam'&&[policy.minimumCA,policy.minimumSubject,policy.minimumOverall,policy.minimumExam].every(n=>percent(n)&&n>0)&&/^[a-f0-9]{40}$/.test(policy.sourceCommit)&&id(policy.reviewRef)&&id(policy.approvedBy)&&id(policy.proposedBy)&&policy.approvedBy!==policy.proposedBy,409,'Independently reviewed objective-assessment curriculum required. Nursery and qualitative evidence retain educator review.');
 return policy;
}
function planOK(plan,policy,t){
 return plan?.status==='approved'&&plan.syntheticOnly===true&&plan.grade===policy.grade&&plan.version===policy.version&&plan.term===t&&plan.sourceCommit===policy.sourceCommit&&id(plan.reviewRef)&&id(plan.proposedBy)&&id(plan.approvedBy)&&plan.approvedBy!==plan.proposedBy;
}
const textOK=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const normalized=v=>v.trim().toLowerCase().replace(/\s+/g,' ');
function validateBank(bank){
 check(exact(bank,['durationMinutes','forms'])&&Number.isInteger(bank.durationMinutes)&&bank.durationMinutes>=2&&bank.durationMinutes<=120&&Array.isArray(bank.forms)&&bank.forms.length>=2&&bank.forms.length<=5&&JSON.stringify(bank).length<=100000,400,'Use two to five distinct reviewed forms and a bounded assessment duration.');
 const questionIds=new Set(),prompts=new Set();let length=null;
 for(const form of bank.forms){
  check(exact(form,['questions'])&&Array.isArray(form.questions)&&form.questions.length>=1&&form.questions.length<=40&&(length===null||form.questions.length===length),400,'All retake forms must contain the same number of objective questions.');length=form.questions.length;
  for(const q of form.questions){
   check(exact(q,['id','prompt','options','correct','topic','explanation'])&&id(q.id)&&textOK(q.prompt,1200)&&textOK(q.topic,120)&&textOK(q.explanation,1600)&&Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=6&&q.options.every(x=>textOK(x,300))&&new Set(q.options.map(normalized)).size===q.options.length&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length,400,'Each reviewed objective question requires a unique ID, options, correct answer, topic and explanation.');
   check(!questionIds.has(q.id)&&!prompts.has(normalized(q.prompt)),400,'Retake questions must be distinct, including their wording.');questionIds.add(q.id);prompts.add(normalized(q.prompt));
  }
 }
 return bank;
}
function bankOK(bank,policy,plan,t,slot){
 check(bank?.status==='approved'&&bank.syntheticOnly===true&&bank.grade===policy.grade&&bank.version===policy.version&&bank.term===t&&bank.slot===slot&&bank.sourceCommit===policy.sourceCommit&&bank.planReviewRef===plan.reviewRef&&id(bank.reviewRef)&&id(bank.proposedBy)&&id(bank.approvedBy)&&bank.proposedBy!==bank.approvedBy,409,'A distinct independently approved assessment bank is required.');
 return validateBank(bank.bank);
}
async function eligibility(tx,uid,now,digest,normalizeRegistration,levels){
 const [p,g,r,a]=await getMany(tx,['users/'+uid,grantPath(uid),enrolPath(uid),root+'structuredApplications/'+uid]);
 check(profileOK(p,'student')&&p.uid===uid&&g?.uid===uid&&g.active===true&&g.syntheticOnly===true&&id(g.approvedBy)&&g.expiresAt>now&&id(g.schoolId)&&id(g.version)&&levels.includes(g.initialGrade)&&r?.uid===uid&&r.syntheticOnly===true&&r.version===g.version&&levels.includes(r.grade)&&levels.indexOf(r.grade)>=levels.indexOf(g.initialGrade)&&validTerm(r.term)&&typeof r.graduated==='boolean'&&(!r.graduated||r.grade==='ss-3'&&r.term===3),403,'Current verified synthetic placement and enrolment required.');
 check(a?.uid===uid&&a.mode==='independent'&&a.status==='placed'&&a.grade===g.initialGrade&&id(a.requestId)&&p.schoolId===g.schoolId&&p.schoolVerificationStatus==='verified',403,'Approved independent learner placement required.');
 check(typeof digest==='function'&&typeof normalizeRegistration==='function',503,'Academic integration unavailable.');
 const reg=normalizeRegistration(p.registrationNumber||p.admissionNumber);check(typeof reg==='string'&&reg.length>0&&reg.length<=100,403,'Verified roster required.');
 const rosterId=await digest(g.schoolId+':'+reg);
 const [school,centre,roster]=await getMany(tx,['schools/'+g.schoolId,root+'enrolmentPilotCentres/'+g.schoolId,'schoolStudentRoster/'+rosterId]);
 const consentRef=roster?.managedLearner?.consentRef;
 check(['active','approved'].includes(school?.status)&&school.institutionType==='community_learning_centre'&&school.communityLearning?.approved===true&&school.communityLearning?.safeguardingReady===true&&centre?.schoolId===g.schoolId&&centre.syntheticOnly===true&&centre.status==='approved'&&centre.expiresAt>now&&id(centre.programmeId)&&roster?.schoolId===g.schoolId&&roster.linkedUserId===uid&&roster.status==='active'&&roster.linkedUserStatus==='approved'&&roster.source==='community_managed'&&slug(roster.classLevel)===g.initialGrade&&roster.managedLearner?.programmeId===centre.programmeId&&id(consentRef),403,'Approved centre and initial verified roster required.');
 const [consent,programme]=await getMany(tx,[root+'consents/'+consentRef,'programmes/'+centre.programmeId]);
 check(programme?.schoolId===g.schoolId&&programme.status==='active'&&consent?.status==='verified'&&consent.syntheticOnly===true&&consent.scope==='academic-records'&&consent.schoolId===g.schoolId&&consent.programmeId===centre.programmeId&&consent.rosterId===rosterId&&consent.expiresAt>now&&id(consent.verifiedBy)&&consent.verifiedBy!==uid&&slug(consent.classLevel)===g.initialGrade,403,'Current approved programme and consent required.');
 return {p,g,r,a,consentRef};
}
function activeAdmission(ad,elig,uid){return ad?.uid===uid&&ad.status==='approved'&&ad.syntheticOnly===true&&ad.schoolId===elig.g.schoolId&&ad.version===elig.g.version&&ad.initialGrade===elig.g.initialGrade&&ad.applicationId===elig.a.requestId&&ad.consentRef===elig.consentRef&&id(ad.approvedBy)&&ad.approvedBy!==elig.g.approvedBy&&elig.r.academicMode==='independent-automation-v1';}
// Shared private-content access guard: revocation and staging flags also apply to legacy entry routes.
export async function assertAutomationAccess({tx,uid,env,now,digest,normalizeRegistration,levels}){
 check(automationEnabled(env),503,'Independent automated academics are not enabled.');
 const admission=await tx.get(admissionPath(uid));
 const elig=await eligibility(tx,uid,now,digest,normalizeRegistration,levels);
 check(activeAdmission(admission,elig,uid),403,'Current independent automation admission required.');
}
function currentState(s,uid,grade,version,t){
 if(!s)return {uid,grade,version,term:t,syntheticOnly:true,slots:{}};
 check(s.uid===uid&&s.grade===grade&&s.version===version&&s.term===t&&s.syntheticOnly===true&&object(s.slots),409,'Academic attempt record requires review.');return s;
}
function progress(slots,state,policy){
 const best=x=>state.slots[x.id]?.best;
 const passed=x=>percent(best(x))&&best(x)>=x.minimum;
 const groups=kind=>slots.filter(x=>x.kind===kind);
 const base=slots.filter(x=>['lesson','assignment'].includes(x.kind)).every(passed);
 const continuous=base&&groups('ca').every(passed);
 const subjects=groups('subject'),subjectPass=continuous&&subjects.every(passed),allScored=subjects.every(x=>percent(best(x)));
 const overall=allScored?subjects.reduce((sum,x)=>sum+best(x),0)/subjects.length:null;
 const subjectReady=subjectPass&&overall>=policy.minimumOverall;
 const termPassed=subjectReady&&groups('term-exam').every(passed);
 const complete=termPassed&&groups('promotion-exam').every(passed);
 const views=slots.map(x=>{
  const attempt=state.slots[x.id]||{},retryOverall=x.kind==='subject'&&allScored&&overall<policy.minimumOverall&&percent(attempt.best)&&attempt.best<policy.minimumOverall;
  const prerequisite=['lesson','assignment'].includes(x.kind)||x.kind==='ca'&&base||x.kind==='subject'&&continuous||x.kind==='term-exam'&&subjectReady||x.kind==='promotion-exam'&&termPassed;
  const needs=!passed(x)||retryOverall;
  const exhausted=Number.isInteger(attempt.forms)&&attempt.used>=attempt.forms&&!attempt.active;
  return {...x,best:percent(attempt.best)?attempt.best:null,attempts:attempt.used||0,state:attempt.active?'in-progress':!prerequisite?'locked':!needs?'passed':exhausted?'review-required':attempt.used?'retake':'available',canStart:prerequisite&&needs&&(!exhausted||!!attempt.active),...(attempt.active?{deadline:attempt.active.deadline}:{}),...(attempt.retryAfter?{retryAfter:attempt.retryAfter}:{}),...(attempt.lastAttemptId?{lastAttemptId:attempt.lastAttemptId}:{})};
 });
 return {complete,overall,slots:views};
}
async function priorTermsPass(tx,uid,r,policy,validatePolicy){
 for(let t=1;t<r.term;t++){
  const [p,s]=await getMany(tx,[planPath(r.grade,r.version,t),statePath(uid,r.grade,r.version,t)]);
  if(!planOK(p,policy,t)||!s||!progress(slotsFor(policy,t),currentState(s,uid,r.grade,r.version,t),policy).complete)return false;
 }
 return true;
}
async function maybeAdvance(tx,{uid,r,policy,plan,state,report,levels,validatePolicy,now}){
 if(!report.complete)return {record:r,advanced:false};
 if(!await priorTermsPass(tx,uid,r,policy,validatePolicy))return {record:r,advanced:false,hold:'Earlier term requires review.'};
 let next={...r,updatedAt:now};
 if(r.term<3)next.term++;
 else if(r.grade==='ss-3')next.graduated=true;
 else{next.grade=levels[levels.indexOf(r.grade)+1];next.term=1;}
 if(!next.graduated){
  let nextPolicy;try{nextPolicy=next.grade===r.grade?policy:reviewedPolicy(await tx.get(policyPath(next.grade,next.version)),next.grade,next.version,validatePolicy);}catch(e){if(e.status===409)return {record:r,advanced:false,hold:'Next curriculum has not been reviewed.'};throw e;}
  const nextPlan=await tx.get(planPath(next.grade,next.version,next.term));if(!planOK(nextPlan,nextPolicy,next.term))return {record:r,advanced:false,hold:'Next term assessment plan is awaiting independent approval.'};
 }
 // The old institutional evidence and official roster are never forged or rewritten.
 tx.set(enrolPath(uid),next);
 tx.set(root+'progressionAudits/'+uid+'/events/'+r.grade+'--'+r.term,{uid,action:'automated-advance',source:'independent-automation-v1',fromGrade:r.grade,fromTerm:r.term,toGrade:next.grade,toTerm:next.term,graduated:next.graduated,version:r.version,planReviewRef:plan.reviewRef,at:now});
 return {record:next,advanced:true};
}
const publicRecord=r=>({grade:r.grade,term:r.term,graduated:r.graduated,version:r.version});
const questionView=form=>form.questions.map(q=>({id:q.id,prompt:q.prompt,options:q.options}));
const validAnswers=(answers,form)=>Array.isArray(answers)&&answers.length===form.questions.length&&answers.every((a,i)=>a===null||Number.isInteger(a)&&a>=0&&a<form.questions[i].options.length);
const attemptView=(active,form,slot,now)=>({attemptId:active.id,deadline:active.deadline,serverNow:now,questions:questionView(form),slot,revision:active.revision,savedAnswers:active.answers});
const studyFeedback=(form,answers,kind)=>form.questions.map((q,i)=>({topic:q.topic,correct:answers[i]===q.correct,...(['lesson','assignment'].includes(kind)?{question:q.prompt,correctAnswer:q.options[q.correct],explanation:q.explanation}:{} )}));
export async function automatedAcademics({action,data,user,env,transaction,digest,normalizeRegistration,now,levels,validatePolicy}){
 if(!automationEnabled(env)){if(action==='auto-status')return {enabled:false};check(false,503,'Independent automated academics are not enabled.');}
 check(id(user?.uid)&&!user?.supportMode&&object(data),403,'Approved academic account required.');const actor=user.uid;
 return transaction(async tx=>{
  const operator=['auto-admit','auto-admission-revoke','auto-plan-propose','auto-plan-approve','auto-plan-suspend','auto-bank-propose','auto-bank-approve'].includes(action);
  if(operator){
   const actorProfile=await tx.get('users/'+actor);check(profileOK(actorProfile,'super_admin'),403,'Approved synthetic academic operator required.');
   if(action==='auto-admit'||action==='auto-admission-revoke'){
    check(exact(data,['studentId','reviewRef'])&&id(data.studentId)&&id(data.reviewRef),400,'Learner and independent review reference required.');const uid=data.studentId,path=admissionPath(uid),prior=await tx.get(path);
    if(action==='auto-admission-revoke'){check(prior?.status==='approved',409,'Active automation admission required.');tx.set(path,{...prior,status:'revoked',revokedBy:actor,revokedAt:now,revocationRef:data.reviewRef});return {status:'revoked'};}
    const elig=await eligibility(tx,uid,now,digest,normalizeRegistration,levels);check(!prior&&actor!==elig.g.approvedBy&&elig.r.grade===elig.g.initialGrade&&elig.r.term===1&&!elig.r.graduated,409,'Independent approval and a new first-term placement required.');
    const policy=reviewedPolicy(await tx.get(policyPath(elig.r.grade,elig.r.version)),elig.r.grade,elig.r.version,validatePolicy);check(planOK(await tx.get(planPath(elig.r.grade,elig.r.version,1)),policy,1),409,'First-term automation plan is not approved.');
    const priorEvidence=await tx.get(root+'progressionEvidence/'+uid+'/records/'+termKey(elig.r.grade,elig.r.version,1));check(!priorEvidence,409,'Existing institutional academic evidence requires an explicit reviewed migration.');
    tx.set(path,{uid,status:'approved',syntheticOnly:true,schoolId:elig.g.schoolId,initialGrade:elig.g.initialGrade,version:elig.g.version,applicationId:elig.a.requestId,consentRef:elig.consentRef,reviewRef:data.reviewRef,approvedBy:actor,approvedAt:now});tx.set(enrolPath(uid),{...elig.r,academicMode:'independent-automation-v1',updatedAt:now});return {status:'approved'};
   }
   const {grade,version,term}=data;check(levels.includes(grade)&&id(version)&&validTerm(term),400,'Valid class, version and term required.');
   const policy=reviewedPolicy(await tx.get(policyPath(grade,version)),grade,version,validatePolicy),slots=slotsFor(policy,term),path=planPath(grade,version,term),prior=await tx.get(path);
   if(action==='auto-plan-propose'){
    check(exact(data,['grade','version','term','reviewRef'])&&id(data.reviewRef)&&!prior,409,'New pinned automation plan and review required.');tx.set(path,{grade,version,term,sourceCommit:policy.sourceCommit,reviewRef:data.reviewRef,status:'pending',syntheticOnly:true,proposedBy:actor,proposedAt:now});return {status:'pending',slots:slots.map(x=>x.id)};
   }
   if(action==='auto-plan-approve'){
    check(exact(data,['grade','version','term'])&&prior?.status==='pending'&&prior.syntheticOnly===true&&prior.sourceCommit===policy.sourceCommit&&prior.proposedBy!==actor&&id(prior.proposedBy)&&id(prior.reviewRef),409,'Independent plan approval required.');tx.set(path,{...prior,status:'approved',approvedBy:actor,approvedAt:now});return {status:'approved'};
   }
   if(action==='auto-plan-suspend'){
    check(exact(data,['grade','version','term','reviewRef'])&&id(data.reviewRef)&&planOK(prior,policy,term),409,'Approved plan and suspension reference required.');tx.set(path,{...prior,status:'suspended',suspendedBy:actor,suspendedAt:now,suspensionRef:data.reviewRef});return {status:'suspended'};
   }
   check(planOK(prior,policy,term)&&slotId(data.slot)&&slots.some(x=>x.id===data.slot),409,'Approved plan slot required.');const bp=bankPath(grade,version,term,data.slot),existing=await tx.get(bp);
   if(action==='auto-bank-propose'){
    check(exact(data,['grade','version','term','slot','reviewRef','bank'])&&id(data.reviewRef)&&!existing,409,'New immutable reviewed assessment bank required.');const bank=validateBank(data.bank);tx.set(bp,{grade,version,term,slot:data.slot,sourceCommit:policy.sourceCommit,planReviewRef:prior.reviewRef,reviewRef:data.reviewRef,bank,status:'pending',syntheticOnly:true,proposedBy:actor,proposedAt:now});return {status:'pending'};
   }
   check(action==='auto-bank-approve'&&exact(data,['grade','version','term','slot'])&&existing?.status==='pending'&&existing.syntheticOnly===true&&existing.sourceCommit===policy.sourceCommit&&existing.planReviewRef===prior.reviewRef&&id(existing.proposedBy)&&existing.proposedBy!==actor&&id(existing.reviewRef),409,'Independent assessment-bank approval required.');validateBank(existing.bank);tx.set(bp,{...existing,status:'approved',approvedBy:actor,approvedAt:now});return {status:'approved'};
  }
  check(['auto-status','auto-start','auto-save','auto-submit','auto-refresh','auto-history','auto-result'].includes(action),404,'Unknown automated academic action.');
  const ad=await tx.get(admissionPath(actor));if(action==='auto-status'&&!ad)return {enabled:false};
  const elig=await eligibility(tx,actor,now,digest,normalizeRegistration,levels);check(activeAdmission(ad,elig,actor),403,'Current independent automation admission required.');const r=elig.r;
  if(action==='auto-status'||action==='auto-refresh')check(exact(data,[]),400,'Invalid status request.');
  else if(action==='auto-history'||action==='auto-result'){
   const fields=action==='auto-history'?['grade','term']:['grade','term','slot','attemptId'];
   check(exact(data,fields)&&levels.includes(data.grade)&&validTerm(data.term),400,'Valid academic history request required.');
   const index=levels.indexOf(data.grade),initial=levels.indexOf(elig.g.initialGrade),current=levels.indexOf(r.grade);
   check(index>=initial&&(index<current||index===current&&data.term<=r.term),403,'Only previously unlocked academic results are available.');
   if(action==='auto-result'){
    check(slotId(data.slot)&&id(data.attemptId),400,'Valid assessment receipt required.');const receipt=await tx.get(attemptPath(actor,data.attemptId));
    check(receipt?.uid===actor&&receipt.syntheticOnly===true&&receipt.grade===data.grade&&receipt.term===data.term&&receipt.slot===data.slot&&receipt.version===r.version,404,'Assessment receipt not found.');return {...receipt.result,record:publicRecord(r),historical:true};
   }
   const [raw,plan,stored]=await getMany(tx,[policyPath(data.grade,r.version),planPath(data.grade,r.version,data.term),statePath(actor,data.grade,r.version,data.term)]);
   const policy=reviewedPolicy(raw,data.grade,r.version,validatePolicy);check(planOK(plan,policy,data.term),409,'Historical plan is suspended or unavailable; contact your educator.');
   const report=progress(slotsFor(policy,data.term),currentState(stored,actor,data.grade,r.version,data.term),policy);return {grade:data.grade,term:data.term,...report};
  }else check(exact(data,action==='auto-start'?['grade','term','slot']:['grade','term','slot','attemptId','answers','revision'])&&levels.includes(data.grade)&&validTerm(data.term)&&slotId(data.slot),400,'Valid assessment identifier required.');
  if(action==='auto-submit'){
   check(id(data.attemptId),400,'Valid attempt required.');const receipt=await tx.get(attemptPath(actor,data.attemptId));
   if(receipt){check(receipt.uid===actor&&receipt.grade===data.grade&&receipt.term===data.term&&receipt.slot===data.slot&&receipt.version===r.version,409,'Attempt does not match assessment.');return {...receipt.result,record:publicRecord(r),replayed:true};}
  }
  if(r.graduated){check(action==='auto-status'||action==='auto-refresh',409,'Academic journey completed.');return {enabled:true,initialGrade:elig.g.initialGrade,record:publicRecord(r),slots:[],complete:true};}
  const {grade,version,term}=r;
  if(['auto-start','auto-save','auto-submit'].includes(action))check(data.grade===grade&&data.term===term,403,'Only the current class and term can earn academic credit.');
  const [raw,plan,stored]=await getMany(tx,[policyPath(grade,version),planPath(grade,version,term),statePath(actor,grade,version,term)]),policy=reviewedPolicy(raw,grade,version,validatePolicy);
  if(!planOK(plan,policy,term)){if(action==='auto-status'||action==='auto-refresh')return {enabled:true,initialGrade:elig.g.initialGrade,record:publicRecord(r),slots:[],hold:'Term assessment plan has not been independently approved or is suspended.'};check(false,409,'Approved current term assessment plan required.');}
  const slots=slotsFor(policy,term),state=currentState(stored,actor,grade,version,term),report=progress(slots,state,policy);
  if(action==='auto-status')return {enabled:true,initialGrade:elig.g.initialGrade,record:publicRecord(r),...report};
  if(action==='auto-refresh'){
   const result=await maybeAdvance(tx,{uid:actor,r,policy,plan,state,report,levels,validatePolicy,now});return {enabled:true,...report,...result,record:publicRecord(result.record)};
  }
  const slot=report.slots.find(x=>x.id===data.slot);check(slot,403,'Assessment is not part of the approved current term.');
  const record=state.slots[slot.id]||{},bank=bankOK(await tx.get(bankPath(grade,version,term,slot.id)),policy,plan,term,slot.id);
  if(action==='auto-start'){
   check(await priorTermsPass(tx,actor,r,policy,validatePolicy),409,'Earlier term requires review before further credit.');
   check(!Object.entries(state.slots).some(([sid,v])=>sid!==slot.id&&v.active),409,'Finish the existing assessment first.');
   if(slot.kind==='lesson'){const lesson=await tx.get(root+'structuredLessons/'+termKey(grade,version,term)+'/items/'+slot.activityId);check(lesson?.status==='approved'&&lesson.syntheticOnly===true&&lesson.grade===grade&&lesson.version===version&&lesson.term===term&&lesson.lessonId===slot.activityId&&lesson.sourceCommit===policy.sourceCommit&&id(lesson.approvedBy)&&lesson.approvedBy!==lesson.proposedBy,409,'Reviewed private lesson is unavailable.');}
   check(slot.canStart,409,'Complete prerequisites or request support for this assessment.');
   if(record.active){const active=record.active;return attemptView(active,bank.forms[active.form],slot.id,now);}
   check(!record.retryAfter||now>=record.retryAfter,409,'Review the recommended material before starting another form.');
   const used=record.used||0;check(used<bank.forms.length,409,'All reviewed forms have been attempted. Contact an educator for a new reviewed assessment.');
   const active={id:crypto.randomUUID(),form:used,startedAt:now,deadline:now+bank.durationMinutes*60000,revision:0,answers:bank.forms[used].questions.map(()=>null),savedAt:0};
   state.slots[slot.id]={...record,used:used+1,forms:bank.forms.length,active};tx.set(statePath(actor,grade,version,term),state);return attemptView(active,bank.forms[active.form],slot.id,now);
  }
  const active=record.active;check(active?.id===data.attemptId&&id(data.attemptId),409,'Current assessment attempt required.');
  const form=bank.forms[active.form];check(validAnswers(data.answers,form)&&Number.isInteger(data.revision)&&data.revision>=0,400,'Submit valid choices and the current saved revision.');
  check(data.revision===active.revision,409,'This attempt was saved on another device. Resume the latest draft before continuing.');
  if(action==='auto-save'){
   check(now<active.deadline,409,'The assessment time has expired; submit to close it.');
   if(data.answers.every((a,i)=>a===active.answers[i]))return {saved:true,revision:active.revision};
   check(!active.savedAt||now-active.savedAt>=15000,409,'Wait 15 seconds between changed draft saves.');
   record.active={...active,answers:data.answers,revision:active.revision+1,savedAt:now};state.slots[slot.id]=record;tx.set(statePath(actor,grade,version,term),state);return {saved:true,revision:record.active.revision};
  }
  const expired=now>=active.deadline,answers=expired?form.questions.map(()=>null):data.answers,correct=form.questions.reduce((n,q,i)=>n+(answers[i]===q.correct?1:0),0),score=100*correct/form.questions.length;
  const best=Math.max(percent(record.best)?record.best:0,score);
  state.slots[slot.id]={used:record.used,forms:bank.forms.length,best,last:score,retryAfter:now+cooldown,lastAttemptId:active.id};
  const nextReport=progress(slots,state,policy),nextSlot=nextReport.slots.find(x=>x.id===slot.id);
  const result={slot:slot.id,score,correct,total:form.questions.length,best,passed:score>=slot.minimum,expired,feedback:studyFeedback(form,answers,slot.kind),retakeAvailable:nextSlot.state==='retake',retryAfter:now+cooldown,reviewRequired:nextSlot.state==='review-required',complete:nextReport.complete};
  const advancement=await maybeAdvance(tx,{uid:actor,r,policy,plan,state,report:nextReport,levels,validatePolicy,now});
  const outcome={...result,record:publicRecord(advancement.record),advanced:advancement.advanced,...(advancement.hold?{hold:advancement.hold}:{})};
  tx.set(statePath(actor,grade,version,term),state);tx.set(attemptPath(actor,active.id),{uid:actor,grade,version,term,slot:slot.id,form:active.form,startedAt:active.startedAt,submittedAt:now,syntheticOnly:true,result:outcome});return outcome;
 });
}
