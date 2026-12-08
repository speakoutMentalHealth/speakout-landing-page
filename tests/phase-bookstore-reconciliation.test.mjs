import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {handleBookstoreWebhook,verifyWebhook,reconcileTestRefund,readWebhookBody} from "../workers/platform-api/src/bookstore-reconciliation.js";
const reference="sotest-"+"a".repeat(32),secret="test-webhook-secret";
const orderPath="bookstoreOrders/"+reference, entitlementPath="bookstoreEntitlements/buyer-a/books/book-a",ledgerPath="bookstoreLedger/"+reference;
const reviewer={uid:"reviewer-a",profile:{role:"admin",status:"approved"}};
function fixture(status="awaiting_payment"){
 const records=new Map([[orderPath,{reference,bookId:"book-a",userId:"buyer-a",status,mode:"test",amountMinor:200000,currency:"NGN",title:"Test",chapters:[{id:"chapter-1",title:"One"}],commercialTerms:{authorId:"author-a",commissionBps:1000,version:1}}]]);
 if(status==="paid"){
  records.set(entitlementPath,{reference,bookId:"book-a",userId:"buyer-a",mode:"test",status:"active"});
  records.set(ledgerPath,{reference,bookId:"book-a",mode:"test",grossMinor:200000,feeMinor:5000,authorMinor:175500,platformMinor:19500,withdrawable:false});
 }
 const get=async p=>records.get(p);
 const transaction=async fn=>{const writes=new Map();const value=await fn({get,set:(p,d)=>writes.set(p,d)});for(const [p,d] of writes)records.set(p,d);return value};
 const provider={verify:async()=>({id:42,reference,domain:"test",amount:200000,currency:"NGN",status:"success",fees:5000}),fetchRefund:async refundId=>({id:refundId,domain:"test",transaction:42,amount:refundId===1?50000:150000,currency:"NGN",status:"processed"})};
 return {records,get,transaction,provider};
}
const raw=new TextEncoder().encode(JSON.stringify({event:"charge.success",data:{reference}}));
const signature=createHmac("sha512",secret).update(raw).digest("hex");
test("raw signature rejects changed bytes and invalid signatures",async()=>{
 assert.equal(await verifyWebhook(raw,signature,secret),true);
 assert.equal(await verifyWebhook(new TextEncoder().encode(" "+new TextDecoder().decode(raw)),signature,secret),false);
 assert.equal(await verifyWebhook(raw,"bad",secret),false);
 await assert.rejects(readWebhookBody(new Request("https://example.test",{method:"POST",body:"x".repeat(262145)})),{status:413});
});
test("signed charge invokes independent provider verification exactly once for successful fulfillment",async()=>{
 const f=fixture();let calls=0;const verify=f.provider.verify;f.provider.verify=async()=>{calls++;return verify()};
 await assert.rejects(handleBookstoreWebhook({...f,raw,signature:"bad",secret}),{status:401});
 assert.equal(f.records.has(entitlementPath),false);
 await handleBookstoreWebhook({...f,raw,signature,secret});
 await handleBookstoreWebhook({...f,raw,signature,secret});
 assert.equal(calls,1);
 assert.equal(f.records.get(entitlementPath).status,"active");
 assert.equal(f.records.get(ledgerPath).authorMinor,175500);
});
test("partial and full processed refunds are cumulative, idempotent and revoke only when full",async()=>{
 const f=fixture("paid");
 const run=refundId=>reconcileTestRefund({...f,user:reviewer,data:{reference,refundId}});
 assert.equal((await run(1)).refundedMinor,50000);
 assert.equal(f.records.get(entitlementPath).status,"active");
 assert.equal(f.records.get(ledgerPath).status,"partial_refund_review");
 assert.equal((await run(1)).duplicate,true);
 assert.equal((await run(2)).status,"refunded");
 assert.equal(f.records.get(entitlementPath).status,"revoked");
 assert.equal(f.records.get(ledgerPath).withdrawable,false);
 assert.equal((await run(2)).refundedMinor,200000);
 assert.equal(f.records.get(ledgerPath).authorMinor,175500);
 await handleBookstoreWebhook({...f,raw,signature,secret});
 assert.equal(f.records.get(entitlementPath).status,"revoked");
});
test("unauthorized, unmatched and unprocessed refunds cannot revoke books",async()=>{
 const f=fixture("paid");
 await assert.rejects(reconcileTestRefund({...f,user:{uid:"buyer-a"},data:{reference,refundId:1}}),{status:403});
 for(const patch of [{status:"pending"},{transaction:99},{domain:"live"},{currency:"USD"},{amount:200001}]){
  f.provider.fetchRefund=async()=>({id:1,domain:"test",transaction:42,amount:50000,currency:"NGN",status:"processed",...patch});
  await assert.rejects(reconcileTestRefund({...f,user:reviewer,data:{reference,refundId:1}}),{status:409});
 }
 assert.equal(f.records.get(entitlementPath).status,"active");
});
