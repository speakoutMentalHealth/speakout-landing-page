import test from 'node:test';
import assert from 'node:assert/strict';
import {accountDeletionRequestRoute as route} from '../workers/platform-api/src/account-deletion-request.js';
const now=Date.parse('2026-12-26T10:00:00Z');
const identity=uid=>({uid,authTime:Math.floor(now/1000)});
function fixture(){
 const records=new Map([["users/reviewer",{approved:true,status:"approved",role:"super_admin"}],["users/pending",{approved:false,status:"pending",role:"student"}],["users/school",{approved:true,status:"approved",role:"school_admin"}]]);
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
test('only independently approved super admin can review; user can withdraw with current revision; no deletion',async()=>{
 const {call,records}=fixture();
 const {request:r}=await call("pending",{action:"submit",confirmed:true});
 await assert.rejects(call("school",{action:"list"}),{status:403});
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
