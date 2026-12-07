import test from "node:test";
import assert from "node:assert/strict";
import {issuePasskeyChallenge} from "../workers/platform-api/src/passkey-foundation.js";
import {finishPasskeyRegistration,finishPasskeyAuthentication,revokePasskey,passkeyUserHandle} from "../workers/platform-api/src/passkey-verification.js";
const now=1800000000000,env={FIREBASE_PROJECT_ID:"speaakout-portal"},origin="https://speakoutmentalhealth.org";
const identity={uid:"test-user",authTime:now/1000};
const profile={uid:identity.uid,status:"approved",role:"student"};
const credentialId="AQIDBA",baseResponse={id:credentialId,rawId:credentialId,type:"public-key",response:{clientDataJSON:"AQ",attestationObject:"Ag"}};
function harness(){
 const records=new Map([["users/"+identity.uid,profile]]);
 let queue=Promise.resolve(),tokens=[],account={uid:identity.uid,disabled:false,validSince:0};
 const transaction=operation=>{
  const result=queue.then(async()=>{
   const copy=new Map(records);
   const value=await operation({get:async key=>copy.get(key),set:(k,v)=>copy.set(k,v),delete:k=>copy.delete(k),patch:(k,v)=>copy.set(k,{...copy.get(k),...v})});
   records.clear();for(const [k,v] of copy)records.set(k,v);
   return value;
  });queue=result.catch(()=>{});return result;
 };
 const verifier={
  async verifyRegistrationResponse(args){
   assert.equal(args.requireUserVerification,true);assert.equal(args.requireUserPresence,true);assert.equal(args.expectedOrigin,origin);assert.equal(args.expectedRPID,"speakoutmentalhealth.org");
   return {verified:true,registrationInfo:{credential:{id:credentialId,publicKey:new Uint8Array([1,2,3]),counter:0,transports:["internal"]},credentialDeviceType:"multiDevice",credentialBackedUp:true}};
  },
  async verifyAuthenticationResponse(args){
   assert.equal(args.requireUserVerification,true);assert.equal(args.expectedOrigin,origin);assert.deepEqual([...args.credential.publicKey],[1,2,3]);
   return {verified:true,authenticationInfo:{credentialID:credentialId,newCounter:0,credentialDeviceType:"multiDevice",credentialBackedUp:true}};
  }
 };
 const args={env,origin,identity,transaction,verifier,lookupAccount:async()=>account,issueToken:async uid=>{tokens.push(uid);return "mock-token"},now};
 return {records,tokens,args,setAccount:v=>{account=v}};
}
async function registration(h){
 const challenge=await issuePasskeyChallenge({...h.args,purpose:"register",profile});
 return finishPasskeyRegistration({...h.args,id:challenge.id,response:baseResponse});
}
async function assertion(h,changes={}){
 const challenge=await issuePasskeyChallenge({...h.args,purpose:"authenticate"});
 const response={...baseResponse,response:{clientDataJSON:"AQ",authenticatorData:"Ag",signature:"Aw",userHandle:await passkeyUserHandle(env,identity.uid)}};
 return {...h.args,id:challenge.id,response,...changes};
}
test("orchestration invokes the required verifier, binds existing UID, and denies replay",async()=>{
 const h=harness();await registration(h);
 const args=await assertion(h);
 assert.deepEqual(await finishPasskeyAuthentication(args),{customToken:"mock-token"});
 assert.deepEqual(h.tokens,[identity.uid]);
 await assert.rejects(finishPasskeyAuthentication(args));
 await assert.rejects(registration(h));assert.equal(h.tokens.length,1);
});
test("unverified signatures, wrong user handles, disabled or reset accounts and revoked credentials cannot mint tokens",async()=>{
 const h=harness();await registration(h);
 await assert.rejects(finishPasskeyAuthentication(await assertion(h,{verifier:{verifyAuthenticationResponse:async()=>({verified:false})}})));
 const wrong=await assertion(h);wrong.response.response.userHandle="AQ";
 await assert.rejects(finishPasskeyAuthentication(wrong));
 h.setAccount({uid:identity.uid,disabled:true,validSince:0});
 await assert.rejects(finishPasskeyAuthentication(await assertion(h)));
 h.setAccount({uid:identity.uid,disabled:false,validSince:identity.authTime+1});
 await assert.rejects(finishPasskeyAuthentication(await assertion(h)));
 h.setAccount({uid:identity.uid,disabled:false,validSince:0});
 await revokePasskey({...h.args,credentialId});
 await assert.rejects(finishPasskeyAuthentication(await assertion(h)));assert.equal(h.tokens.length,0);
});
test("approval changes and privileged roles fail closed",async()=>{
 const h=harness();await registration(h);
 h.records.set("users/"+identity.uid,{...profile,status:"suspended"});
 await assert.rejects(finishPasskeyAuthentication(await assertion(h)));
 h.records.set("users/"+identity.uid,{...profile,role:"super_admin"});
 await assert.rejects(finishPasskeyAuthentication(await assertion(h)));assert.equal(h.tokens.length,0);
});
test("unverified registration cannot create credential records",async()=>{
 const h=harness();
 const c=await issuePasskeyChallenge({...h.args,purpose:"register",profile});
 await assert.rejects(finishPasskeyRegistration({...h.args,id:c.id,response:baseResponse,verifier:{verifyRegistrationResponse:async()=>({verified:false})}}));
 assert.equal([...h.records.keys()].filter(k=>k.startsWith("passkeyCredentials/")).length,0);
});
