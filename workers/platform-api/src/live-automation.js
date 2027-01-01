import {LIVE_NOTICE_VERSION,LIVE_TEMPLATE_VERSION,liveAutomationConfig,validAddress,digest,hmac} from "./live-automation-mailers.js";
export const LIVE_AUTOMATION_CRON="*/5 * * * *";
const MIN=60000,HOUR=60*MIN,DAY=24*HOUR,LEASE=2*MIN,MAX_ATTEMPTS=3,JOB_BATCH=3,FANOUT_BATCH=10,AUTO_APPROVE_BATCH=2;
const SITE="https://speakoutmentalhealth.org",API="https://speakout-platform-api.speakout-platform-api.workers.dev";
const PATH={future:u=>"liveAutomationPreferences/"+u,event:(u,e)=>"liveAutomationEventConsents/"+e+"_"+u,job:k=>"liveAutomationJobs/"+k,campaign:e=>"liveAutomationCampaigns/"+e,member:u=>"liveMembers/"+u,registration:(u,e)=>"liveEvents/"+e+"/registrations/"+u,session:e=>"liveEvents/"+e,meeting:e=>"liveEvents/"+e+"/private/meeting",profile:u=>"users/"+u,token:t=>"liveAutomationTokens/"+t,suppression:h=>"liveAutomationSuppressions/"+h,metric:e=>"liveAutomationMetrics/"+(e||"membership"),daily:t=>"liveAutomationBudgets/day-"+new Date(t).toISOString().slice(0,10),monthly:t=>"liveAutomationBudgets/month-"+new Date(t).toISOString().slice(0,7)};
const failure=(message,status=400)=>Object.assign(Error(message),{status,liveAutomationError:true});
const normalized=x=>String(x||"").trim().toLowerCase();
const validUid=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const validEvent=x=>typeof x==="string"&&/^2027-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(Date.parse(x+"T00:00:00Z")).toISOString().slice(0,10)===x;
const ms=x=>typeof x==="number"?x:Date.parse(x||"");
const activeProfile=(p,email)=>!p||(["approved","pending"].includes(p.status)&&(!p.email||normalized(p.email)===email));
const verified=u=>validUid(u?.uid)&&u.emailVerified===true&&validAddress(normalized(u.email));
const versionOK=c=>c?.version===LIVE_NOTICE_VERSION&&typeof c.tokenId==="string"&&/^[a-f0-9]{32}$/.test(c.tokenId);
const realMeeting=m=>/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(m?.meetUrl||"");
const realWatch=e=>/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(e?.watchUrl||"");
const cleanTitle=e=>String(e?.title||"").replace(/[\r\n\u0000-\u001f]/g," ").trim().slice(0,180);
const eventValid=e=>e&&cleanTitle(e)&&Number.isFinite(ms(e.startAt))&&ms(e.endAt)===ms(e.startAt)+HOUR;
const regValid=(r,email)=>r?.adult===true&&normalized(r.email)===email&&Number.isFinite(ms(r.createdAt));
const actorAdmin=u=>verified(u)&&u.profile?.status==="approved"&&u.profile?.role==="super_admin"&&!u.supportMode&&!u.profile?.supportMode;
const noId=d=>d?Object.fromEntries(Object.entries(d).filter(([k])=>k!=="id")):{};
const tokenId=()=>crypto.randomUUID().replaceAll("-","");
const hex=x=>[...x].map(v=>v.toString(16).padStart(2,"0")).join("");
const tokenSignature=async(env,id)=>hex(await hmac(env.LIVE_UNSUBSCRIBE_SIGNING_KEY,"speakout-live-unsubscribe/"+id));
const tokenFor=async(env,id)=>id+"."+await tokenSignature(env,id);
const safeEqual=(a,b)=>{if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
const bucket=(doc,t)=>({count:Number(doc?.count||0),cost:Number(doc?.cost||0),updatedAt:t});
function terminal(job,state,reason,t,extra={}){
 return {uid:job.uid,eventId:job.eventId||"",kind:job.kind,eventStartAt:job.eventStartAt||0,consentGeneration:job.consentGeneration||"",attempts:job.attempts||0,state,reason,createdAt:job.createdAt,finishedAt:t,...(job.recipientHash?{recipientHash:job.recipientHash}:{}),...extra};
}
function scheduled(uid,eventId,kind,eventStart,consentGeneration,t,dueAt,expiresAt){
 return {uid,eventId:eventId||"",kind,eventStartAt:eventStart||0,consentGeneration:consentGeneration||"",createdAt:t,state:"pending",dueAt,expiresAt,attempts:0};
}
const jobId=j=>(j.eventId||"membership")+"_"+j.kind+"_"+j.uid;
const ownConsentPath=j=>["welcome","invite"].includes(j.kind)?PATH.future(j.uid):PATH.event(j.uid,j.eventId);
async function readPaths(tx,paths){
 const unique=[...new Set(paths.filter(Boolean))],values=tx.getMany?await tx.getMany(unique):await Promise.all(unique.map(p=>tx.get(p)));return Object.fromEntries(unique.map((p,i)=>[p,values[i]]));
}
async function ensureJobs(tx,jobs){
 const paths=jobs.map(j=>PATH.job(jobId(j))),old=await readPaths(tx,paths);
 for(let i=0;i<jobs.length;i++)if(!old[paths[i]])tx.set(paths[i],jobs[i]);
}
async function consentToken(tx,old,path,u,scope,eventId,t){
 if(versionOK(old))tx.delete(PATH.token(old.tokenId));
 const id=tokenId();
 tx.set(PATH.token(id),{uid:u,scope,eventId:eventId||"",consentPath:path,issuedAt:t,version:LIVE_NOTICE_VERSION});
 return id;
}
async function revokeConsent(tx,path,old){
 if(old?.tokenId&&/^[a-f0-9]{32}$/.test(old.tokenId))tx.delete(PATH.token(old.tokenId));
 if(old)tx.delete(path);
}
export async function unsubscribeLive({env,token,transaction}){
 // Invalid HMACs cause zero Firestore reads. Tokens are opaque and revoke only.
 if(typeof token!=="string"||!/^([a-f0-9]{32})\.([a-f0-9]{64})$/.test(token)||String(env.LIVE_UNSUBSCRIBE_SIGNING_KEY||"").length<32)return {ok:false};
 const [id,sig]=token.split(".");
 if(!safeEqual(sig,await tokenSignature(env,id)))return {ok:false};
 return transaction(async tx=>{
  const link=await tx.get(PATH.token(id));
  if(!link)return {ok:true}; // idempotent; no contact or account data returned.
  const expected=link.scope==="future"&&validUid(link.uid)?PATH.future(link.uid):link.scope==="event"&&validUid(link.uid)&&validEvent(link.eventId)?PATH.event(link.uid,link.eventId):"";
  if(expected!==link.consentPath||link.version!==LIVE_NOTICE_VERSION)throw failure("Unsubscribe request cannot be validated.",403);
  const c=await tx.get(expected);
  if(c?.tokenId===id)await revokeConsent(tx,expected,c);else tx.delete(PATH.token(id));
  return {ok:true};
 });
}
export async function liveAutomationRoute({env,action,user,data={},transaction,get,now=Date.now}){
 const config=liveAutomationConfig(env),t=now(),uid=user?.uid;
 if(!validUid(uid))throw failure("Authentication required.",401);
 const eid=data.eventId;
 if(action==="status"){
  // Disabled service performs no data reads; authenticated withdrawal remains separate.
  if(!config.enabled)return {enabled:false,marketing:false,whatsapp:false};
  const future=await get(PATH.future(uid)),m=await get(PATH.member(uid)),event=validEvent(eid)?await get(PATH.event(uid,eid)):null,reg=validEvent(eid)?await get(PATH.registration(uid,eid)):null,c=validEvent(eid)?await get(PATH.campaign(eid)):null;
  return {enabled:true,marketing:config.marketing,whatsapp:false,future:versionOK(future)&&m?.emailOptIn===true&&m.updatedAt===future.binding&&normalized(m.email)===future.email,event:versionOK(event)&&reg?.createdAt===event.binding,eventAvailable:c?.enabled===true};
 }
 if(action==="revoke-future"||action==="revoke-event"){
  const path=action==="revoke-future"?PATH.future(uid):validEvent(eid)?PATH.event(uid,eid):null;
  if(!path)throw failure("Choose a valid event.");
  return transaction(async tx=>{await revokeConsent(tx,path,await tx.get(path));return {ok:true,active:false};});
 }
 if(!config.enabled&&!["admin-disable","admin-status","admin-suppress"].includes(action))throw failure("Automatic invitations and reminders are not enabled.",503);
 if(action==="opt-future"){
  if(!verified(user)||data.consent!==true||data.version!==LIVE_NOTICE_VERSION)throw failure("Verified account and separate automatic email consent required.",403);
  if(!config.marketing)throw failure("Automatic future invitations are not enabled for this email transport.",503);
  return transaction(async tx=>{
   const path=PATH.future(uid),[m,p,old]=await Promise.all([tx.get(PATH.member(uid)),tx.get(PATH.profile(uid)),tx.get(path)]);
   const email=normalized(user.email);
   if(!activeProfile(p,email)||m?.adult!==true||m.consentVersion!=="live-invitations-v1"||m.emailOptIn!==true||normalized(m.email)!==email||typeof m.updatedAt!=="string")throw failure("Save active verified email membership before choosing automatic invitations.",409);
   if(versionOK(old)&&old.email===email&&old.binding===m.updatedAt)return {ok:true,active:true};
   const gen=await consentToken(tx,old,path,uid,"future","",t),c={uid,email,binding:m.updatedAt,version:LIVE_NOTICE_VERSION,tokenId:gen,consentedAt:t};
   // All reads before writes in the transaction: ensureJobs performs getMany;
   // transaction helper buffers writes, so no Firestore read-after-write RPC.
   await ensureJobs(tx,[scheduled(uid,"","welcome",0,gen,t,t,t+DAY)]);
   tx.set(path,c);return {ok:true,active:true};
  });
 }
 if(action==="opt-event"){
  if(!verified(user)||!validEvent(eid)||data.consent!==true||data.version!==LIVE_NOTICE_VERSION)throw failure("Verified account and separate event email consent required.",403);
  return transaction(async tx=>{
   const path=PATH.event(uid,eid),rows=await readPaths(tx,[path,PATH.registration(uid,eid),PATH.session(eid),PATH.campaign(eid),PATH.profile(uid)]);
   const email=normalized(user.email),r=rows[PATH.registration(uid,eid)],e=rows[PATH.session(eid)],c=rows[PATH.campaign(eid)],old=rows[path];
   if(!activeProfile(rows[PATH.profile(uid)],email)||!regValid(r,email)||!["requested","confirmed"].includes(r.status)||!eventValid(e)||!["open","closed"].includes(e.state)||ms(e.startAt)<=t||!c?.enabled)throw failure("Request a place in this active future event first.",409);
   if(c.eventStartAt&&c.eventStartAt!==ms(e.startAt))throw failure("Event time has changed. Wait for the host to review automation.",409);
   if(versionOK(old)&&old.email===email&&old.binding===r.createdAt)return {ok:true,active:true};
   const gen=await consentToken(tx,old,path,uid,"event",eid,t),start=ms(e.startAt),end=ms(e.endAt),cData={uid,eventId:eid,email,binding:r.createdAt,version:LIVE_NOTICE_VERSION,tokenId:gen,consentedAt:t};
   const jobs=[scheduled(uid,eid,"confirmation",start,gen,t,t,start),scheduled(uid,eid,"thank",start,gen,t,end,end+7*DAY)];
   if(t<start-23*HOUR)jobs.push(scheduled(uid,eid,"reminder24",start,gen,t,Math.max(t,start-24*HOUR),start-23*HOUR));
   if(t<start-50*MIN)jobs.push(scheduled(uid,eid,"reminder1",start,gen,t,Math.max(t,start-HOUR),start-50*MIN));
   if(r.certificateConsent===true)jobs.push(scheduled(uid,eid,"certificate",start,gen,t,end,end+14*DAY));
   await ensureJobs(tx,jobs);tx.set(path,cData);return {ok:true,active:true};
  });
 }
 if(action==="request-seat-auto"){
  if(!verified(user)||!validEvent(eid))throw failure("Verified account required.",403);
  // This route cannot register or approve another user's seat.
  return {approved:false,queued:true};
 }
 if(!actorAdmin(user))throw failure("Approved verified platform administrator required.",403);
 if(action==="admin-status"){
  if(!validEvent(eid))throw failure("Choose a valid event.");
  const c=await get(PATH.campaign(eid)),m=await get(PATH.metric(eid)),g=await get(PATH.metric("")),today=await get(PATH.daily(t)),month=await get(PATH.monthly(t));
  return {enabled:config.enabled,marketing:config.marketing,whatsapp:false,campaign:c?{enabled:c.enabled===true,phase:c.phase,autoApproval:c.autoApproval===true,capacity:c.capacity||0,confirmedSeats:c.confirmedSeats||0}:null,metrics:metricProjection(m),welcomeMetrics:metricProjection(g),todayAttempts:today?.count||0,monthAttempts:month?.count||0,monthReservedMicroUSD:month?.cost||0,dailyCap:config.daily,monthlyCap:config.monthly};
 }
 if(action==="admin-arm"){
  if(!validEvent(eid)||data.confirm!==true)throw failure("Confirm the selected campaign.");
  const auto=data.autoApproval===true,capacity=Number(data.capacity??0);
  if(auto&&(!Number.isInteger(capacity)||capacity<1||capacity>90))throw failure("Choose a safe room seat capacity from 1 to 90.");
  return transaction(async tx=>{
   const paths=[PATH.session(eid),PATH.meeting(eid),PATH.campaign(eid)],r=await readPaths(tx,paths),e=r[paths[0]],meeting=r[paths[1]],prior=r[paths[2]];
   if(prior?.enabled)return {ok:true,phase:prior.phase,autoApproval:prior.autoApproval===true};
   if(prior)throw failure("A stopped campaign cannot be rearmed automatically.",409);
   if(auto&&(e||prior))throw failure("Automatic seat approval must be armed before this event has ever been published. Existing events stay manual.",409);
   if(!auto&&(!eventValid(e)||e.state!=="open"||ms(e.startAt)<=t||(!realMeeting(meeting)&&!realWatch(e))))throw failure("Open a verified future event before enabling email automation.",409);
   tx.set(paths[2],{eventId:eid,enabled:true,phase:auto?"armed":"running",autoApproval:auto,capacity:auto?capacity:0,confirmedSeats:0,armedAt:t,eventStartAt:auto?0:ms(e.startAt),fanoutDone:!config.marketing,inviteCursor:"",dueAt:t});
   return {ok:true,phase:auto?"armed":"running",autoApproval:auto};
  });
 }
 if(action==="admin-disable"){
  if(!validEvent(eid)||data.confirm!==true)throw failure("Confirm stopping automation.");
  return transaction(async tx=>{const p=PATH.campaign(eid),c=await tx.get(p);if(c){const next=noId(c);delete next.dueAt;tx.set(p,{...next,enabled:false,phase:"disabled",autoApproval:false});}return {ok:true};});
 }
 if(action==="admin-suppress"){
  // Record only a verified bounce/complaint from a provider's own evidence.
  // No arbitrary recipient address is accepted; map an accepted job to its private hash.
  const key=data.jobId;if(typeof key!=="string"||!(/^(?:membership|2027-\d{2}-\d{2})_[a-z0-9]+_[A-Za-z0-9_-]{1,128}$/.test(key))||data.confirm!==true||!["bounce","complaint"].includes(data.reason))throw failure("Provide a verified provider bounce or complaint reference.");
  return transaction(async tx=>{
   const j=await tx.get(PATH.job(key));
   if(j?.state!=="accepted"||typeof data.providerMessageId!=="string"||data.providerMessageId!==j.providerMessageId||!/^[a-f0-9]{64}$/.test(j.recipientHash||""))throw failure("Provider reference not matched.",409);
   tx.set(PATH.suppression(j.recipientHash),{reason:data.reason,recordedAt:t,source:"verified_operator_provider_event"});return {ok:true};
  });
 }
 throw failure("Action not available.",404);
}
function metricProjection(m){return Object.fromEntries(["accepted","rejected","unknown","retryable","suppressed","blocked","expired"].map(k=>[k,Number.isSafeInteger(m?.[k])?m[k]:0]));}
function incrementMetric(tx,m,job,state,t){
 const next=metricProjection(m);if(Object.hasOwn(next,state))next[state]++;tx.set(PATH.metric(job.eventId),{...next,updatedAt:t});
}
export async function approveLiveSeat({transaction,eventId,uid,identity,now=Date.now}){
 if(!validEvent(eventId)||!validUid(uid)||!verified(identity)||identity.uid!==uid)return false;
 const t=now(),p=PATH.campaign(eventId),rp=PATH.registration(uid,eventId);
 return transaction(async tx=>{
  const rows=await readPaths(tx,[p,rp,PATH.session(eventId),PATH.meeting(eventId),PATH.profile(uid)]);
  const c=rows[p],r=rows[rp],e=rows[PATH.session(eventId)],meet=rows[PATH.meeting(eventId)],email=normalized(identity.email);
  if(!c?.enabled||!c.autoApproval||!eventValid(e)||e.state!=="open"||ms(e.startAt)<=t||!realMeeting(meet)||c.eventStartAt&&c.eventStartAt!==ms(e.startAt)||!regValid(r,email)||r.status!=="requested"||ms(r.createdAt)<c.armedAt||!activeProfile(rows[PATH.profile(uid)],email)||!Number.isInteger(c.capacity)||c.capacity<1||c.capacity>90||!Number.isInteger(c.confirmedSeats)||c.confirmedSeats<0||c.confirmedSeats>=c.capacity)return false;
  // Existing admin direct confirmations are denied by rules while this policy is armed.
  // Withdrawals/declines do not automatically refund this conservative seat counter.
  tx.patch(rp,{status:"confirmed"});tx.patch(p,{confirmedSeats:c.confirmedSeats+1,eventStartAt:ms(e.startAt)});return true;
 });
}

function jobPaths(j,t,hash){
 const paths=[ownConsentPath(j),PATH.profile(j.uid),PATH.job(jobId(j)),PATH.metric(j.eventId),PATH.daily(t),PATH.monthly(t),PATH.suppression(hash)];
 if(j.kind==="welcome"||j.kind==="invite")paths.push(PATH.member(j.uid));
 if(j.eventId)paths.push(PATH.session(j.eventId),PATH.campaign(j.eventId),PATH.registration(j.uid,j.eventId));
 return paths;
}
function eligibility(j,rows,t,config,identity){
 const c=rows[ownConsentPath(j)],e=rows[PATH.session(j.eventId)],r=rows[PATH.registration(j.uid,j.eventId)],camp=rows[PATH.campaign(j.eventId)];
 if(!versionOK(c)||c.tokenId!==j.consentGeneration||!verified(identity)||identity.uid!==j.uid||normalized(identity.email)!==c.email||!activeProfile(rows[PATH.profile(j.uid)],c.email))return "consent";
 if(["welcome","invite"].includes(j.kind)){
  const m=rows[PATH.member(j.uid)];
  if(!config.marketing||m?.adult!==true||m.emailOptIn!==true||m.updatedAt!==c.binding||normalized(m.email)!==c.email)return "consent";
  if(j.kind==="welcome")return "send";
 }else if(!regValid(r,c.email)||r.createdAt!==c.binding)return "consent";
 if(!camp?.enabled||!eventValid(e)||ms(e.startAt)!==j.eventStartAt||camp.eventStartAt&&camp.eventStartAt!==j.eventStartAt||!["open","closed","completed"].includes(e.state))return "event_changed";
 if(j.kind==="invite")return e.state==="open"&&ms(e.startAt)>t&&!r?"send":"not_eligible";
 if(["confirmation","reminder24","reminder1"].includes(j.kind)){
  if(t>=ms(e.startAt)||e.state==="completed"||["declined","cancelled","attended"].includes(r.status))return "not_eligible";
  return r.status==="confirmed"?"send":"defer";
 }
 if(!["thank","certificate"].includes(j.kind))return "not_eligible";
 if(e.state!=="completed"||t<ms(e.endAt)||r.status!=="attended")return "defer";
 if(j.kind==="certificate"){
  if(r.certificateConsent!==true)return "consent";
  if(!/^[a-f0-9]{32}$/.test(r.certificateCode||""))return "defer";
  const claim=rows["liveCertificateClaims/"+r.certificateCode],check=rows["liveCertificateChecks/"+r.certificateCode];
  if(!claim||claim.uid!==j.uid||claim.eventId!==j.eventId||!check?.active||check.eventId!==j.eventId)return "defer";
 }
 return "send";
}
async function expandedRows(getMany,j,t,hash){
 const paths=jobPaths(j,t,hash),rows=Object.fromEntries(paths.map((p)=>[p,null]));
 const vals=await getMany(paths);paths.forEach((p,i)=>rows[p]=vals[i]);
 const code=rows[PATH.registration(j.uid,j.eventId)]?.certificateCode;
 if(j.kind==="certificate"&&/^[a-f0-9]{32}$/.test(code||"")){
  const extra=["liveCertificateClaims/"+code,"liveCertificateChecks/"+code],values=await getMany(extra);
  extra.forEach((p,i)=>rows[p]=values[i]);
 }
 return rows;
}
export async function renderLiveEmail(env,j,rows){
 const c=rows[ownConsentPath(j)],e=rows[PATH.session(j.eventId)],eventLink=j.eventId?SITE+"/speakout-live.html?event="+j.eventId+"#event":SITE+"/speakout-live.html";
 const title=cleanTitle(e).replace(/https?:\/\/\S+/gi,"").trim(),date=e?new Date(ms(e.startAt)).toISOString().slice(0,16).replace("T"," ")+" UTC":"";
 const variants={
  welcome:["Welcome to SpeakOut Live","Thank you for choosing future SpeakOut Live email invitations. You can change this choice at any time."],
  invite:["You’re invited: "+title,"A new SpeakOut Live event is open. "+date+". Request your own seat on the event page."],
  confirmation:["Your SpeakOut Live seat is confirmed","Your seat is confirmed for "+title+". "+date+". Open the event page using the same verified account to join when available."],
  reminder24:["Tomorrow: "+title,"Your confirmed SpeakOut Live event is approaching. "+date+"."],
  reminder1:["Starting in one hour: "+title,"Your confirmed SpeakOut Live event is approaching. "+date+"."],
  thank:["Thank you for joining SpeakOut Live","Thank you for attending. To receive invitations to future events, choose the separate membership preference on SpeakOut Live."],
  certificate:["Your SpeakOut Live attendance certificate is ready","Your issued attendance certificate can be viewed from your signed-in webinar session."]
 };
 const [subject,body]=variants[j.kind],token=await tokenFor(env,c.tokenId);
 return {recipient:c.email,subject,text:body+"\n\n"+eventLink+"\n\nManage your email preference or unsubscribe: "+SITE+"/live-unsubscribe.html#"+token,category:["welcome","invite"].includes(j.kind)?"marketing":"transactional",kind:j.kind,unsubscribeURL:API+"/v1/live-automation/unsubscribe?t="+token};
}
async function finishJob(transaction,j,claim,result,t){
 return transaction(async tx=>{
  const p=PATH.job(jobId(j)),rows=await readPaths(tx,[p,PATH.metric(j.eventId)]),latest=rows[p];
  if(latest?.state!=="sending"||latest.claim!==claim)return;
  let state=result.state;
  if(state==="retryable"&&(latest.attempts>=MAX_ATTEMPTS||t+15*MIN>=latest.expiresAt))state="rejected";
  if(state==="retryable")tx.set(p,{...noId(latest),state,dueAt:t+15*MIN,claim:""});else tx.set(p,terminal(latest,state,result.reason||state,t,state==="accepted"?{providerMessageId:result.id}:{}));
  incrementMetric(tx,rows[PATH.metric(j.eventId)],j,state,t);
 });
}
async function processJob(deps,j,config){
 const {env,get,readMany,transaction,lookupAuth,send,now}=deps,t=now();
 if(!validUid(j.uid)||(j.eventId&&!validEvent(j.eventId))||j.id!==jobId(j))return;
 const path=PATH.job(j.id),c=await get(ownConsentPath(j));
 // No address or provider errors in logs. Use private keyed hash, not plain email.
 const hash=versionOK(c)&&validAddress(c.email)?hex(await hmac(env.LIVE_UNSUBSCRIBE_SIGNING_KEY,"recipient/"+c.email)):"invalid";
 const identity=versionOK(c)&&j.state!=="sending"&&j.expiresAt>t?await lookupAuth(j.uid):null;
 const claim=crypto.randomUUID();
 const decision=await transaction(async tx=>{
  const rows=await expandedRows(tx.getMany,j,t,hash),latest=rows[path],metric=rows[PATH.metric(j.eventId)];
  if(!latest||latest.dueAt>t||!["pending","retryable","sending"].includes(latest.state))return false;
  const close=(state,reason)=>{tx.set(path,terminal(latest,state,reason,t));incrementMetric(tx,metric,j,state,t);return false;};
  if(latest.state==="sending")return close("unknown","lease_expired_never_resend");
  if(latest.expiresAt<=t)return close("expired","window_closed");
  const eligible=eligibility(latest,rows,t,config,identity);
  if(eligible==="defer"){tx.patch(path,{dueAt:Math.min(latest.expiresAt,t+(["thank","certificate"].includes(j.kind)?6*HOUR:10*MIN))});return false;}
  if(eligible!=="send"||rows[PATH.suppression(hash)])return close("suppressed",eligible==="send"?"provider_suppression":eligible);
  const day=bucket(rows[PATH.daily(t)],t),month=bucket(rows[PATH.monthly(t)],t);
  if(day.count>=config.daily||month.count>=config.monthly||month.cost+config.unit>config.budget){
   const next=day.count>=config.daily?Math.floor(t/DAY)*DAY+DAY:t+DAY;
   if(next>=latest.expiresAt)return close("blocked","budget_or_rate_cap");
   tx.patch(path,{dueAt:next});return false;
  }
  day.count++;month.count++;day.cost+=config.unit;month.cost+=config.unit;
  tx.set(PATH.daily(t),day);tx.set(PATH.monthly(t),month);
  tx.set(path,{...noId(latest),state:"sending",claim,dueAt:t+LEASE,attempts:latest.attempts+1,recipientHash:hash});
  return true;
 });
 if(!decision)return;
 try{
  const fresh=await expandedRows(readMany,j,now(),hash),latest=fresh[path];
  if(latest?.claim!==claim||latest.expiresAt<=now()||eligibility(latest,fresh,now(),config,identity)!=="send"||fresh[PATH.suppression(hash)]){
   await finishJob(transaction,j,claim,{state:"suppressed",reason:"fresh_consent_or_event_check"},now());return;
  }
  const message=await renderLiveEmail(env,j,fresh);
  const result=await send(message);await finishJob(transaction,j,claim,result,now());
 }catch{await finishJob(transaction,j,claim,{state:"unknown",reason:"ambiguous_send_or_interruption"},now());}
}
async function processCampaign(deps,c,config){
 const {get,transaction,listPreferences,requestedRegistrations,lookupAuth,now}=deps,t=now(),eid=c.eventId;
 if(!validEvent(eid)||c.id!==eid)return;
 const ep=PATH.session(eid),cp=PATH.campaign(eid),e=await get(ep),meeting=await get(PATH.meeting(eid));
 if(!eventValid(e)||(!realMeeting(meeting)&&!realWatch(e))||e.state!=="open"||ms(e.startAt)<=t||c.eventStartAt&&c.eventStartAt!==ms(e.startAt)){
  await transaction(async tx=>{const latest=await tx.get(cp);if(!latest?.enabled)return;
   if(latest.phase==="armed"&&!e&&t<latest.armedAt+7*DAY){tx.patch(cp,{dueAt:t+15*MIN});return;}
   const next=noId(latest);delete next.dueAt;tx.set(cp,{...next,phase:"closed",autoApproval:false});});return;
 }
 // Bounded pages, checkpointed atomically. No historical event roster is a mailing source.
 if(config.marketing&&!c.fanoutDone){
  const page=await listPreferences(c.inviteCursor||"",FANOUT_BATCH),jobs=page.documents.filter(p=>validUid(p.id)&&p.uid===p.id&&versionOK(p)).map(p=>scheduled(p.uid,eid,"invite",ms(e.startAt),p.tokenId,t,t,ms(e.startAt)));
  await transaction(async tx=>{const rows=await readPaths(tx,[cp,ep]),latest=rows[cp],actual=rows[ep];if(!latest?.enabled||latest.inviteCursor!==c.inviteCursor||actual?.state!=="open"||ms(actual.startAt)!==ms(e.startAt))return;await ensureJobs(tx,jobs);tx.patch(cp,{inviteCursor:page.nextCursor||"",fanoutDone:!page.nextCursor,eventStartAt:ms(e.startAt),phase:"running",dueAt:t+5*MIN});});
 }else await transaction(async tx=>{const latest=await tx.get(cp);if(latest?.enabled)tx.patch(cp,{eventStartAt:ms(e.startAt),phase:"running",dueAt:t+5*MIN});});
 if(c.autoApproval){
  const page=await requestedRegistrations(eid,c.seatCursor||"",AUTO_APPROVE_BATCH);
  for(const r of page.documents)if(r.status==="requested"&&validUid(r.id))await approveLiveSeat({transaction,eventId:eid,uid:r.id,identity:await lookupAuth(r.id),now});
  await transaction(async tx=>{const latest=await tx.get(cp);if(latest?.enabled&&latest.autoApproval)tx.patch(cp,{seatCursor:page.nextCursor||""});});
 }
}
export async function runLiveAutomationCycle(deps){
 const config=liveAutomationConfig(deps.env);if(!config.enabled)return {enabled:false};
 const t=deps.now(),campaigns=await deps.dueCampaigns(t,1),jobs=await deps.dueJobs(t,JOB_BATCH);
 // Limit Worker reads/calls on Spark; serialize, and stop at the first provider/database failure.
 for(const c of campaigns)await processCampaign(deps,c,config);
 for(const j of jobs)await processJob(deps,j,config);
 return {enabled:true,campaigns:campaigns.length,jobs:jobs.length};
}
