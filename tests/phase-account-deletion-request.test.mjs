import test from 'node:test';
import assert from 'node:assert/strict';
import {accountDeletionRequestRoute as route} from '../workers/platform-api/src/account-deletion-request.js';
const now=Date.parse('2026-12-26T10:00:00Z');
const identity=uid=>({uid,email:uid+"@example.test",emailVerified:true,authTime:Math.floor(now/1000)});
const grant={reviewerUid:"reviewer",email:"reviewer@example.test",scope:"deletion.request.review",active:true,approvedByUid:"privacy-lead",approvedAt:new Date(now-1000).toISOString(),expiresAt:new Date(now+3600000).toISOString()};
function fixture(){
 const records=new Map([["users/reviewer",{approved:true,status:"approved",role:"volunteer"}],["users/central",{approved:true,status:"approved",role:"super_admin"}],["accountDeletionReviewGrants/reviewer",grant],["users/pending",{approved:false,status:"pending",role:"student"}],["users/school",{approved:true,status:"approved",role:"school_admin"}]]);
 const get=async path=>structuredClone(records.get(path)||null);
 const tx={get,set:(path,value)=>records.set(path,structuredClone(value))};
 let seq=0;
 const call=(user,data,extra={})=>route({enabled:true,identity:typeof user==='string'?identity(user):user,data,now,id:()=>"request-"+(++seq),transaction:fn=>fn(tx),get,list:async()=>({documents:[...records].filter(([p])=>/^accountDeletionRequests\/[^/]+$/.test(p)).map(([p,r])=>({id:p.split('/')[1],...r})),nextCursor:""}),...extra});
 return {call,records};
}
test('pending account can request, idempotently; no other account target or private data is accepted',async()=>{
 const {call,records}=fixture();
 const a=await call("pending",{action:"submit",confirmed:true,accountId:"school",email:"ignore@example.test"});
 const b=await call("pending",{action:"submit",confirmed:true});
 assert.deepEqual(a,b);assert.equal(a.request.state,"requested");assert.equal(a.request.revision,1);
 assert.equal(records.has("accountDeletionRequests/school"),false);
 assert.equal(records.get("accountDeletionRequests/pending").email,undefined);
 assert.equal((await call("school",{action:"status",accountId:"pending"})).request,null);
 assert.equal(records.get("users/pending").status,"pending");
});
test('require recent authentication, confirmation, enabled environment and no delegated scope',async()=>{
 const {call}=fixture();
 await assert.rejects(call("pending",{action:"submit",confirmed:true},{enabled:false}),{status:503});
 await assert.rejects(call(null,{action:"status"}),{status:401});
 await assert.rejects(call({uid:"pending",authTime:Math.floor(now/1000)-301},{action:"submit",confirmed:true}),{status:403});
 await assert.rejects(call("pending",{action:"submit",confirmed:false}),{status:400});
 await assert.rejects(call("reviewer",{action:"list",__supportSchoolId:"school"}),{status:403});
});
test('only explicitly granted independent reviewer can review; user can withdraw with current revision; no deletion',async()=>{
 const {call,records}=fixture();
 const {request:r}=await call("pending",{action:"submit",confirmed:true});
 await assert.rejects(call("school",{action:"list"}),{status:403});
 await assert.rejects(call("central",{action:"list"}),{status:403});
 assert.equal((await call("central",{action:"status"})).canReview,false);
 assert.equal((await call("reviewer",{action:"status"})).canReview,true);
 await assert.rejects(call("school",{action:"acknowledge",accountId:"pending",requestId:r.requestId,revision:1}),{status:403});
 await assert.rejects(call("reviewer",{action:"acknowledge",accountId:"reviewer",requestId:r.requestId,revision:1}),{status:403});
 assert.equal((await call("reviewer",{action:"list"})).requests[0].accountId,"pending");
 const {request:a}=await call("reviewer",{action:"acknowledge",accountId:"pending",requestId:r.requestId,revision:1});
 assert.equal(a.state,"under_review");assert.equal(a.revision,2);
 await assert.rejects(call("pending",{action:"withdraw",requestId:r.requestId,revision:1}),{status:409});
 const {request:w}=await call("pending",{action:"withdraw",requestId:r.requestId,revision:2});
 assert.equal(w.state,"withdrawn");
 const {request:n}=await call("pending",{action:"submit",confirmed:true});
 assert.notEqual(n.requestId,r.requestId);assert.equal(n.revision,4);
 assert.ok(records.has("users/pending"));assert.equal(records.size>=6,true);
});

