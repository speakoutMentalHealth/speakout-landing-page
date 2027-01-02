// Private, on-demand academic reports. Admission or revision access never implies credit.
// Only the isolated verified progression pilot may generate these records.
const root="communityAcademic/v1/";
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!/^__.*__$/.test(v)&&!["constructor","prototype"].includes(v);
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const finite=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100;
const getMany=(tx,paths)=>typeof tx.getMany==="function"?tx.getMany(paths):Promise.all(paths.map(path=>tx.get(path)));
const paths=(uid,grade,version,term)=>[root+"progressionEvidence/"+uid+"/records/"+grade+"--"+version+"--"+term,root+"progressionAudits/"+uid+"/events/"+grade+"--"+term];
const policyPath=(grade,version)=>root+"progressionPolicies/"+grade+"--"+version;
const issuedPath=uid=>root+"progressionCompletion/"+uid;
export const RECORD_ACTIONS=Object.freeze(["school-results","school-transcript","school-completion","school-completion-issue"]);
const sourceValid=(p,e)=>e?.source===(p.assessmentMode==="observation"?"educator-observation-v1":"released-exams-v1");
const counted=(expected,actual)=>Array.isArray(actual)?expected.filter(x=>actual.includes(x)).length:0;
function termReached(levels,record,grade,t){
 return levels.indexOf(grade)<levels.indexOf(record.grade)||grade===record.grade&&t<=record.term;
}
function termCompleted(levels,record,grade,t){
 return record.graduated||levels.indexOf(grade)<levels.indexOf(record.grade)||grade===record.grade&&t<record.term;
}
function correctAudit(levels,a,uid,grade,t,version){
 const last=grade==="ss-3"&&t===3,next=t===3&&!last?levels[levels.indexOf(grade)+1]:grade;
 return a?.uid===uid&&a.action==="advance"&&a.fromGrade===grade&&a.fromTerm===t&&a.version===version&&a.toGrade===next&&a.toTerm===(last?3:t===3?1:t+1)&&a.graduated===last&&Number.isSafeInteger(a.at);
}
function projection({levels,record,uid,grade,t,p,e,a,evaluate}){
 const completed=termCompleted(levels,record,grade,t);
 if(!termReached(levels,record,grade,t))return {term:t,status:"locked",completed:false};
 if(!p)return {term:t,status:"policy-unavailable",completed:false};
 const req=p.terms[t-1],verified=e?.status==="verified"&&e.uid===uid&&e.grade===grade&&e.version===record.version&&e.term===t&&e.syntheticOnly===true&&id(e.reviewId)&&id(e.verifiedBy)&&e.verifiedBy!==uid&&sourceValid(p,e)&&Number.isSafeInteger(e.verifiedAt);
 const progress={lessons:{required:req.lessons.length,verified:verified?counted(req.lessons,e.completedLessons):0},assignments:{required:req.assignments.length,verified:verified?counted(req.assignments,e.submittedAssignments):0}};
 if(!verified)return {term:t,status:completed?"review-required":e?.status==="revoked"?"revoked":"awaiting-verification",completed:false,...progress};
 const readiness=evaluate(p,t,e,uid);
 const passed=readiness.passed,confirmed=completed&&correctAudit(levels,a,uid,grade,t,record.version)&&passed;
 const status=completed&&!confirmed?"review-required":confirmed?"completed":passed?"eligible-to-advance":"verified-not-passed";
 const scores=p.assessmentMode==="observation"?{assessmentMode:"observation",readinessConfirmed:e.readinessConfirmed===true,subjects:req.subjects.map(subject=>({subject,observed:Array.isArray(e.observedSubjects)&&e.observedSubjects.includes(subject)}))}:{assessmentMode:"exam",subjects:req.subjects.map(subject=>({subject,continuous:finite(e.continuousScores?.[subject])?e.continuousScores[subject]:null,assessment:finite(e.subjectScores?.[subject])?e.subjectScores[subject]:null})),termExamination:e.examReleased===true&&finite(e.examScore)?e.examScore:null,promotionExamination:t===3&&e.promotionReleased===true&&finite(e.promotionScore)?e.promotionScore:null};
 return {term:t,status,completed:confirmed,...progress,...scores,verifiedAt:e.verifiedAt,missing:readiness.missing};
}
export async function academicRecords({action,data,tx,uid,profile,levels,now,validatePolicy,evaluate,digest,stage,self}){
 check(stage,503,"Official academic records await reviewed curriculum and assessment release.");
 check(profile?.syntheticOnly===true,403,"Approved synthetic learner required.");
 const [grant,record]=await getMany(tx,[root+"progressionGrants/"+uid,root+"progressionEnrollments/"+uid]);
 check(grant?.uid===uid&&grant.active===true&&grant.syntheticOnly===true&&Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now&&levels.includes(grant.initialGrade)&&id(grant.version)&&record?.uid===uid&&record.syntheticOnly===true&&record.version===grant.version&&levels.includes(record.grade)&&Number.isInteger(record.term)&&record.term>=1&&record.term<=3&&typeof record.graduated==="boolean"&&(!record.graduated||record.grade==="ss-3"&&record.term===3)&&levels.indexOf(record.grade)>=levels.indexOf(grant.initialGrade),409,"Current verified academic placement required.");
 check(record.academicMode!=="independent-automation-v1",409,"Independent automated results are kept separate from institutional reports and completion statements.");
 const gradeList=levels.slice(levels.indexOf(grant.initialGrade),levels.indexOf(record.grade)+1);
 const report=action==="school-results";
 if(report)check(gradeList.includes(data.grade),403,"Only classes actually enrolled in may have academic reports.");
 if(action==="school-completion-issue")check(self,403,"Only the learner can request their completion statement.");
 const selected=report?[data.grade]:gradeList;
 // One bounded batch: at most 15 policies + 90 term documents. No background reads.
 const keys=selected.flatMap(g=>[policyPath(g,record.version),...Array.from({length:3},(_,i)=>i+1).filter(t=>termReached(levels,record,g,t)).flatMap(t=>paths(uid,g,record.version,t))]);
 const docs=await getMany(tx,keys),byPath=new Map(keys.map((k,i)=>[k,docs[i]]));
 const reports=selected.map(grade=>{
  const raw=byPath.get(policyPath(grade,record.version));const p=raw?validatePolicy(raw,grade,record.version):null;
  const terms=[1,2,3].map(t=>{const [ep,ap]=paths(uid,grade,record.version,t);return projection({levels,record,uid,grade,t,p,e:byPath.get(ep),a:byPath.get(ap),evaluate});});
  return {grade,terms,completed:terms.every(x=>x.completed)};
 });
 const base={syntheticOnly:true,learnerName:String(profile.fullName||profile.displayName||profile.name||"Learner").trim().slice(0,120),initialGrade:grant.initialGrade,currentGrade:record.grade,version:record.version,graduated:record.graduated};
 if(report)return {...base,report:reports[0]};
 if(action==="school-transcript")return {...base,reports};
 check(action==="school-completion"||action==="school-completion-issue",404,"Unknown academic record request.");
 const eligible=record.graduated&&reports.every(r=>r.completed);
 const existing=await tx.get(issuedPath(uid));
 if(!eligible){check(action!=="school-completion-issue",409,"Verified completion of every enrolled term is required.");return {...base,eligible:false,status:existing?"withheld":"not-eligible"};}
 const currentAudit=byPath.get(paths(uid,"ss-3",record.version,3)[1]);
 if(existing)check(existing.uid===uid&&existing.version===record.version&&existing.syntheticOnly===true&&existing.initialGrade===grant.initialGrade&&existing.finalGrade==="ss-3"&&existing.graduatedAt===currentAudit.at&&id(existing.reference),409,"Completion record requires administrative review.");
 const safe=r=>({reference:r.reference,initialGrade:r.initialGrade,finalGrade:r.finalGrade,graduatedAt:r.graduatedAt,issuedAt:r.issuedAt,completedTerms:r.completedTerms,syntheticOnly:true});
 if(existing)return {...base,eligible:true,status:"issued",statement:safe(existing)};
 if(action==="school-completion")return {...base,eligible:true,status:"ready-to-issue",completedTerms:reports.length*3};
 check(typeof digest==="function",503,"Completion reference service unavailable.");
 const reference="SO-PILOT-"+(await digest("academic-completion:"+uid+":"+record.version+":"+currentAudit.at)).slice(0,24);
 const statement={uid,version:record.version,initialGrade:grant.initialGrade,finalGrade:"ss-3",graduatedAt:currentAudit.at,issuedAt:now,reference,completedTerms:reports.length*3,syntheticOnly:true};
 tx.set(issuedPath(uid),statement);
 return {...base,eligible:true,status:"issued",statement:safe(statement)};
}
