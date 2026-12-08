import test from "node:test";
import assert from "node:assert/strict";
import {requireBookstorePilot,makePaystackTestClient,bookstorePaymentRoute} from "../workers/platform-api/src/bookstore-payments.js";
const reference = "sotest-" + "a".repeat(32);
const user = {uid:"reader-a",email:"reader@example.test"};
function fixture() {
  const records = new Map([["bookstoreListings/book-a",{status:"published",testCheckoutEnabled:true,currency:"NGN",priceMinor:200000,title:"Test book",chapters:[{id:"chapter-1",title:"First chapter"}]}]]);
  let initializations = 0;
  let verification = {status:"success",domain:"test",reference,currency:"NGN",amount:200000};
  const provider = {initialize:async body=>{initializations++;assert.equal(body.amount,200000);return {reference,authorization_url:"https://checkout.paystack.com/example"}},verify:async()=>verification};
  const route=(action,data,actor=user)=>bookstorePaymentRoute({action,data,user:actor,provider,makeReference:()=>reference,
    get:async p=>records.get(p),transaction:async fn=>{const writes=new Map();const result=await fn({get:async p=>records.get(p),set:(p,d)=>writes.set(p,d)});for(const [p,d] of writes)records.set(p,d);return result}});
  return {records,route,provider,initializations:()=>initializations,changeVerification:value=>{verification={...verification,...value}}};
}
test("pilot denies production, live keys and missing feature flag",()=>{
  const env={FIREBASE_PROJECT_ID:"speakout-portal-staging",BOOKSTORE_TEST_ENABLED:"true",BOOKSTORE_PAYSTACK_SECRET:"sk_test_example"};
  assert.doesNotThrow(()=>requireBookstorePilot(env));
  for(const override of [{FIREBASE_PROJECT_ID:"speaakout-portal"},{BOOKSTORE_TEST_ENABLED:"false"},{BOOKSTORE_PAYSTACK_SECRET:"sk_live_example"}])assert.throws(()=>requireBookstorePilot({...env,...override}),{status:503});
  assert.throws(()=>makePaystackTestClient("sk_live_example"),{status:503});
});
test("checkout uses authoritative price, prevents repeat initiation, and unlocks exactly once",async()=>{
  const f=fixture();
  const first=await f.route("initialize",{bookId:"book-a",amountMinor:1});
  assert.equal(first.amountMinor,200000);
  assert.equal(first.status,"awaiting_payment");
  assert.deepEqual(await f.route("initialize",{bookId:"book-a"}),first);
  assert.equal(f.initializations(),1);
  const paid=await f.route("verify",{reference});
  assert.equal(paid.status,"paid");
  assert.equal(f.records.get("bookstoreEntitlements/reader-a/books/book-a").status,"active");
  assert.deepEqual(await f.route("verify",{reference}),paid);
  assert.equal([...f.records.keys()].filter(k=>k.startsWith("bookstorePaymentEvents/")).length,1);
  assert.equal((await f.route("initialize",{bookId:"book-a"})).status,"owned");
});
test("wrong owner, amount, currency, domain or reference cannot unlock a book",async()=>{
  for(const patch of [{amount:100},{currency:"USD"},{domain:"live"},{reference:"other"}]){
    const f=fixture();await f.route("initialize",{bookId:"book-a"});
    await assert.rejects(f.route("verify",{reference},{uid:"reader-b",email:"other@example.test"}),{status:404});
    f.changeVerification(patch);
    await assert.rejects(f.route("verify",{reference}),{status:409});
    assert.equal(f.records.has("bookstoreEntitlements/reader-a/books/book-a"),false);
  }
});
test("pending payment and invalid or disabled book do not grant access",async()=>{
  const f=fixture();
  await assert.rejects(f.route("initialize",{bookId:"unknown"}),{status:409});
  await assert.rejects(f.route("initialize",{bookId:"../book-a"}),{status:400});
  await f.route("initialize",{bookId:"book-a"});f.changeVerification({status:"pending"});
  assert.equal((await f.route("verify",{reference})).status,"not_confirmed");
  assert.equal(f.records.has("bookstoreEntitlements/reader-a/books/book-a"),false);
});
test("uncertain initialization is not retried blindly",async()=>{
  const f=fixture();let calls=0;f.provider.initialize=async()=>{calls++;throw new Error("timeout")};
  await assert.rejects(f.route("initialize",{bookId:"book-a"}));
  assert.equal((await f.route("initialize",{bookId:"book-a"})).status,"initializing");
  assert.equal(calls,1);
});

test("recovery is read-only and purchase snapshot supports delisted books",async()=>{
  const f=fixture();
  assert.equal((await f.route("recover",{bookId:"book-a"})).status,"not_started");
  assert.equal(f.initializations(),0);
  const first=await f.route("initialize",{bookId:"book-a"});
  assert.deepEqual(await f.route("recover",{bookId:"book-a"}),first);
  assert.equal((await f.route("recover",{bookId:"book-a"},{uid:"reader-b",email:"other@example.test"})).status,"not_started");
  f.records.delete("bookstoreListings/book-a");
  await f.route("verify",{reference});
  assert.deepEqual(f.records.get("bookstoreEntitlements/reader-a/books/book-a").chapters,[{id:"chapter-1",title:"First chapter"}]);
});
test("reject duplicate or missing chapter indexes before payment",async()=>{
  const f=fixture();
  const listing=f.records.get("bookstoreListings/book-a");
  listing.chapters=[{id:"one",title:"One"},{id:"one",title:"Duplicate"}];
  await assert.rejects(f.route("initialize",{bookId:"book-a"}),{status:409});
  assert.equal(f.initializations(),0);
});
