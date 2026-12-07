import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {passkeyContext,requirePasskeyEnrollment,issuePasskeyChallenge,consumePasskeyChallenge,PASSKEY_CHALLENGE_MS} from "../workers/platform-api/src/passkey-foundation.js";
const now=1_800_000_000_000,env={FIREBASE_PROJECT_ID:"speaakout-portal"},origin="https://speakoutmentalhealth.org";
const identity={uid:"test-user",authTime:now/1000},profile={uid:"test-user",status:"approved"};
function store(){
 const records=new Map();
 let queue=Promise.resolve();
 const transaction=operation=>{
   const result=queue.then(async()=>{
     const pending=new Map(records);
     const value=await operation({get:async key=>pending.get(key),set:(key,value)=>pending.set(key,value),delete:key=>pending.delete(key)});
     records.clear();for(const [key,value] of pending)records.set(key,value);
     return value;
   });
   queue=result.catch(()=>{});
   return result;
 };
 return {transaction,records};
}
test("RP policy isolates exact HTTPS production and staging origins",()=>{
 assert.equal(passkeyContext(env,origin).rpId,"speakoutmentalhealth.org");
 assert.equal(passkeyContext({FIREBASE_PROJECT_ID:"speakout-portal-staging"},"https://speakout-portal-staging.web.app").rpId,"speakout-portal-staging.web.app");
 for(const bad of ["http://speakoutmentalhealth.org","https://www.speakoutmentalhealth.org","https://speakoutmentalhealth.org.attacker.test","null","",origin+"/"])assert.throws(()=>passkeyContext(env,bad));
 assert.throws(()=>passkeyContext({FIREBASE_PROJECT_ID:"other"},origin));
});
test("passkey enrollment requires exact approved status, correct UID and recent real authentication",()=>{
 assert.equal(requirePasskeyEnrollment(identity,profile,now),identity.uid);
 for(const status of ["pending","rejected","suspended"])assert.throws(()=>requirePasskeyEnrollment(identity,{...profile,status},now));
 for(const authTime of [NaN,undefined,now/1000-301,now/1000+1])assert.throws(()=>requirePasskeyEnrollment({...identity,authTime},profile,now));
 assert.throws(()=>requirePasskeyEnrollment(identity,{...profile,uid:"other"},now));
});
test("registration challenge is random, expiring, origin and UID bound",async()=>{
 const {transaction}=store();
 const args={env,origin,purpose:"register",identity,profile,transaction,now};
 const a=await issuePasskeyChallenge(args),b=await issuePasskeyChallenge(args);
 assert.match(a.challenge,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(a.challenge,b.challenge);assert.notEqual(a.id,b.id);
 await assert.rejects(consumePasskeyChallenge({...args,id:a.id,identity:{uid:"other"}}));
 await assert.rejects(consumePasskeyChallenge({...args,id:a.id,purpose:"authenticate"}));
 await assert.rejects(consumePasskeyChallenge({...args,id:a.id,now:now+PASSKEY_CHALLENGE_MS}));
 const result=await consumePasskeyChallenge({...args,id:a.id});
 assert.equal(result.challenge,a.challenge);assert.equal(result.requireUserVerification,true);
 await assert.rejects(consumePasskeyChallenge({...args,id:a.id}));
});
test("concurrent assertion attempts can consume only one anonymous challenge",async()=>{
 const {transaction,records}=store();
 const args={env,origin,purpose:"authenticate",transaction,now};
 const c=await issuePasskeyChallenge(args);
 const outcomes=await Promise.allSettled([consumePasskeyChallenge({...args,id:c.id}),consumePasskeyChallenge({...args,id:c.id})]);
 assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);assert.equal(records.size,0);
 assert.equal(outcomes.find(x=>x.status==="fulfilled").value.uid,null);
});
test("unreleased foundation has no public route or custom-token minting",()=>{
 const source=readFileSync(new URL("../workers/platform-api/src/index.js",import.meta.url),"utf8");
 assert.doesNotMatch(source,/passkey-foundation\.js|\/v1\/auth\/passkeys/);
 const rules=readFileSync(new URL("../firebase/firestore.rules",import.meta.url),"utf8");
 assert.equal((rules.match(/!\(collection in \["passkeyChallenges", "passkeyCredentials", "passkeyRateLimits"\]\)/g)||[]).length,4);
});
