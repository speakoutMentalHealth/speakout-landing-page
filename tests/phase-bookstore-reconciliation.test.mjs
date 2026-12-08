import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {validWebhookSignature,signedBookstoreWebhook,reconcileTestRefund} from "../workers/platform-api/src/bookstore-reconciliation.js";
const reference="sotest-"+"a".repeat(32);
const secret="whsec_test_fixture",legacySecret="sk_test_fixture";
const bytes=new TextEncoder().encode('{"event":"charge.success", "data":{}}');
const sign=(key,body)=>createHmac("sha512",key).update(body).digest("hex");
const t=1700000000;
test("modern raw-byte signature requires fresh timestamp and rejects downgrade",async()=>{
 const modern="t="+t+",v1=whk_fixture:"+sign(secret,Buffer.concat([Buffer.from(t+"."),bytes]));
 const args={bytes,modern,signingSecret:secret,legacySecret,now:t};
 assert.equal(await validWebhookSignature(args),true);
 assert.equal(await validWebhookSignature({...args,now:t+301}),false);
 assert.equal(await validWebhookSignature({...args,bytes:new TextEncoder().encode('{"event":"charge.success","data":{}}')}),false);
 assert.equal(await validWebhookSignature({...args,modern:"t="+t+",v1=whk_fixture:"+"0".repeat(128),legacy:sign(legacySecret,bytes)}),false);
 assert.equal(await validWebhookSignature({...args,modern:null,legacy:sign(legacySecret,bytes)}),false);
 assert.equal(await validWebhookSignature({bytes,legacy:sign(legacySecret,bytes),legacySecret}),true);
});
function fixture(){
 const records=new Map([
 ["bookstoreOrders/"+reference,{reference,userId:"buyer",bookId:"book",mode:"test",status:"paid",currency:"NGN",amountMinor:200000}],
 ["bookstoreEntitlements/buyer/books/book",{reference,status:"active"}],
 ["bookstoreLedger/"+reference,{status:"test_allocated_unsettled",authorMinor:175500,platformMinor:19500,feeMinor:5000,withdrawable:false}]
 ]);
 let refund={id:42,transaction:12,domain:"test",currency:"NGN",amount:200000,status:"processed"};
 const get=async p=>records.get(p);
 const transaction=async fn=>{const writes=new Map();const result=await fn({get,set:(p,d)=>writes.set(p,d)});for(const [p,d] of writes)records.set(p,d);return result};
 const provider={verify:async()=>({id:12,domain:"test",reference,currency:"NGN",amount:200000,status:"reversed"}),refund:async()=>refund};
 const user={uid:"reviewer",profile:{role:"admin",status:"approved"}};
 return {records,get,transaction,provider,refund:value=>{refund={...refund,...value}},run:(data={reference,refundId:42},actor=user)=>reconcileTestRefund({data,user:actor,get,transaction,provider})};
}
test("processed full refund revokes entitlement once and holds original royalty records",async()=>{
 const f=fixture();assert.equal((await f.run()).status,"refunded");
 assert.equal(f.records.get("bookstoreEntitlements/buyer/books/book").status,"revoked");
 assert.equal(f.records.get("bookstoreLedger/"+reference).status,"test_refunded");
 assert.equal(f.records.get("bookstoreLedger/"+reference).authorMinor,175500);
 assert.equal((await f.run()).duplicate,true);
 assert.equal(f.records.get("bookstoreOrders/"+reference).refundedMinor,200000);
});
test("partial refunds accumulate without double counting; pending refund does not revoke",async()=>{
 const f=fixture();f.refund({amount:50000,status:"pending"});
 assert.equal((await f.run()).status,"not_processed");
 f.refund({status:"processed"});assert.equal((await f.run()).status,"partial_refund_review");
 assert.equal(f.records.get("bookstoreEntitlements/buyer/books/book").status,"active");
 assert.equal((await f.run()).duplicate,true);
 f.refund({id:43,amount:150000});
 assert.equal((await f.run({reference,refundId:43})).status,"refunded");
});
test("reject unauthorized refund and mismatched provider transaction",async()=>{
 const f=fixture();
 await assert.rejects(f.run(undefined,{uid:"buyer"}),{status:403});
 f.refund({transaction:99});
 await assert.rejects(f.run(),{status:409});
 assert.equal(f.records.get("bookstoreEntitlements/buyer/books/book").status,"active");
});
test("signed charge webhook acknowledges already recorded purchase; invalid signatures do not query database",async()=>{
 const f=fixture();let reads=0;
 const raw=JSON.stringify({event:"charge.success",data:{domain:"test",reference}});
 const call=signature=>signedBookstoreWebhook({request:new Request("https://example.test/webhook",{method:"POST",body:raw,headers:{"x-paystack-signature":signature}}),env:{BOOKSTORE_WEBHOOK_TEST_ENABLED:"true",BOOKSTORE_PAYSTACK_SECRET:legacySecret},get:async p=>{reads++;return f.get(p)},transaction:f.transaction,provider:f.provider});
 await assert.rejects(call("0".repeat(128)),{status:401});assert.equal(reads,0);
 assert.equal((await call(sign(legacySecret,raw))).status,"acknowledged");
});
