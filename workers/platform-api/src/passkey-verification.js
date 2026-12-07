// Inactive orchestration: only a trusted server adapter may supply the verifier,
// Firebase account lookup and custom-token issuer. Never expose these helpers
// until the verifier is pinned, audited and tested in the deployed Worker.
import {passkeyContext,requirePasskeyEnrollment,consumePasskeyChallenge} from "./passkey-foundation.js";

const denied=()=>Object.assign(new Error("Passkey verification failed."),{status:401});
const roles=new Set(["student","parent","teacher","volunteer","ambassador","contributor"]);
const b64=(value,max=2048)=>typeof value==="string"&&value.length>0&&value.length<=max&&/^[A-Za-z0-9_-]+$/.test(value);
const uidValid=uid=>typeof uid==="string"&&uid.length>0&&uid.length<=128&&!uid.includes("/")&&uid!=="."&&uid!=="..";
const counterValid=n=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff;
function encode(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function decode(value,max=8192){
 if(!b64(value,max))throw denied();
 try{
  const bytes=Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=")),x=>x.charCodeAt(0));
  if(encode(bytes)!==value)throw denied();
  return bytes;
 }catch{throw denied()}
}
async function digest(value){return encode(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))))}
export async function passkeyUserHandle(env,uid){
 if(!uidValid(uid))throw denied();
 return digest("speakout-passkey-user-v1:"+env.FIREBASE_PROJECT_ID+":"+uid);
}
async function credentialPath(rpId,id){decode(id,2048);return "passkeyCredentials/"+await digest(rpId+":"+id)}
function approved(profile,uid){
 if(!uidValid(uid)||profile?.status!=="approved"||profile.uid&&profile.uid!==uid||!roles.has(profile.role))throw denied();
}
function accountAllowed(account,uid,authTime,now){
 // The server adapter must perform an authoritative Auth lookup, not use
 // client claims or cached profile data. Password resets invalidate old keys.
 if(account?.uid!==uid||account.disabled!==false||!Number.isSafeInteger(account.validSince)||
    account.validSince<0||account.validSince>authTime||authTime>Math.floor(now/1000))throw denied();
}
function boundedResponse(response){
 if(!response||response.type!=="public-key"||!b64(response.id)||response.rawId!==response.id||
    !response.response||typeof response.response!=="object")throw denied();
 if(JSON.stringify(response).length>32768)throw denied();
 decode(response.id);
}
function transportsOf(values){
 return Array.isArray(values)?[...new Set(values.filter(x=>["usb","nfc","ble","internal","hybrid","smart-card"].includes(x)))].slice(0,6):[];
}
function backupInfo(info){
 if(!["singleDevice","multiDevice"].includes(info.credentialDeviceType)||typeof info.credentialBackedUp!=="boolean"||
    (info.credentialDeviceType==="singleDevice"&&info.credentialBackedUp))throw denied();
 return {deviceType:info.credentialDeviceType,backedUp:info.credentialBackedUp};
}
export async function finishPasskeyRegistration({env,origin,id,identity,response,transaction,verifier,lookupAccount,now=Date.now()}){
 const {rpId}=passkeyContext(env,origin);
 const uid=identity?.uid;
 if(!uidValid(uid))throw denied();
 const profile=await transaction(tx=>tx.get("users/"+uid));
 requirePasskeyEnrollment(identity,profile,now);approved(profile,uid);
 accountAllowed(await lookupAccount(uid),uid,identity.authTime,now);
 const challenge=await consumePasskeyChallenge({env,origin,id,purpose:"register",identity,transaction,now});
 boundedResponse(response);
 decode(response.response.clientDataJSON,8192);decode(response.response.attestationObject,24576);
 const verification=await verifier.verifyRegistrationResponse({
  response,expectedChallenge:challenge.challenge,expectedOrigin:challenge.expectedOrigin,
  expectedRPID:challenge.expectedRPID,requireUserVerification:true,requireUserPresence:true
 });
 const info=verification?.registrationInfo,credential=info?.credential;
 if(verification?.verified!==true||!credential||credential.id!==response.id||
    !(credential.publicKey instanceof Uint8Array)||!credential.publicKey.length||credential.publicKey.length>4096||
    !counterValid(credential.counter))throw denied();
 const backup=backupInfo(info),userHandle=await passkeyUserHandle(env,uid),path=await credentialPath(rpId,credential.id);
 const record={uid,rpId,credentialId:credential.id,publicKey:encode(credential.publicKey),
  counter:credential.counter,transports:transportsOf(credential.transports),userHandle,...backup,
  enrolledAuthTime:identity.authTime,createdAt:now,revoked:false,revision:crypto.randomUUID()};
 accountAllowed(await lookupAccount(uid),uid,identity.authTime,now);
 await transaction(async tx=>{
  approved(await tx.get("users/"+uid),uid);
  if(await tx.get(path))throw denied(); // global uniqueness within RP, even revoked
  tx.set(path,record);
 });
 return {credentialId:record.credentialId,createdAt:now};
}
export async function finishPasskeyAuthentication({env,origin,id,response,transaction,verifier,lookupAccount,issueToken,now=Date.now()}){
 const {rpId}=passkeyContext(env,origin);
 const challenge=await consumePasskeyChallenge({env,origin,id,purpose:"authenticate",transaction,now});
 boundedResponse(response);
 for(const key of ["clientDataJSON","authenticatorData","signature"])decode(response.response[key],8192);
 const path=await credentialPath(rpId,response.id);
 const record=await transaction(tx=>tx.get(path));
 if(!record||record.revoked!==false||record.rpId!==rpId||record.credentialId!==response.id||
    !uidValid(record.uid)||!counterValid(record.counter)||typeof record.revision!=="string"||
    !Number.isSafeInteger(record.enrolledAuthTime))throw denied();
 const uid=record.uid;
 const handle=await passkeyUserHandle(env,uid);
 // Discoverable passkeys must return the opaque, server-derived user handle.
 if(record.userHandle!==handle||response.response.userHandle!==handle)throw denied();
 approved(await transaction(tx=>tx.get("users/"+uid)),uid);
 accountAllowed(await lookupAccount(uid),uid,record.enrolledAuthTime,now);
 const result=await verifier.verifyAuthenticationResponse({
  response,expectedChallenge:challenge.challenge,expectedOrigin:challenge.expectedOrigin,
  expectedRPID:challenge.expectedRPID,requireUserVerification:true,
  credential:{id:record.credentialId,publicKey:decode(record.publicKey,8192),counter:record.counter,transports:transportsOf(record.transports)}
 });
 const info=result?.authenticationInfo;
 if(result?.verified!==true||!info||info.credentialID!==record.credentialId||
    !counterValid(info.newCounter)||(record.counter!==0||info.newCounter!==0)&&info.newCounter<=record.counter)throw denied();
 const backup=backupInfo(info);
 if(backup.deviceType!==record.deviceType)throw denied();
 accountAllowed(await lookupAccount(uid),uid,record.enrolledAuthTime,now);
 // A concurrently revoked/updated credential cannot be used to complete this
 // assertion. Counter-zero authenticators still use a changed revision.
 await transaction(async tx=>{
  const current=await tx.get(path);
  approved(await tx.get("users/"+uid),uid);
  if(!current||current.revoked!==false||current.uid!==uid||current.revision!==record.revision||
     current.counter!==record.counter||current.publicKey!==record.publicKey)throw denied();
  tx.patch(path,{counter:info.newCounter,backedUp:backup.backedUp,lastUsedAt:now,revision:crypto.randomUUID()});
 });
 // Auth state must still be valid before token minting. The route must not
 // return a token if any preceding verification or transaction failed.
 accountAllowed(await lookupAccount(uid),uid,record.enrolledAuthTime,now);
 approved(await transaction(tx=>tx.get("users/"+uid)),uid);
 const current=await transaction(tx=>tx.get(path));
 if(!current||current.revoked!==false||current.uid!==uid)throw denied();
 return {customToken:await issueToken(uid)};
}
export async function revokePasskey({env,origin,identity,credentialId,transaction,lookupAccount,now=Date.now()}){
 const {rpId}=passkeyContext(env,origin),uid=identity?.uid;
 if(!uidValid(uid))throw denied();
 const path=await credentialPath(rpId,credentialId);
 accountAllowed(await lookupAccount(uid),uid,identity.authTime,now);
 await transaction(async tx=>{
  const profile=await tx.get("users/"+uid),record=await tx.get(path);
  requirePasskeyEnrollment(identity,profile,now);approved(profile,uid);
  if(!record||record.uid!==uid||record.rpId!==rpId)throw denied();
  if(record.revoked!==true)tx.patch(path,{revoked:true,revokedAt:now,revision:crypto.randomUUID()});
 });
 return {revoked:true};
}
