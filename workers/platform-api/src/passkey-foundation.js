// Security primitives for a future WebAuthn route. Not imported by the live
// router: credential verification and Firebase token exchange are not active.
import { isApprovedProfile } from "../../../js/profile-approval.js";

export const PASSKEY_CHALLENGE_MS=5*60*1000;
export const PASSKEY_RECENT_AUTH_SECONDS=5*60;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const origins=Object.freeze({
 "speaakout-portal":"https://speakoutmentalhealth.org",
 "speakout-portal-staging":"https://speakout-portal-staging.web.app"
});
const validId=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{43}$/.test(value);
const validUid=uid=>typeof uid==="string"&&uid.length>0&&uid.length<=128&&!uid.includes("/")&&uid!=="."&&uid!=="..";
function randomId(){
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}

// Do not derive RP ID from a user-provided header or accept wildcard origins.
export function passkeyContext(env,origin){
 const expected=origins[env?.FIREBASE_PROJECT_ID];
 if(!expected||origin!==expected)throw fail("Passkey origin not allowed.",403);
 return {origin:expected,rpId:new URL(expected).hostname};
}

export function requirePasskeyEnrollment(identity,profile,now=Date.now()){
 if(!validUid(identity?.uid)||!isApprovedProfile(profile)||profile.uid&&profile.uid!==identity.uid)
   throw fail("Approved account required.",403);
 const authTime=identity.authTime;
 const seconds=Math.floor(now/1000);
 if(!Number.isSafeInteger(authTime)||authTime>seconds||seconds-authTime>PASSKEY_RECENT_AUTH_SECONDS)
   throw fail("Sign in again before adding a passkey.",401);
 return identity.uid;
}

// Transaction adapter must have the same contract as the existing Worker
// runTransaction. Never return a challenge before its transaction commits.
export async function issuePasskeyChallenge({env,origin,purpose,identity,profile,transaction,now=Date.now()}){
 const context=passkeyContext(env,origin);
 if(purpose!=="register"&&purpose!=="authenticate")throw fail("Invalid passkey operation.");
 const uid=purpose==="register"?requirePasskeyEnrollment(identity,profile,now):null;
 const id=randomId(),challenge=randomId();
 const record={purpose,uid,...context,challenge,createdAt:now,expiresAt:now+PASSKEY_CHALLENGE_MS};
 await transaction(async tx=>{
   const path="passkeyChallenges/"+id;
   if(await tx.get(path))throw fail("Challenge collision.",503);
   tx.set(path,record);
 });
 return {id,challenge,rpId:context.rpId,expiresAt:record.expiresAt};
}

// Atomic read/delete: exactly one assertion attempt can obtain this challenge.
// Call BEFORE cryptographic verification; a failed assertion must start again.
// Authentication is not granted by consuming a challenge.
export async function consumePasskeyChallenge({env,origin,purpose,id,identity,transaction,now=Date.now()}){
 const context=passkeyContext(env,origin);
 if(!validId(id)||!["register","authenticate"].includes(purpose))throw fail("Invalid passkey challenge.");
 return transaction(async tx=>{
   const path="passkeyChallenges/"+id;
   const record=await tx.get(path);
   if(!record||record.purpose!==purpose||record.origin!==context.origin||record.rpId!==context.rpId||
      !validId(record.challenge)||!Number.isSafeInteger(record.expiresAt)||!Number.isSafeInteger(record.createdAt)||
      record.createdAt>now||record.expiresAt!==record.createdAt+PASSKEY_CHALLENGE_MS||record.expiresAt<=now||
      (purpose==="register"?(!validUid(identity?.uid)||record.uid!==identity.uid):record.uid!==null))
     throw fail("Invalid or expired passkey challenge.",400);
   tx.delete(path);
   return {challenge:record.challenge,expectedOrigin:context.origin,expectedRPID:context.rpId,requireUserVerification:true,uid:record.uid};
 });
}
