import test from "node:test";
import assert from "node:assert/strict";
import {authorRoute,requireAuthorPilot,testSaleLedger} from "../workers/platform-api/src/bookstore-authors.js";
import {bookstorePaymentRoute} from "../workers/platform-api/src/bookstore-payments.js";
const author={uid:"author-a",email:"author@example.test"},reviewer={uid:"reviewer-a",profile:{role:"admin",status:"approved"}};
const input={title:"Test book",author:"Author A",category:"general",description:"A detailed description for review.",priceMinor:200000,rightsConfirmed:true,chapters:[{title:"Chapter one",body:"Private manuscript"}]};
const reference="sotest-"+"a".repeat(32);
function fixture(){
 const records=new Map();
 const get=async p=>records.get(p);
 const transaction=async fn=>{const writes=new Map();const result=await fn({get,set:(p,d)=>writes.set(p,d)});for(const [p,d] of writes)records.set(p,d);return result};
 const query=async(c,f,v)=>({documents:[...records].filter(([p,x])=>p.startsWith(c+"/")&&x[f]===v).map(([p,x])=>({id:p.split("/").pop(),...x})),truncated:false});
 const route=(action,user,data={})=>authorRoute({action,user,data,get,transaction,query,list:async c=>({documents:[...records].filter(([p])=>p.startsWith(c+"/")).map(([,x])=>x)}),newId:()=>"draft-a"});
 const pay=(action,data)=>bookstorePaymentRoute({action,user:{uid:"buyer-a",email:"buyer@example.test"},data,get,transaction,makeReference:()=>reference,provider:{initialize:async()=>({reference,authorization_url:"https://checkout.paystack.com/test"}),verify:async()=>({status:"success",domain:"test",reference,currency:"NGN",amount:200000,fees:5000})}});
 return {records,route,pay};
}
const approval={bookId:"author-draft-a",decision:"approve",editorialConfirmed:true,rightsReviewed:true,testCommissionBps:1000};
test("author pilot denies production and disabled environments",()=>{
 assert.doesNotThrow(()=>requireAuthorPilot({FIREBASE_PROJECT_ID:"speakout-portal-staging",BOOKSTORE_AUTHOR_TEST_ENABLED:"true"}));
 assert.throws(()=>requireAuthorPilot({FIREBASE_PROJECT_ID:"speaakout-portal",BOOKSTORE_AUTHOR_TEST_ENABLED:"true"}),{status:503});
 assert.throws(()=>requireAuthorPilot({FIREBASE_PROJECT_ID:"speakout-portal-staging"}),{status:503});
});
test("submission remains private until independent editorial and rights approval",async()=>{
 const f=fixture();
 await assert.rejects(f.route("submit",author,{...input,rightsConfirmed:false}),{status:400});
 await f.route("submit",author,input);
 assert.equal(f.records.has("bookstoreListings/author-draft-a"),false);
 await assert.rejects(f.route("admin-inspect",author,{bookId:approval.bookId}),{status:403});
 await assert.rejects(f.route("admin-review",{...author,profile:reviewer.profile},approval),{status:403});
 await assert.rejects(f.route("admin-review",reviewer,{...approval,rightsReviewed:false}),{status:400});
 await f.route("admin-review",reviewer,approval);
 const listing=f.records.get("bookstoreListings/author-draft-a");
 assert.deepEqual(listing.chapters,[{id:"chapter-1",title:"Chapter one"}]);
 assert.equal(JSON.stringify(listing).includes("Private manuscript"),false);
 assert.equal(f.records.get("bookstoreContent/author-draft-a/chapters/chapter-1").body,"Private manuscript");
 assert.equal((await f.route("mine",{uid:"other"})).drafts.length,0);
});
test("verified test payment allocates once using snapshotted terms; no withdrawable balance",async()=>{
 const f=fixture();await f.route("submit",author,input);await f.route("admin-review",reviewer,approval);
 await f.pay("initialize",{bookId:approval.bookId});
 f.records.get("bookstoreCommercialTerms/author-draft-a").commissionBps=2000;
 await f.pay("verify",{reference});await f.pay("verify",{reference});
 const entry=f.records.get("bookstoreLedger/"+reference);
 assert.equal(entry.authorMinor,175500);assert.equal(entry.platformMinor,19500);
 assert.equal(entry.authorMinor+entry.platformMinor+entry.feeMinor,entry.grossMinor);
 assert.equal(entry.withdrawable,false);
 const mine=await f.route("mine",author);assert.equal(mine.entries.length,1);assert.equal(mine.withdrawalsEnabled,false);
 assert.equal((await f.route("mine",{uid:"other"})).entries.length,0);
});
test("unknown or invalid provider fee holds gross for review",()=>{
 const order={reference,bookId:"book",amountMinor:200000,currency:"NGN",commercialTerms:{authorId:"author-a",commissionBps:1000,version:1}};
 for(const fees of [undefined,-1,200001,"5000"]) {
  const entry=testSaleLedger(order,{fees});assert.equal(entry.status,"fee_review_required");assert.equal(entry.heldMinor,200000);assert.equal(entry.withdrawable,false);
 }
});
