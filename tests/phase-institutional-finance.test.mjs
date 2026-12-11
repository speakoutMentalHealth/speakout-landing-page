import test from "node:test";
import assert from "node:assert/strict";
import {memoryStore,digest} from "./exams-fixture.mjs";
import {createInstitutionalFund,reconcileInstitutionalMovement,registerSponsorshipCommitment,readInstitutionalFund} from "../workers/platform-api/src/institutional-finance.js";
const root="institutionalFinance/v1/";
async function fixture(){
 const {get,set,list,transaction}=memoryStore(),now=1000;
 await set("users/manager",{role:"super_admin",status:"approved"});
 await set("users/reviewer",{role:"admin",status:"approved"});
 await set("users/outsider",{role:"admin",status:"approved"});
 await set(root+"access/manager",{uid:"manager",active:true,expiresAt:2000,
  permissions:["manage-funds","post-reconciled","manage-commitments","read-funds"]});
 const fundId="education-a",purposes=["textbooks"];
 await set(root+"restrictionReviews/terms-a",{status:"approved",fundId,currency:"NGN",purposes});
 const create=(o={})=>createInstitutionalFund({actorId:"manager",fundId,restriction:"restricted",purposes,
 restrictionRef:"terms-a",transaction,now,...o});
 const evidence={evidenceId:"e-a",status:"verified",currency:"NGN",environment:"live",settlementStatus:"settled",
 direction:"receipt",amountMinor:100000,fundId,sourceAccountRef:"bank-a",externalReference:"bank-ref-a",
 verifiedBy:"reviewer",purpose:"textbooks",commitmentId:null};
 const post=(o={})=>reconcileInstitutionalMovement({actorId:"manager",evidenceId:"e-a",transaction,digest,now,...o});
 const read=(o={})=>readInstitutionalFund({actorId:"manager",fundId,transaction,now,...o});
 const pledge=(o={})=>registerSponsorshipCommitment({actorId:"manager",commitmentId:"pledge-a",partnerRef:"partner-a",
 fundId,purpose:"textbooks",pledgedMinor:100000,agreementReviewId:"agreement-a",transaction,now,...o});
 await set(root+"agreementReviews/agreement-a",{status:"approved",commitmentId:"pledge-a",partnerRef:"partner-a",fundId,
 purpose:"textbooks",currency:"NGN",pledgedMinor:100000,reviewedBy:"reviewer"});
 await set(root+"evidence/e-a",evidence);
 return {get,set,list,create,post,read,pledge,evidence,fundId,now};
}
test("fund requires current explicit authority and independent restriction terms",async()=>{
 const f=await fixture();
 assert.deepEqual(await f.read(),{fund:null});
 await assert.rejects(f.create({actorId:"outsider"}),{status:403});
 await assert.rejects(f.create({purposes:["operations"]}),{status:409});
 await f.create();
 assert.equal((await f.read()).fund.balanceMinor,0);
 await assert.rejects(f.create(),{status:409});
 await assert.rejects(f.read({now:2000}),{status:403});
});
test("pledges are commitments, not cash; only matched receipts fulfil them",async()=>{
 const f=await fixture();await f.create();await f.pledge();
 assert.equal((await f.read()).fund.balanceMinor,0);
 await f.set(root+"evidence/e-a",{...f.evidence,commitmentId:"pledge-a",amountMinor:40000});
 await f.post();
 assert.equal((await f.read()).fund.balanceMinor,40000);
 assert.equal((await f.get(root+"commitments/pledge-a")).receivedMinor,40000);
 await f.set(root+"evidence/e-b",{...f.evidence,evidenceId:"e-b",externalReference:"bank-ref-b",commitmentId:"pledge-a",amountMinor:60000});
 await f.post({evidenceId:"e-b"});
 assert.equal((await f.get(root+"commitments/pledge-a")).status,"fulfilled");
 assert.equal((await f.read()).fund.balanceMinor,100000);
});
test("settled independent evidence is required; test and self verification rejected",async()=>{
 const f=await fixture();await f.create();
 for(const patch of [{environment:"test"},{status:"pending"},{settlementStatus:"pending"},{verifiedBy:"manager"},{amountMinor:0.5},{currency:"USD"}]){
  await f.set(root+"evidence/e-a",{...f.evidence,...patch});
  await assert.rejects(f.post(),{status:409});
 }
 assert.equal((await f.read()).fund.balanceMinor,0);
});
test("concurrent retries do not double count; altered evidence and reference reuse fail",async()=>{
 const f=await fixture();await f.create();
 const result=await Promise.all([f.post(),f.post()]);
 assert.equal(result.filter(x=>x.duplicate).length,1);
 assert.equal((await f.read()).fund.receivedMinor,100000);
 assert.equal((await f.list(root+"movements")).documents.length,1);
 await f.set(root+"evidence/e-a",{...f.evidence,amountMinor:1});
 await assert.rejects(f.post(),{status:409});
 await f.set(root+"evidence/e-b",{...f.evidence,evidenceId:"e-b"});
 await assert.rejects(f.post({evidenceId:"e-b"}),{status:409});
});
test("restricted purpose and sufficient balance enforced for reconciled expenses",async()=>{
 const f=await fixture();await f.create();await f.post();
 const expense={...f.evidence,evidenceId:"e-expense",externalReference:"bank-ref-expense",direction:"expense",amountMinor:25000};
 await f.set(root+"evidence/e-expense",{...expense,purpose:"operations"});
 await assert.rejects(f.post({evidenceId:"e-expense"}),{status:409});
 await f.set(root+"evidence/e-expense",{...expense,amountMinor:100001});
 await assert.rejects(f.post({evidenceId:"e-expense"}),{status:409});
 await f.set(root+"evidence/e-expense",expense);
 await f.post({evidenceId:"e-expense"});
 assert.deepEqual((await f.read()).fund,{fundId:f.fundId,currency:"NGN",restriction:"restricted",purposes:["textbooks"],
 receivedMinor:100000,spentMinor:25000,balanceMinor:75000});
});
test("revocation denies private fund access; missing and corrupt records fail safely",async()=>{
 const f=await fixture();await f.create();
 await assert.rejects(f.read({actorId:"outsider"}),{status:403});
 await f.set(root+"funds/"+f.fundId,{...await f.get(root+"funds/"+f.fundId),balanceMinor:1});
 await assert.rejects(f.read(),{status:409});
 await f.set(root+"access/manager",{uid:"manager",active:false});
 await assert.rejects(f.read(),{status:403});
});
