import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {studentVolunteerRoute} from "../workers/platform-api/src/student-volunteering.js";
function harness(){
 let clock=Date.parse("2027-01-01T09:00:00Z"),seq=0,emails=0;
 const student={uid:"student",email:"student@example.test",profile:{role:"student",status:"approved",schoolId:"school",schoolVerificationStatus:"verified",email:"student@example.test",fullName:"Test Student"}};
 const admin={uid:"admin",profile:{role:"super_admin",status:"approved"}};
 const docs=new Map([["users/student",student.profile]]);
 const transaction=async fn=>{const next=new Map([...docs].map(([k,v])=>[k,structuredClone(v)]));const result=await fn({get:async p=>next.get(p),set:(p,v)=>next.set(p,v),patch:(p,v)=>next.set(p,{...next.get(p),...v})});docs.clear();for(const [k,v] of next)docs.set(k,v);return result};
 const query=async(c,f,v,limit)=>({documents:[...docs].filter(([k,d])=>k.startsWith(c+"/")&&d[f]===v).map(([,d])=>d).slice(0,limit),truncated:false});
 const call=(action,data={},user=student)=>studentVolunteerRoute({action,data,user,transaction,query,list:async()=>({documents:[]}),resolveSchool:async()=>({id:"school",schoolName:"Test School"}),send:async()=>{emails++;return {status:"accepted",id:"mock"}},mailEnabled:true,now:()=>clock,uuid:()=>String(++seq)});
 const draft={title:"Awareness event",description:"Supervised event",location:"Campus",instructions:"Meet coordinator",deadline:"2027-01-02T09:00:00.000Z",startsAt:"2027-01-03T09:00:00.000Z",endsAt:"2027-01-03T11:00:00.000Z",duty:"Event logistics",supervised:true,capacity:1,schoolCode:"TEST"};
 return {call,admin,student,draft,docs,get emails(){return emails},time:v=>clock=Date.parse(v)};
}
test("draft, publish, eligible applications, capacity, safeguarding and verified hours",async()=>{
 const h=harness(),{call,admin,draft}=h;
 await assert.rejects(call("create",draft),{status:403});
 const {eventId}=await call("create",draft,admin);
 assert.equal((await call("discover")).events.length,0);
 await call("publish",{eventId},admin);
 const e=(await call("discover")).events[0];assert.equal(e.title,draft.title);assert.equal(e.instructions,undefined);
 await assert.rejects(call("apply",{eventId}),{status:400});
 assert.equal((await call("apply",{eventId,acknowledged:true})).status,"pending");
 assert.equal((await call("apply",{eventId,acknowledged:true})).alreadyApplied,true);
 const request={eventId,uid:"student"};
 await assert.rejects(call("approve",request,admin),{status:400});
 assert.equal((await call("approve",{...request,safeguardingConfirmed:true},admin)).emailStatus,"accepted");
 assert.equal(h.emails,1);await call("approve",{...request,safeguardingConfirmed:true},admin);assert.equal(h.emails,1);
 assert.equal((await call("discover")).events.length,0);
 assert.equal((await call("mine")).applications[0].instructions,draft.instructions);
 await assert.rejects(call("complete",{...request,serviceMinutes:90,participationConfirmed:true},admin),{status:409});
 h.time("2027-01-04T09:00:00Z");
 await assert.rejects(call("complete",{...request,serviceMinutes:121,participationConfirmed:true},admin),{status:400});
 assert.equal((await call("complete",{...request,serviceMinutes:90,participationConfirmed:true},admin)).status,"completed");
 assert.equal((await call("mine")).applications[0].serviceMinutes,90);
});
test("school isolation, wrong roles, withdrawal and expiry",async()=>{
 const h=harness(),{call,admin,draft,student}=h;const {eventId}=await call("create",draft,admin);await call("publish",{eventId},admin);
 const outsider={...student,profile:{...student.profile,schoolId:"other"}};
 assert.equal((await call("discover",{},outsider)).events.length,0);
 await assert.rejects(call("applications",{eventId}),{status:403});
 await call("apply",{eventId,acknowledged:true});await call("withdraw",{eventId});
 await assert.rejects(call("approve",{eventId,uid:"student",safeguardingConfirmed:true},admin),{status:409});
 await call("close",{eventId},admin);assert.equal((await call("discover")).events.length,0);
});
test("worker-only documents, gated pages, no public data or role escalation",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const rules=read("firebase/firestore.rules");assert.equal((rules.match(/collection in \["studentVolunteerEvents", "studentVolunteerApplications"\]/g)||[]).length,4);
 assert.match(rules,/match \/studentVolunteerApplications\/\{applicationId\} \{ allow read, write: if false;/);
 assert.match(read("workers/platform-api/src/index.js"),/path.startsWith\("\/v1\/student-volunteering\/"\)/);
 assert.match(read("js/student-volunteering.js"),/requireRoles\(admin\?\["admin","super_admin"\]:\["student"\]/);
 assert.match(read("student-dashboard.html"),/href="student-volunteering.html"/);
 assert.match(read("admin-dashboard.html"),/href="admin-student-volunteering.html"/);
});