test("reviewer requires verified email, exact identity, active scope, independent approver and current validity",async()=>{
 const {call,records}=fixture();
 for(const patch of [{emailVerified:false},{email:"different@example.test"},{authTime:Math.floor(now/1000)-301}]){
  await assert.rejects(call({...identity("reviewer"),...patch},{action:"list"}),{status:403});
 }
 for(const patch of [{active:false},{scope:"admin.all"},{reviewerUid:"other"},{email:"other@example.test"},{approvedByUid:"reviewer"},{approvedByUid:""},{approvedAt:new Date(now+1).toISOString()},{expiresAt:new Date(now).toISOString()},{expiresAt:"invalid"}]){
  records.set("accountDeletionReviewGrants/reviewer",{...grant,...patch});
  await assert.rejects(call("reviewer",{action:"list"}),{status:403});
 }
 records.set("accountDeletionReviewGrants/reviewer",grant);
 records.set("users/reviewer",{approved:false,status:"suspended",role:"volunteer"});
 await assert.rejects(call("reviewer",{action:"list"}),{status:403});
});
test("queue excludes own and withdrawn cases and never exposes non-request fields",async()=>{
 const {call,records}=fixture();
 await call("reviewer",{action:"submit",confirmed:true});
 const {request:a}=await call("pending",{action:"submit",confirmed:true});
 await call("school",{action:"submit",confirmed:true});
 await call("pending",{action:"withdraw",requestId:a.requestId,revision:a.revision});
 records.set("accountDeletionRequests/school",{...records.get("accountDeletionRequests/school"),privateNote:"synthetic private fixture"});
 const q=await call("reviewer",{action:"list"});
 assert.deepEqual(q.requests.map(r=>r.accountId),["school"]);
 assert.equal(q.requests[0].privateNote,undefined);
});
test("revocation between status and list or acknowledgment fails without writes",async()=>{
 const {call,records}=fixture();
 const {request:a}=await call("pending",{action:"submit",confirmed:true});
 assert.equal((await call("reviewer",{action:"status"})).canReview,true);
 await assert.rejects(call("reviewer",{action:"list"},{list:async()=>{records.set("accountDeletionReviewGrants/reviewer",{...grant,active:false});return {documents:[],nextCursor:""};}}),{status:403});
 await assert.rejects(call("reviewer",{action:"acknowledge",accountId:"pending",requestId:a.requestId,revision:1}),{status:403});
 assert.equal(records.get("accountDeletionRequests/pending").state,"requested");
 assert.equal(records.has("accountDeletionRequests/pending/audits/2"),false);
});
test("production gate, private cache and both collection deny exclusions stay explicit",async()=>{
 const {readFileSync}=await import("node:fs");
 const source=readFileSync(new URL("../workers/platform-api/src/index.js",import.meta.url),"utf8");
 assert.match(source,/env.FIREBASE_PROJECT_ID==="speakout-portal-staging"&&env.ACCOUNT_DELETION_REQUEST_PILOT==="true"/);
 assert.match(source,/path==="\/v1\/account-deletion-request"\)Object.assign\(headers,\{"cache-control":"private, no-store"/);
 const rules=readFileSync(new URL("../firebase/firestore.rules",import.meta.url),"utf8");
 for(const name of ["accountDeletionRequests","accountDeletionReviewGrants"]){
  assert.ok(rules.includes("match /"+name+"/{document=**} { allow read, write: if false; }"));
 }
 assert.equal(rules.split('!(collection in ["accountDeletionRequests", "accountDeletionReviewGrants"])').length-1,4);
});
