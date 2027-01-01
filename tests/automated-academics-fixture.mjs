import {createHash} from "node:crypto";
import {communityProgressionRoute} from "../workers/platform-api/src/community-progression.js";
export const ROOT='communityAcademic/v1/',uid='learner-auto',version='v-reviewed',school='centre',programme='programme',consent='consent',reviewer='operator-b',author='operator-a';
export const stage={FIREBASE_PROJECT_ID:'speakout-portal-staging',COMMUNITY_PROGRESSION_SYNTHETIC_PILOT:'true',COMMUNITY_AUTOMATED_ACADEMICS_SYNTHETIC_PILOT:'true'};
export const digest=async s=>createHash('sha256').update(s).digest('hex'),normalizeRegistration=s=>String(s||'').toLowerCase();
export const key=(g,t)=>`${g}--${version}--${t}`,pp=g=>ROOT+'progressionPolicies/'+g+'--'+version,plan=(g,t)=>ROOT+'automationPlans/'+key(g,t),state=(g,t)=>ROOT+'automationStates/'+uid+'/terms/'+key(g,t),ad=ROOT+'automationAdmissions/'+uid;
export const grant=ROOT+'progressionGrants/'+uid,enrol=ROOT+'progressionEnrollments/'+uid;
export const sourceCommit='a'.repeat(40);
export const policy=g=>({grade:g,version,approved:true,sourceCommit,reviewRef:'curriculum-review',proposedBy:author,approvedBy:reviewer,assessmentMode:g.startsWith('nursery')?'observation':'exam',minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60,terms:[1,2,3].map(term=>({term,lessons:['math-'+term],assignments:['work-'+term],subjects:['math','english']}))});
export const slots=t=>[`lesson:math-${t}`,`assignment:work-${t}`,'ca:math','ca:english','subject:math','subject:english','term-exam',...(t===3?['promotion-exam']:[])];
export function bank(slot){return {durationMinutes:2,forms:[0,1,2].map(form=>({questions:[0,1,2,3,4].map(i=>({id:`q-${form}-${i}`,prompt:`${slot} form ${form} question ${i}`,options:['correct answer','wrong answer','another answer'],correct:0,topic:'Number skills',explanation:'Reviewed explanation'}))}))};}
export async function fixture(grade='primary-1',storage=null){
 const db=new Map(),writes=[],reads=[];let now=1000000,queue=Promise.resolve(),seeds=[];
 const get=async p=>{reads.push(p);return structuredClone(db.get(p)??null);};const put=(p,v)=>{db.set(p,structuredClone(v));if(storage)seeds.push(storage.set(p,v));};
 const transaction=fn=>{const run=queue.then(async()=>{const pending=[];const r=await fn({get,getMany:paths=>Promise.all(paths.map(get)),set:(p,v)=>pending.push([p,structuredClone(v)])});for(const [p,v] of pending){put(p,v);writes.push(p);}return r;});queue=run.catch(()=>{});return run;};
 const call=async(action,data={},actor=uid,env=stage)=>{if(seeds.length)await Promise.all(seeds.splice(0));return communityProgressionRoute({path:'/v1/community-progression/'+action,data,user:{uid:actor},env,transaction:storage?.transaction??transaction,digest,normalizeRegistration,now});};
 const rosterId=await digest(school+':registration');
 put('users/'+uid,{uid,role:'student',status:'approved',syntheticOnly:true,schoolId:school,schoolVerificationStatus:'verified',registrationNumber:'registration'});
 for(const operator of [author,reviewer])put('users/'+operator,{uid:operator,role:'super_admin',status:'approved',syntheticOnly:true});
 put('schools/'+school,{status:'approved',institutionType:'community_learning_centre',communityLearning:{approved:true,safeguardingReady:true}});
 put(ROOT+'enrolmentPilotCentres/'+school,{schoolId:school,syntheticOnly:true,status:'approved',expiresAt:999999999,programmeId:programme});
 put('programmes/'+programme,{schoolId:school,status:'active'});
 put('schoolStudentRoster/'+rosterId,{schoolId:school,linkedUserId:uid,status:'active',linkedUserStatus:'approved',source:'community_managed',classLevel:grade,managedLearner:{programmeId:programme,consentRef:consent}});
 put(ROOT+'consents/'+consent,{status:'verified',syntheticOnly:true,scope:'academic-records',schoolId:school,programmeId:programme,rosterId,expiresAt:999999999,verifiedBy:author,classLevel:grade});
 put(ROOT+'structuredApplications/'+uid,{uid,grade,mode:'independent',status:'placed',requestId:'application'});
 put(grant,{uid,schoolId:school,initialGrade:grade,version,active:true,syntheticOnly:true,expiresAt:999999999,approvedBy:author});
 put(enrol,{uid,grade,term:1,version,graduated:false,syntheticOnly:true});
 const publish=async(g,t)=>{const fields={grade:g,version,term:t};if(!db.has(pp(g)))put(pp(g),policy(g));await call('auto-plan-propose',{...fields,reviewRef:'plan-review'},author);await call('auto-plan-approve',fields,reviewer);
  put(ROOT+'structuredLessons/'+key(g,t)+'/items/math-'+t,{status:'approved',syntheticOnly:true,grade:g,version,term:t,lessonId:'math-'+t,sourceCommit,proposedBy:author,approvedBy:reviewer,body:{title:'Math',sections:[{heading:'Lesson',text:'Synthetic lesson'}]}});
  for(const slot of slots(t)){await call('auto-bank-propose',{...fields,slot,reviewRef:'bank-review',bank:bank(slot)},author);await call('auto-bank-approve',{...fields,slot},reviewer);}
 };
 const admit=()=>call('auto-admit',{studentId:uid,reviewRef:'independent-admission'},reviewer);
 const start=(g,t,slot)=>call('auto-start',{grade:g,term:t,slot});
 const submit=(g,t,slot,attemptId,answers=[0,0,0,0,0])=>call('auto-submit',{grade:g,term:t,slot,attemptId,answers,revision:0});
 const complete=async(g,t)=>{let result;for(const slot of slots(t)){const a=await start(g,t,slot);result=await submit(g,t,slot,a.attemptId);}return result;};
 return {db,put,get:storage?.get??get,call,publish,admit,start,submit,complete,writes,reads,grade,advanceTime:ms=>now+=ms,rosterId};
}
