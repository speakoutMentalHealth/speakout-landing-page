import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {schoolCommercialRoute} from "../workers/platform-api/src/school-commercial.js";
const now=Date.parse("2027-01-01T00:00:00Z");
function harness(){
 const db=new Map(); const copy=x=>x==null?x:structuredClone(x);
 for(const [uid,role,schoolId,status] of [["seller","super_admin","","approved"],["reviewer","admin","","approved"],["owner-a","school_admin","a","approved"],["owner-b","school_admin","b","approved"],["student","student","a","approved"],["pending","school_admin","a","pending"],["suspended","super_admin","","suspended"]])db.set("users/"+uid,{role,schoolId,status});
 for(const schoolId of ["a","b"])db.set("schools/"+schoolId,{status:"active",schoolName:"Synthetic school "+schoolId});
 const call=(uid,action,fields={},time=now,enabled=true)=>schoolCommercialRoute({enabled,user:{uid,profile:{role:"super_admin"}},data:{action,...fields},now:time,digest:async value=>createHash("sha256").update(value).digest("hex"),transaction:async fn=>{const writes=new Map();const result=await fn({get:async p=>copy(db.get(p)),set:(p,v)=>writes.set(p,copy(v))});for(const [p,v] of writes)db.set(p,v);return result;}});
 return {db,call};
}
const quotation=(schoolId,model="cloud",revision=0)=>({schoolId,revision,model,amountKobo:15000000,supportAmountKobo:model==="enterprise"?3000000:0,scope:"Synthetic authorized school deployment and support scope",termsRef:"SYNTHETIC-CONTRACT-1",validDays:30});
const at=(data,revision)=>({...data,revision});
const reject=(promise,status)=>assert.rejects(promise,e=>e.status===status);
async function activate(h,schoolId,model,ref="TEST-REF-001",time=now,revision=0){
 const owner="owner-"+schoolId,c=h.call;
 const q=await c("seller","quote",quotation(schoolId,model,revision),time);
 assert.equal(q.pending.state,"offered");
 const accepted=await c(owner,"accept",{revision:revision+1,termsRef:q.pending.termsRef,confirmed:true},time);
 assert.equal(accepted.pending.state,"accepted");
 const evidence=await c(owner,"evidence",{revision:revision+2,paymentReference:ref},time);
 assert.equal(evidence.pending.state,"evidence_submitted");
 const data={schoolId,revision:revision+3,paymentReference:ref,amountKobo:q.pending.amountKobo,confirmed:true,reconciliationRef:"INDEPENDENT-TEST-001",decision:"verify"};
 await reject(c("seller","reconcile",data,time),403);
 await reject(c("reviewer","reconcile",{...data,amountKobo:data.amountKobo+1},time),400);
 const reviewed=await c("reviewer","reconcile",data,time);assert.equal(reviewed.pending.state,"reconciled");
 const activated=await c("seller","activate",{schoolId,revision:revision+4,confirmed:true,deliveryRef:"CONTROLLED-DELIVERY-REFERENCE"},time);
 assert.equal(activated.pending.state,"active");return activated;
}
test("both models require separate roles, verified evidence and delivery",async()=>{
 const h=harness(),a=await activate(h,"a","cloud"),b=await activate(h,"b","enterprise","TEST-REF-002");
 assert.equal(a.agreement.coverageEndsAt,"2028-01-01T00:00:00.000Z");
 assert.equal(b.agreement.coverageStatus,"licensed");assert.equal(b.agreement.coverageEndsAt,null);assert.equal(b.agreement.supportStatus,"optional-not-purchased");
 assert.equal(h.db.get("schools/a").status,"active");assert.equal(h.db.get("users/owner-a").role,"school_admin");
 assert.equal([...h.db.keys()].filter(x=>x.includes("/audits/")).length,10);
});
test("profile claims, stale revision and cross-school or direct support access fail closed",async()=>{
 const {call}=harness();
 await reject(call("student","status",{schoolId:"a"}),403);
 await reject(call("suspended","status",{schoolId:"a"}),403);
 await reject(call("pending","status",{schoolId:"a"}),403);
 await reject(call("owner-a","status",{schoolId:"b"}),403);
 await reject(call("seller","status",{schoolId:"a",__supportSchoolId:"a"}),403);
 await reject(call("seller","status",{schoolId:"a"},now,false),503);
 await reject(call("owner-a","quote",quotation("a")),403);
 const q=await call("seller","quote",quotation("a"));assert.equal(q.revision,1);
 await reject(call("owner-a","accept",{revision:0,termsRef:q.pending.termsRef,confirmed:true}),409);
 await reject(call("owner-a","accept",{revision:1,termsRef:"OTHER",confirmed:true}),400);
 await reject(call("owner-a","accept",{revision:1,termsRef:q.pending.termsRef,confirmed:true},now+31*86400000),409);
 await reject(call("seller","activate",{schoolId:"a",revision:1,confirmed:true,deliveryRef:"INVALID-REF"}),409);
});
test("reuse of a normalized payment reference across schools is rejected",async()=>{
 const h=harness();await activate(h,"a","cloud","TEST-REF-001");
 const q=await h.call("seller","quote",quotation("b","enterprise"));
 await h.call("owner-b","accept",{revision:q.revision,confirmed:true,termsRef:q.pending.termsRef});
 await reject(h.call("owner-b","evidence",{revision:2,paymentReference:"test ref 001"}),409);
});
test("cloud renewal maintains uninterrupted coverage and enterprise cannot be silently changed",async()=>{
 const h=harness();await activate(h,"a","cloud");
 await reject(h.call("seller","quote",quotation("a","cloud",5)),409);
 const renewed=await activate(h,"a","cloud","TEST-REF-RENEW",Date.parse("2027-12-01T00:00:00Z"),5);
 assert.equal(renewed.agreement.coverageStartsAt,"2027-01-01T00:00:00.000Z");
 assert.equal(renewed.agreement.periodStartsAt,"2028-01-01T00:00:00.000Z");
 assert.equal(renewed.agreement.coverageEndsAt,"2029-01-01T00:00:00.000Z");
 const enterprise=await activate(h,"b","enterprise","LICENSE-REF-1");
 await reject(h.call("seller","quote",quotation("b","cloud",enterprise.revision)),409);
});
test("rejected evidence remains unactivated and can be independently corrected",async()=>{
 const h=harness();await h.call("seller","quote",quotation("a"));await h.call("owner-a","accept",{revision:1,confirmed:true,termsRef:"SYNTHETIC-CONTRACT-1"});
 await h.call("owner-a","evidence",{revision:2,paymentReference:"TEST-REF-001"});
 const reviewed=await h.call("reviewer","reconcile",{schoolId:"a",revision:3,decision:"reject",reason:"Synthetic unresolved settlement"});assert.equal(reviewed.pending.state,"evidence_rejected");assert.equal(reviewed.agreement,null);
 await reject(h.call("seller","activate",{schoolId:"a",revision:4,deliveryRef:"INVALID-REFERENCE",confirmed:true}),409);
 const corrected=await h.call("owner-a","evidence",{revision:4,paymentReference:"TEST-REF-002"});assert.equal(corrected.pending.state,"evidence_submitted");
});

test("institution-specific quotation amounts and contracts are explicit and isolated",async()=>{
 const {call}=harness();
 const a={...quotation("a","cloud"),amountKobo:17550000,termsRef:"SYNTHETIC-A-QUOTE"};
 const b={...quotation("b","cloud"),amountKobo:26300000,termsRef:"SYNTHETIC-B-QUOTE"};
 await reject(call("seller","quote",{...a,amountKobo:undefined}),400);
 await call("seller","quote",a);await call("seller","quote",b);
 const ownA=await call("owner-a","status"),ownB=await call("owner-b","status");
 assert.equal(ownA.pending.amountKobo,a.amountKobo);assert.equal(ownB.pending.amountKobo,b.amountKobo);
 assert.equal(ownA.pending.termsRef,a.termsRef);assert.equal(ownB.pending.termsRef,b.termsRef);
 await reject(call("owner-a","status",{schoolId:"b"}),403);
 await reject(call("owner-a","accept",{revision:1,confirmed:true,termsRef:b.termsRef}),400);
 assert.equal((await call("owner-a","accept",{revision:1,confirmed:true,termsRef:a.termsRef})).pending.state,"accepted");
 assert.equal((await call("owner-b","status")).pending.state,"offered");
});
