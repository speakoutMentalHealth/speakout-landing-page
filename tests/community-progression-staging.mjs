// Trusted branch staging only. Temporary synthetic Auth/Firestore fixtures; no
// production data, no real learners, no outbound messaging, no paid services.
import assert from "node:assert/strict";
import {createHash,createSign,randomBytes} from "node:crypto";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
const PROJECT="speakout-portal-staging",HOST="https://speakout-portal-staging.web.app",WORKER="https://speakout-platform-api-staging.speakout-platform-api.workers.dev";
const API_KEY="AIzaSyAfe0T3E__vQBxZKQHpoiABrSXOfXkh7FA";
assert.equal(process.env.SPEAKOUT_PROGRESSION_STAGING,"1","Explicit synthetic staging acceptance required.");
const service=JSON.parse(await readFile(process.env.FIREBASE_SERVICE_ACCOUNT_FILE,"utf8"));
assert.equal(service.project_id,PROJECT);
assert.match(service.client_email,/^[A-Za-z0-9._-]+@speakout-portal-staging\.iam\.gserviceaccount\.com$/);
const commit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();assert.match(commit,/^[a-f0-9]{40}$/);
const tag="prog-"+Date.now()+"-"+randomBytes(5).toString("hex"),version=tag,school=tag+"-school",reg=tag.toUpperCase();
const docs=new Set(),emails=new Set(),checks=[];
const firestore="https://firestore.googleapis.com/v1/projects/"+PROJECT+"/databases/(default)/documents";
const root="communityAcademic/v1/";
const authUrl=op=>"https://identitytoolkit.googleapis.com/v1/accounts:"+op+"?key="+API_KEY;
const adminAuth=op=>"https://identitytoolkit.googleapis.com/v1/projects/"+PROJECT+"/accounts:"+op;
async function request(url,method,body,token){
 const response=await fetch(url,{method,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30000),headers:{"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{}),...(url.startsWith(WORKER)?{origin:HOST}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:response.status,headers:response.headers,data:await response.json().catch(()=>null)};
}
async function serviceToken(){
 const encode=x=>Buffer.from(JSON.stringify(x)).toString("base64url"),at=Math.floor(Date.now()/1000);
 const unsigned=encode({alg:"RS256",typ:"JWT"})+"."+encode({iss:service.client_email,sub:service.client_email,aud:"https://oauth2.googleapis.com/token",scope:"https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit",iat:at,exp:at+3500});
 const signer=createSign("RSA-SHA256");signer.update(unsigned);
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",signal:AbortSignal.timeout(20000),headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned+"."+signer.sign(service.private_key).toString("base64url")})});
 const data=await response.json().catch(()=>null);assert(response.ok&&typeof data?.access_token==="string","Staging IAM authorization failed.");return data.access_token;
}
const val=x=>typeof x==="string"?{stringValue:x}:typeof x==="boolean"?{booleanValue:x}:Number.isSafeInteger(x)?{integerValue:String(x)}:(()=>{throw Error("Unsupported fixture value");})();
const fields=record=>Object.fromEntries(Object.entries(record).map(([k,v])=>[k,val(v)]));
let adminToken;
const track=(...paths)=>paths.forEach(p=>docs.add(p));
async function createDoc(path,record){
 track(path);
 const response=await request(firestore+"/"+path+"?currentDocument.exists=false","PATCH",{fields:fields(record)},adminToken);
 assert.equal(response.status,200,"Synthetic fixture create failed");
}
async function signup(name,role,extra={}){
 const email=tag+"-"+name+"@example.test";emails.add(email);
 const password="Stage-"+randomBytes(24).toString("base64url")+"!9a";
 const r=await request(authUrl("signUp"),"POST",{email,password,returnSecureToken:true});
 assert.equal(r.status,200,"Synthetic signup failed");assert.match(r.data?.localId||"",/^[A-Za-z0-9_-]{1,128}$/);assert.equal(typeof r.data.idToken,"string");
 await createDoc("users/"+r.data.localId,{uid:r.data.localId,email,role,status:"approved",firstName:"Synthetic",lastName:"Progression",syntheticOnly:true,syntheticFixture:tag,...extra});
 return {uid:r.data.localId,token:r.data.idToken};
}
async function call(actor,action,body={},status=200){
 const r=await request(WORKER+"/v1/community-progression/"+action,"POST",body,actor?.token);
 assert.equal(r.status,status,"Progression "+action+" unexpected HTTP status");
 assert.match(r.headers.get("cache-control")||"",/no-store/);
 return r.data;
}
const policy=()=>({assessmentMode:"exam",minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60,terms:[1,2,3].map(term=>({term,lessons:["synthetic-lesson-"+term],assignments:["synthetic-assignment-"+term],subjects:["mathematics"]}))});
async function removeEmail(email){
 assert(email.startsWith(tag+"-")&&email.endsWith("@example.test"));
 const r=await request(adminAuth("lookup"),"POST",{email:[email]},adminToken);
 if(r.status===404||r.data?.error?.message==="EMAIL_NOT_FOUND"||r.data?.error?.message==="USER_NOT_FOUND")return;
 assert.equal(r.status,200,"Synthetic Auth lookup failed.");
 for(const account of r.data?.users||[]){
  assert.equal(account.email,email);assert.match(account.localId,/^[A-Za-z0-9_-]{1,128}$/);
  const del=await request(adminAuth("delete"),"POST",{localId:account.localId},adminToken);assert([200,404].includes(del.status),"Synthetic Auth cleanup failed.");
 }
}
let failure=null,cleanup=true;
try{
 adminToken=await serviceToken();
 const a=await signup("approver-a","super_admin"),b=await signup("approver-b","super_admin"),
 staff=await signup("staff","school_admin",{schoolId:school,schoolVerificationStatus:"verified"}),
 student=await signup("student","student",{schoolId:school,schoolVerificationStatus:"verified",registrationNumber:reg});
 await createDoc("schools/"+school,{status:"approved",syntheticOnly:true,schoolName:"Synthetic progression school"});
 const rosterId=createHash("sha256").update(school+":"+reg).digest("hex");
 await createDoc("schoolStudentRoster/"+rosterId,{schoolId:school,linkedUserId:student.uid,status:"active",linkedUserStatus:"approved",classLevel:"Primary 1",syntheticOnly:true});
 assert.equal((await call(student,"status")).enabled,false);
 for(const grade of ["primary-1","primary-2"]){
  track(root+"progressionPolicyProposals/"+grade+"--"+version,root+"progressionPolicies/"+grade+"--"+version);
  await call(a,"operator-policy-propose",{grade,version,sourceCommit:commit,reviewRef:tag+"-review",policy:policy()});
  await call(a,"operator-policy-approve",{grade,version},409);
  await call(b,"operator-policy-approve",{grade,version});
 }
 checks.push("Independent curriculum approval");
 const requestId=tag+"-application";
 track(root+"structuredApplications/"+student.uid,root+"structuredApplicationAudits/"+student.uid+"/events/"+requestId+"--requested",root+"structuredApplicationAudits/"+student.uid+"/events/"+requestId+"--placement-review",root+"structuredApplicationAudits/"+student.uid+"/events/"+requestId+"--placed");
 assert.equal((await call(student,"admission-request",{grade:"primary-1",requestId})).application.status,"requested");
 await call(student,"admission-review",{studentId:student.uid,decision:"placement-review"},403);
 await call(b,"admission-review",{studentId:student.uid,decision:"placement-review"});

 track(root+"progressionGrants/"+student.uid,root+"progressionEnrollments/"+student.uid,root+"progressionAudits/"+student.uid+"/events/enrol");
 await call(a,"operator-place",{grade:"primary-1",version,studentId:student.uid,schoolId:school,placementRef:tag+"-placement",expiresAt:Date.now()+3600000});
 await call(student,"enrol",{grade:"primary-6"},400);
 assert.equal((await call(student,"enrol")).record.grade,"primary-1");
 assert.equal((await call(student,"school-status")).application.status,"placed");
 const studyKey=root+"structuredStudy/"+student.uid+"/records/primary-1--"+version+"--1";
 track(studyKey);
 const marker={grade:"primary-1",term:1,kind:"lesson",activityId:"synthetic-lesson-1",marked:true};
 assert.deepEqual((await call(student,"learner-mark",marker)).reportedLessons,["synthetic-lesson-1"]);
 await call(student,"learner-mark",{...marker,term:2},403);
 await call(student,"learner-mark",{...marker,activityId:"not-required"},403);
 assert.equal((await call(student,"status")).readiness.passed,false);
 const lesson={grade:"primary-1",version,term:1,lessonId:"synthetic-lesson-1"};
 const lessonPath=root+"structuredLessons/primary-1--"+version+"--1/items/"+lesson.lessonId;
 track(lessonPath);
 await call(a,"private-lesson-propose",{...lesson,sourceCommit:commit,reviewRef:tag+"-lesson-review",body:{title:"Synthetic lesson",sections:[{heading:"Example",text:"Synthetic exercise for access verification."}]}});
 await call(a,"private-lesson-approve",lesson,409);
 await call(b,"private-lesson-approve",lesson);
 assert.equal((await call(student,"private-lesson",{grade:"primary-1",term:1,lessonId:lesson.lessonId})).body.title,"Synthetic lesson");
 await call(student,"private-lesson",{grade:"primary-1",term:2,lessonId:"synthetic-lesson-2"},403);
 assert.equal((await request(firestore+"/"+lessonPath,"GET",undefined,student.token)).status,403);
 checks.push("Reviewed application, protected study reporting and private lesson access");

 assert.equal((await call(student,"access",{grade:"nursery-3",term:3})).allowed,true);
 await call(student,"access",{grade:"primary-2",term:1},403);
 await call(student,"access",{grade:"primary-1",term:2},403);
 const protectedPath=firestore+"/"+root+"progressionEnrollments/"+student.uid;
 const deniedRead=await request(protectedPath,"GET",undefined,student.token);assert.equal(deniedRead.status,403);
 const deniedWrite=await request(protectedPath+"?updateMask.fieldPaths=grade","PATCH",{fields:fields({grade:"primary-6"})},student.token);assert.equal(deniedWrite.status,403);
 checks.push("Placement, previous-class revision, future locks and direct Firestore denial");
 for(let term=1;term<=3;term++){
  const grade="primary-1",prefix=tag+"-t"+term,plan={subjects:{mathematics:{continuousExamId:prefix+"-ca",subjectExamId:prefix+"-math"}},termExamId:prefix+"-exam",...(term===3?{promotionExamId:prefix+"-promotion"}:{})};
  const ids=[plan.subjects.mathematics.continuousExamId,plan.subjects.mathematics.subjectExamId,plan.termExamId,...(term===3?[plan.promotionExamId]:[])];
  // Synthetic records have exactly the protected projection/attempt shape
  // generated by the existing exam release workflow, which is independently tested.
  for(const eid of ids){
   const path="examSchools/"+school+"/exams/"+eid,at=Date.now()-1000;
   await createDoc(path,{title:"Synthetic "+eid,classLevel:"Primary 1",status:"scheduled",createdBy:staff.uid,approvedBy:b.uid,syntheticOnly:true});
   await createDoc(path+"/attempts/"+student.uid,{studentId:student.uid,status:"released",total:80,maximum:100,releasedAt:at});
   await createDoc("examSchools/"+school+"/candidateResults/"+student.uid+"/records/"+eid,{title:"Synthetic "+eid,classLevel:"Primary 1",score:80,maximum:100,releasedAt:at});
   track(root+"progressionExamBindings/"+school+"/records/"+eid);
  }
  track(root+"progressionAssessmentPlans/"+school+"/records/"+grade+"--"+version+"--"+term,
   root+"progressionSubmissions/"+student.uid+"/records/"+grade+"--"+version+"--"+term,
   root+"progressionEvidence/"+student.uid+"/records/"+grade+"--"+version+"--"+term,
   root+"progressionReviewAudit/"+student.uid+"/events/"+prefix+"-submission",root+"progressionReviewAudit/"+student.uid+"/events/"+prefix+"-review",
   root+"progressionAudits/"+student.uid+"/events/"+grade+"--"+term);
  await call(a,"operator-assessment-plan",{grade,version,term,schoolId:school,plan});
  await call(student,"advance",{grade,term},409);
  const submission={grade,version,term,studentId:student.uid,submissionId:prefix+"-submission",completedLessons:["synthetic-lesson-"+term],submittedAssignments:["synthetic-assignment-"+term],attestationRef:prefix+"-attestation"};
  await call(student,"staff-submit",submission,403);
  await call(staff,"staff-submit",submission);
  await call(b,"operator-review",{grade,version,term,studentId:student.uid,submissionId:prefix+"-submission",reviewId:prefix+"-review",decision:"approved"});
  assert.equal((await call(student,"status")).readiness.passed,true);
  const next=await call(student,"advance",{grade,term});
  assert.equal(next.record.grade,term===3?"primary-2":"primary-1");
  assert.equal(next.record.term,term===3?1:term+1);
 }
 assert.equal((await call(student,"access",{grade:"primary-2",term:1})).allowed,true);
 await call(student,"access",{grade:"primary-3",term:1},403);
 checks.push("All three terms, protected CBT result linkage and one-class-only promotion");
 console.log("PASS: synthetic authenticated school progression, protected records and final promotion.");
}catch(error){failure=error;console.error("Academic progression staging failed: "+error.message);}
finally{
 if(adminToken){
  for(const path of [...docs].reverse())try{const r=await request(firestore+"/"+path,"DELETE",undefined,adminToken);if(![200,404].includes(r.status))cleanup=false;}catch{cleanup=false;}
  for(const email of emails)try{await removeEmail(email);}catch{cleanup=false;}
 }
 await mkdir("artifacts/release",{recursive:true});
 await writeFile("artifacts/release/academic-progression.json",JSON.stringify({project:PROJECT,commit,checks,cleanup,passed:!failure&&cleanup},null,2));
 if(failure||!cleanup)process.exitCode=1;
 else console.log("PASS: all planned synthetic documents and Auth accounts removed.");
}
