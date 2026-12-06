import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {notifyAccount,accountEmailMessage,sendAccountEmail} from "../workers/platform-api/src/account-email.js";
function harness(){
 const docs=new Map([["users/u",{uid:"u",email:"student@example.test",firstName:"Learner",status:"pending_school_approval",role:"student"}]]);
 let calls=[],clock=1000000000,id=0,outcome={status:"accepted",id:"mock"};
 const transaction=async fn=>fn({get:async p=>structuredClone(docs.get(p)),set:(p,v)=>docs.set(p,structuredClone(v))});
 const notify=(kind,extra={})=>notifyAccount({uid:"u",kind,authorize:()=>{},transaction,send:async m=>{calls.push(m);return outcome},enabled:true,now:()=>clock,uuid:()=>String(++id),...extra});
 return {docs,calls,notify,advance:ms=>clock+=ms,outcome:v=>outcome=v};
}
test("pending receipt binds identity; approved notification sends only after committed approval",async()=>{
 const h=harness();assert.equal((await h.notify("approved")).status,"not_applicable");
 assert.equal((await h.notify("pending",{identityEmail:"other@example.test"})).status,"recipient_mismatch");
 assert.equal((await h.notify("pending",{identityEmail:"student@example.test"})).status,"accepted");
 assert.equal((await h.notify("pending",{identityEmail:"student@example.test"})).alreadyAccepted,true);
 h.docs.get("users/u").status="approved";
 assert.equal((await h.notify("approved")).status,"accepted");assert.equal((await h.notify("approved")).alreadyAccepted,true);
 assert.equal(h.calls.length,2);assert.equal(h.calls[0].recipient,"student@example.test");assert.match(h.calls[1].text,/e-library/);
 assert.equal((await h.notify("pending")).status,"not_applicable");
});
test("unbound legacy addresses require explicit confirmation and staging does not send",async()=>{
 const h=harness();assert.equal((await h.notify("pending",{enabled:false,identityEmail:"student@example.test"})).status,"disabled");
 assert.equal((await h.notify("pending")).status,"recipient_unconfirmed");assert.equal(h.calls.length,0);
 await assert.rejects(h.notify("pending",{authorize:()=>{throw Error("denied")}}),/denied/);
 assert.equal((await h.notify("pending",{confirmLegacy:true})).status,"accepted");
});
test("known provider rejection is retryable without changing account status; ambiguous send expires safely",async()=>{
 const h=harness();h.outcome({status:"rejected"});assert.equal((await h.notify("pending",{identityEmail:"student@example.test"})).status,"failed");
 assert.equal((await h.notify("pending",{identityEmail:"student@example.test"})).status,"retry_later");
 h.advance(301000);h.outcome({status:"unknown"});assert.equal((await h.notify("pending",{identityEmail:"student@example.test"})).status,"unknown");
 assert.equal(h.calls[0].key,h.calls[1].key);assert.equal(h.calls[0].text,h.calls[1].text);
 h.advance(24*3600000);assert.equal((await h.notify("pending",{identityEmail:"student@example.test"})).status,"review_required");
 assert.equal(h.docs.get("users/u").status,"pending_school_approval");assert.equal(h.calls.length,2);
});
test("sender uses fixed official copy, provider idempotency and reports acceptance only",async()=>{
 const msg=accountEmailMessage({firstName:"Sam",role:"teacher"},"approved");assert.match(msg.text,/teacher dashboard/);
 const result=await sendAccountEmail({RESEND_API_KEY:"mock",RESEND_FROM_EMAIL:"SpeakOut On The Move <on-the-move@speakoutmentalhealth.org>"},{recipient:"saved@example.test",key:"fixed",...msg},async(url,opts)=>{
 assert.equal(url,"https://api.resend.com/emails");assert.equal(opts.headers["Idempotency-Key"],"fixed");const b=JSON.parse(opts.body);assert.deepEqual(b.to,["saved@example.test"]);assert.equal(b.from,"SpeakOut <on-the-move@speakoutmentalhealth.org>");return {ok:true,json:async()=>({id:"mock-id"})};});
 assert.deepEqual(result,{status:"accepted",id:"mock-id"});
});
test("routes, privacy rules and approval integrations exist",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const w=read("workers/platform-api/src/index.js");assert.match(w,/verifiedIdentity\(request,env\)[\s\S]*?accountEmail\(env,safeId\(identity.uid\),"pending"/);assert.match(w,/requireAdmin\(reviewer\)/);
 assert.match(read("js/auth.js"),/onboardingApi.notifyRegistration\(\)/);assert.match(read("js/forum-account-approval.js"),/adminApi.notifyAccount\(uid,"approved"\)/);
 const rules=read("firebase/firestore.rules");assert.equal((rules.match(/collection != "accountEmailEvents"/g)||[]).length,4);
 assert.match(rules,/match \/accountEmailEvents\/\{uid\} \{ allow read, write: if false;/);
 assert.equal(JSON.parse(read("workers/platform-api/wrangler.staging.jsonc")).vars.ACCOUNT_EMAIL_ENABLED,"false");
});
