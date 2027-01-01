import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {communityProgressionRoute,LEVELS} from "../workers/platform-api/src/community-progression.js";
import {curriculumCoverage,buildPolicyDraft} from "../js/structured-curriculum-manifest.js";
const root="communityAcademic/v1/",uid="student-a",version="v2027",grade="primary-1",now=10000,school="school-a",commit="a".repeat(40);
const stage={FIREBASE_PROJECT_ID:"speakout-portal-staging",COMMUNITY_PROGRESSION_SYNTHETIC_PILOT:"true"},prod={FIREBASE_PROJECT_ID:"speaakout-portal",COMMUNITY_PROGRESSION_SYNTHETIC_PILOT:"true"};
const digest=async v=>createHash("sha256").update(v).digest("hex");
const policy={grade,version,approved:true,sourceCommit:commit,assessmentMode:"exam",minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60,terms:[1,2,3].map(term=>({term,lessons:["lesson-"+term],assignments:["assignment-"+term],subjects:["math"]}))};
const P=(role,extra={})=>({role,status:"approved",syntheticOnly:true,...extra});
async function fixture(env=stage){
 const records=new Map();const get=async k=>structuredClone(records.get(k)??null),set=async(k,v)=>records.set(k,structuredClone(v));
 let queue=Promise.resolve(),writes=0;
 const transaction=fn=>{const r=queue.then(async()=>{const staged=[];const result=await fn({get,set:(k,v)=>staged.push([k,v])});for(const [k,v] of staged){writes++;await set(k,v);}return result;});queue=r.catch(()=>{});return r;};
 const call=(action,data={},actor=uid,overrides={})=>communityProgressionRoute({path:"/v1/community-progression/"+action,data,user:{uid:actor},env,now,transaction,digest,listApplications:async()=>({documents:[{id:uid,uid,...await get(root+"structuredApplications/"+uid)}],nextCursor:""}),normalizeRegistration:v=>String(v).trim().toUpperCase(),...overrides});
 await set("users/"+uid,P("student",{schoolId:school,schoolVerificationStatus:"verified",registrationNumber:"ABC"}));
 await set("users/parent-a",P("parent",{schoolId:school,schoolVerificationStatus:"verified"}));
 await set("users/staff-a",P("school_admin",{schoolId:school,schoolVerificationStatus:"verified"}));
 await set("users/staff-b",P("school_admin",{schoolId:"elsewhere",schoolVerificationStatus:"verified"}));
 await set("users/admin-a",P("super_admin"));await set("users/admin-b",P("super_admin"));
 await set("schools/"+school,{status:"approved"});
 await set(root+"progressionPolicies/"+grade+"--"+version,policy);
 const place=async()=>{await set(root+"progressionGrants/"+uid,{uid,initialGrade:grade,version,schoolId:school,active:true,syntheticOnly:true,expiresAt:now+1000});await call("enrol");};
 return {call,records,get,set,place,writes:()=>writes};
}
test("real production can receive a placement request, never grant formal progression",async()=>{
 const f=await fixture(prod);assert.equal((await f.call("school-status")).officialProgressionAvailable,false);
 const d={grade,requestId:"req-a"};assert.equal((await f.call("admission-request",d)).application.mode,"school");const n=f.writes();
 assert.equal((await f.call("admission-request",d)).application.status,"requested");assert.equal(f.writes(),n);
 await assert.rejects(f.call("admission-request",{grade:"ss-3",requestId:"second"}),{status:409});
 assert.equal((await f.call("admission-review",{studentId:uid,decision:"placement-review"},"admin-a")).application.status,"placement-review");
 await assert.rejects(f.call("enrol"),{status:503});await assert.rejects(f.call("operator-place",{},"admin-a"),{status:503});
 assert.equal(await f.get(root+"progressionGrants/"+uid),null);
 await f.call("admission-withdraw");assert.equal((await f.call("school-status")).application.status,"withdrawn");
});
test("no self-approval, fabricated grade, unapproved user, or support impersonation",async()=>{
 const f=await fixture(prod);await assert.rejects(f.call("admission-request",{grade:"primary-8",requestId:"bad"}),{status:400});
 await f.call("admission-request",{grade,requestId:"req-a"});
 await assert.rejects(f.call("admission-review",{studentId:uid,decision:"placement-review"}),{status:403});
 await assert.rejects(f.call("school-queue",{cursor:""},uid),{status:403});
 assert.equal((await f.call("school-queue",{cursor:""},"admin-a")).items[0].studentId,uid);
 await assert.rejects(f.call("school-queue",{cursor:""},"admin-a",{user:{uid:"admin-a",profile:{supportMode:true}}}),{status:403});
 await f.set("users/"+uid,P("student",{status:"suspended"}));await assert.rejects(f.call("school-status"),{status:403});
});
test("independent request is recorded without affiliation changes or granting school access",async()=>{
 const f=await fixture(prod);await f.set("users/"+uid,P("student"));const r=await f.call("admission-request",{grade,requestId:"independent"});
 assert.equal(r.application.mode,"independent");assert.equal((await f.get("users/"+uid)).schoolId,undefined);
 await assert.rejects(f.call("school-record",{studentId:uid},"staff-a"),{status:403});
});
test("scoped records: other school and self-approved parent links cannot read",async()=>{
 const f=await fixture();await f.place();await f.call("learner-mark",{grade,term:1,kind:"lesson",activityId:"lesson-1",marked:true});
 assert.equal((await f.call("school-record",{studentId:uid},"staff-a")).academic.lessons.reported,1);
 await assert.rejects(f.call("school-record",{studentId:uid},"staff-b"),{status:403});
 const path="parentStudentLinks/"+await digest("parent-a:"+uid);
 await f.set(path,{parentId:"parent-a",studentId:uid,schoolId:school,status:"approved",reviewSource:"student",reviewedBy:uid});
 await assert.rejects(f.call("school-record",{studentId:uid},"parent-a"),{status:403});
 await f.set(path,{parentId:"parent-a",studentId:uid,schoolId:school,status:"approved",reviewSource:"school",reviewedBy:"staff-a"});
 const r=await f.call("school-record",{studentId:uid},"parent-a");assert.equal(r.academic.lessons.verified,0);assert.equal(r.academic.lessons.reported,1);assert.equal(r.academic.requiredLessons,undefined);
 await f.set(path,{parentId:"parent-a",studentId:uid,schoolId:school,status:"cancelled",reviewSource:"school",reviewedBy:"staff-a"});await assert.rejects(f.call("school-record",{studentId:uid},"parent-a"),{status:403});
});
test("reported activity is bounded, duplicate no-write, current class only, never proof of promotion",async()=>{
 const f=await fixture();await f.place();
 const d={grade,term:1,kind:"lesson",activityId:"lesson-1",marked:true};
 assert.deepEqual((await f.call("learner-mark",d)).reportedLessons,["lesson-1"]);const n=f.writes();await f.call("learner-mark",d);assert.equal(f.writes(),n);
 await assert.rejects(f.call("learner-mark",{...d,activityId:"bad"}),{status:403});
 await assert.rejects(f.call("learner-mark",{...d,term:2}),{status:403});
 await assert.rejects(f.call("learner-mark",{...d,grade:"nursery-3"}),{status:403});
 await f.call("learner-mark",{grade,term:1,kind:"assignment",activityId:"assignment-1",marked:true});
 assert.equal((await f.call("status")).readiness.passed,false);
 await assert.rejects(f.call("advance",{grade,term:1}),{status:409});
 await f.call("learner-mark",{...d,marked:false});assert.deepEqual((await f.call("learner-study",{grade,term:1})).reportedLessons,[]);
 await assert.rejects(f.call("learner-mark",d,uid,{env:prod}),{status:503});
});
test("private content needs pinned independent approval, current/earlier access only and does not grant credit",async()=>{
 const f=await fixture();await f.place();const d={grade,version,term:1,lessonId:"lesson-1"};
 const body={title:"Synthetic example",sections:[{heading:"Lesson",text:"A synthetic exercise."}]};
 await assert.rejects(f.call("private-lesson",{grade,term:1,lessonId:"lesson-1"}),{status:404});
 await assert.rejects(f.call("private-lesson-propose",{...d,sourceCommit:commit,reviewRef:"ref",body}),{status:403});
 await f.call("private-lesson-propose",{...d,sourceCommit:commit,reviewRef:"ref",body},"admin-a");
 await assert.rejects(f.call("private-lesson-approve",d,"admin-a"),{status:409});
 await f.call("private-lesson-approve",d,"admin-b");assert.deepEqual((await f.call("private-lesson",{grade,term:1,lessonId:"lesson-1"})).body,body);
 await assert.rejects(f.call("private-lesson",{grade,term:2,lessonId:"lesson-2"}),{status:403});
 await assert.rejects(f.call("private-lesson",{grade:"primary-2",term:1,lessonId:"lesson-1"}),{status:403});
 await assert.rejects(f.call("private-lesson-propose",{...d,sourceCommit:commit,reviewRef:"ref",body},"admin-a"),{status:409});
 assert.equal((await f.call("status")).readiness.passed,false);
});
const model={GRADES:["Primary 1"],offerings:()=>[{name:"Core subject framework",subjects:["Mathematics","English Studies","One Nigerian language"]}],getSubjectPathways:(g,s)=>s==="One Nigerian language"?[{id:"hausa",label:"Hausa"},{id:"igbo",label:"Igbo"}]:[],getWeeklyLesson:(grade,term,week,strand)=>({grade,term,week,subject:strand==="M"?"Mathematics":"English Studies",id:"core-"+strand+"-"+term+"-"+week}),getSubjectWeeklyLesson:(grade,subject,term,week,pathway)=>({grade,subject,term,week,pathway,id:"path-"+pathway+"-"+term+"-"+week}),getIndependentAssessment:()=>null};
const draft={grade:"Primary 1",version,sourceCommit:commit,reviewRef:"ref",subjects:[{subject:"Mathematics",pathway:null},{subject:"English Studies",pathway:null},{subject:"One Nigerian language",pathway:"hausa"}],assignments:{1:["reviewed-a1"],2:["reviewed-a2"],3:["reviewed-a3"]}};
test("draft manifest checks explicit core, chosen pathway, linked weeks, actual assignment IDs; never auto-approves",()=>{
 const counts=curriculumCoverage(model);assert.equal(counts[0].completeLinkedVariants,4);
 const result=buildPolicyDraft(model,draft);assert.equal(result.status,"draft-review-required");assert.equal(result.policy.terms[0].lessons.length,30);assert.equal(result.policy.approved,undefined);assert.ok(!result.policy.terms[0].lessons.some(id=>id.includes("igbo")));
 assert.throws(()=>buildPolicyDraft(model,{...draft,subjects:draft.subjects.slice(0,2)}),/core/);
 assert.throws(()=>buildPolicyDraft(model,{...draft,subjects:[...draft.subjects.slice(0,2),{subject:"One Nigerian language",pathway:null}]}),/pathway/);
 assert.throws(()=>buildPolicyDraft(model,{...draft,assignments:{}}),/assignment/);
 assert.throws(()=>buildPolicyDraft({...model,getSubjectWeeklyLesson:()=>null},draft),/missing/);
});
test("routes remain distinct and protected server-only data inherits deny rules",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.match(read("school-without-walls.html"),/href="structured-school.html">Structured School/);
 assert.match(read("structured-school.html"),/href="community-curriculum.html">Explore learning resources/);
 assert.match(read("structured-school.html"),/academyReturn=%2Fstructured-school.html%3Faccount%3D1/);
 assert.match(read("firebase/firestore.rules"),/match \/communityAcademic\/\{document=\*\*\} \{ allow read, write: if false; \}/);
 assert.match(read("js/structured-school.js"),/cache:"no-store"/);
 assert.match(read("js/academy-return.js"),/path==="\/structured-school.html"/);
 assert.equal(LEVELS.length,15);
});
