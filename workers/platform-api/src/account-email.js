// One event per account lifecycle stage. No polling or collection scans.
const HOUR=3600000, RETRY_WINDOW=23*HOUR, COOLDOWN=300000, LEASE=30000;
const email=value=>String(value||"").trim().toLowerCase();
const validEmail=value=>value.length<=254&&/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/u.test(value);
const roles={
 student:"Explore your e-library, courses, scholarship opportunities, CBT practice and student support.",
 teacher:"Open your teacher dashboard to explore learning resources and school tools.",
 parent:"Open your parent dashboard to review learning resources and request approved child links.",
 volunteer:"Open your Volunteer Hub for onboarding, requirements and next steps.",
 school:"Open your school dashboard to manage approved school services.",
 school_admin:"Open your school dashboard to manage members and school services.",
 contributor:"Open your contributor workspace and review the content submission requirements.",
 ambassador:"Open your ambassador dashboard to explore your next steps."
};
export function accountEmailMessage(profile,kind){
 const name=String(profile.firstName||"").replace(/[\r\n]/g," ").trim().slice(0,80);
 const greeting=name?"Dear "+name+",":"Hello,";
 const footer="\n\nThe SpeakOut Team\nListen • Support • Empower\nhttps://speakoutmentalhealth.org";
 if(kind==="pending")return {
  subject:"SpeakOut — Your registration has been received",
  text:greeting+"\n\nThank you for registering with SpeakOut Mental Health Outreach. Your registration has been received and is awaiting approval. "+(profile.status==="pending_school_approval"?"Your school must verify your details. ":"")+"There is no need to register again. Check your account status by signing in. You will receive an approval notification when your account is approved, subject to email availability.\n\nhttps://speakoutmentalhealth.org/auth.html"+footer
 };
 return {subject:"Welcome to SpeakOut — Your account has been approved!",
 text:greeting+"\n\nCongratulations! Your SpeakOut account has been approved. Sign in using your existing account. "+(roles[profile.role]||"Explore the services available to your account.")+" Some services have separate eligibility and access requirements.\n\nGet started: https://speakoutmentalhealth.org/auth.html"+footer};
}
// A committed profile and authenticated identity or authorized reviewer are required.
export async function notifyAccount({uid,kind,identityEmail="",authorize,confirmLegacy=false,transaction,send,enabled,now=Date.now,uuid=()=>crypto.randomUUID()}){
 if(!["pending","approved"].includes(kind))throw Object.assign(Error("Invalid notification type."),{status:400});
 const path="accountEmailEvents/"+uid;
 const claim=await transaction(async tx=>{
  const profile=await tx.get("users/"+uid);
  if(!profile)throw Object.assign(Error("Account not found."),{status:404});
  authorize(profile);
  const eligible=kind==="approved"?profile.status==="approved":["pending","pending_school_approval"].includes(profile.status);
  if(!eligible)return {status:"not_applicable"};
  if(!enabled)return {status:"disabled"};
  const ledger=await tx.get(path)||{};
  const address=email(profile.email);
  if(!validEmail(address))return {status:"invalid_recipient"};
  const verified=email(identityEmail);
  if(verified&&verified!==address)return {status:"recipient_mismatch"};
  // A new registration binds to the authenticated Firebase identity, not arbitrary browser input.
  // Historical accounts without a binding require explicit central-admin confirmation.
  if(ledger.recipient&&ledger.recipient!==address)return {status:"recipient_mismatch"};
  if(!ledger.recipient&&!verified&&!confirmLegacy)return {status:"recipient_unconfirmed"};
  const old=ledger[kind]||{},t=now();
  if(old.status==="accepted")return {status:"accepted",alreadyAccepted:true};
  if(old.status==="sending"&&old.leaseUntil>t)return {status:"in_progress"};
  if(old.retryAfter>t)return {status:"retry_later"};
  const uncertain=old.status==="sending"||old.uncertain===true;
  if(uncertain&&t-Number(old.startedAt)>=RETRY_WINDOW)return {status:"review_required"};
  const reuse=old.key&&t-Number(old.startedAt)<RETRY_WINDOW;
  const record={
   status:"sending",key:reuse?old.key:uuid(),startedAt:reuse?old.startedAt:t,
   leaseUntil:t+LEASE,retryAfter:0,attempts:Number(old.attempts||0)+1,
   // Keep identical content for provider idempotent retries.
   message:reuse?old.message:accountEmailMessage(profile,kind),
   uncertain:true,priorUncertain:uncertain
  };
  tx.set(path,{...ledger,recipient:address,[kind]:record});
  return {status:"claimed",recipient:address,record};
 });
 if(claim.status!=="claimed")return claim;
 let outcome;
 try{outcome=await send({recipient:claim.recipient,...claim.record.message,key:"speakout-account/"+uid+"/"+kind+"/"+claim.record.key});}
 catch{outcome={status:"unknown"};}
 const result=await transaction(async tx=>{
  const ledger=await tx.get(path);
  const current=ledger?.[kind];
  if(!current||current.key!==claim.record.key||current.attempts!==claim.record.attempts)return {status:"in_progress"};
  const t=now();
  const accepted=outcome.status==="accepted"&&Boolean(outcome.id);
  const state=accepted?"accepted":outcome.status==="rejected"?"failed":"unknown";
  // Known provider rejection is retryable; an uncertain outcome must keep its original key.
  const next=accepted?{status:"accepted",providerMessageId:String(outcome.id),acceptedAt:new Date(t).toISOString(),attempts:current.attempts}:
   {...current,status:state,leaseUntil:0,retryAfter:t+COOLDOWN,uncertain:current.priorUncertain||state==="unknown"};
  tx.set(path,{...ledger,[kind]:next});
  return {status:state};
 });
 return result;
}
export async function sendAccountEmail(env,{recipient,subject,text,key},fetcher=fetch){
 if(!env.RESEND_API_KEY||!env.RESEND_FROM_EMAIL)return {status:"rejected"};
 const response=await fetcher("https://api.resend.com/emails",{
  method:"POST",headers:{authorization:"Bearer "+env.RESEND_API_KEY,"content-type":"application/json","Idempotency-Key":key},
  body:JSON.stringify({from:env.RESEND_FROM_EMAIL.replace(/^.*?</,"SpeakOut <"),to:[recipient],subject,text}),
  signal:AbortSignal.timeout(10000)
 });
 const result=await response.json().catch(()=>({}));
 if(response.ok&&typeof result.id==="string"&&result.id)return {status:"accepted",id:result.id};
 return {status:response.status>=400&&response.status<500&&response.status!==408&&response.status!==409?"rejected":"unknown"};
}
