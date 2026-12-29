// Central operational approval alerts. This is not a clinical/safeguarding emergency channel.
// Queries are allowlisted, identifier-only and bounded. A digest never contains names, IDs,
// counts, category labels, evidence, contact details, payment amounts or approval actions.
const HOUR=3600000, DAY=24*HOUR, LEASE=45000, RETRY_WINDOW=23*HOUR;
export const APPROVAL_ALERT_CHECK_CRON="0 * * * *";
export const APPROVAL_ALERT_SAMPLE=10;
export const APPROVAL_ALERT_SUMMARY_TTL=30*60*1000;
const RECIPIENT_CAP=2, DIGEST_INTERVAL=6*HOUR, REMINDER_INTERVAL=DAY, MAX_ATTEMPTS=4;
const REGISTRY="adminApprovalAlertRecipients/registry";
const SUMMARY_CACHE="adminApprovalAlertRecipients/queueSummary";
export const APPROVAL_ALERT_CACHE_VERSION=2;
const preferencePath=uid=>"adminApprovalAlertPreferences/"+uid;
const validUid=uid=>typeof uid==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(uid);
const normalizeEmail=value=>String(value||"").trim().toLowerCase();
const validEmail=email=>email.length<=254&&/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/u.test(email);
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status,approvalAlertError:true});};
const central=profile=>profile?.role==="super_admin"&&profile.status==="approved"&&!profile.supportMode&&(!profile.actualRole||profile.actualRole==="super_admin");
const queue=(key,label,href,collection,field,states)=>Object.freeze({key,label,href,collection,field,states:Object.freeze(states)});

// The statuses correspond to existing, centrally authorized review controls.
// Pending school membership remains with the school's approved reviewers.
// Immutable forum reports, editorial sign-off and clinical/pilot queues are deliberately
// not counted as actionable central approvals; those have separate review requirements.
export const APPROVAL_ALERT_QUEUES=Object.freeze([
 queue("accounts","Account applications","admin-users.html","users","status",["pending"]),
 queue("schools","School applications","admin-schools.html","schools","status",["pending","pending_school_approval"]),
 queue("contributors","Contributor applications","admin-contributors.html","contributorApplications","status",["pending"]),
 queue("payments","Payment review","admin-payments.html","payments","status",["pending"]),
 queue("books","Book submissions","admin-book-submissions.html","bookSubmissions","status",["pending"]),
 queue("library-content","Library content","admin-content-review.html","books","status",["pending"]),
 queue("course-content","Course content","admin-content-review.html","courses","status",["pending"]),
 queue("external-learning","External learning evidence","admin-external-certificates.html","externalLearningRecords","status",["pending_review","pending","submitted"]),
 queue("credentials","External credentials","admin-credentials.html","externalCredentials","status",["pending_review","pending","submitted"]),
 queue("volunteer-intake","Volunteer review","admin-volunteers.html","volunteerApplications","reviewStage",["intake_received","assessment_review","safeguarding_review"]),
 queue("volunteer-credential","Volunteer credential claims","admin-volunteers.html","volunteerCredentialClaims","reviewStatus",["pending"]),
 queue("volunteer-allocation","Volunteer allocation proposals","admin-volunteers.html","volunteerAllocationDrafts","status",["pending"]),
 queue("student-events","Student event applications","admin-student-volunteering.html","studentVolunteerApplications","status",["pending"]),
 queue("programme-reports","Submitted programme reports","programme-weekly-reports.html","programmeWeeklyReports","status",["submitted"]),
 queue("forum-topics","Forum topic moderation","admin-forum-review.html","forumTopics","moderationStatus",["pending"]),
 queue("forum-replies","Forum reply moderation","admin-forum-review.html","forumReplies","moderationStatus",["pending"]),
 queue("outreach","Outreach requests","admin-on-the-move.html","onTheMoveApplications","status",["new","under_review"]),
 queue("sponsors","New sponsor enquiries","admin-on-the-move.html","onTheMoveSponsorEnquiries","status",["new"]),
 queue("tv-curation","TV curator proposals","admin-tv-curator.html","tvCuratorCandidates","status",["pending"]),
 queue("kiddies-drafts","Kiddies TV drafts for human review","admin-kiddies-tv.html","kiddiesTvVideos","status",["draft"])
]);

export function requireApprovalAlertActor(user){
 if(!validUid(user?.uid)||!central(user.profile)||user.supportMode||user.profile.actualRole&&user.profile.actualRole!=="super_admin")
  fail("Approved central super-admin access is required. Exit school support mode first.",403);
}
export function approvalAlertEmailAvailable(env){
 // Existing provider only. The independent flag defaults off until the owner confirms
 // verified sender, current allowance/cost and operational acceptance. Never send in staging.
 return env.FIREBASE_PROJECT_ID==="speaakout-portal"&&env.APPROVAL_ALERT_EMAIL_ENABLED==="true"&&
   env.ACCOUNT_EMAIL_ENABLED==="true"&&Boolean(env.RESEND_API_KEY&&env.RESEND_FROM_EMAIL);
}
function verifiedRecipient(user,profile=user.profile){
 const address=normalizeEmail(user.email);
 return user.emailVerified===true&&validEmail(address)&&address===normalizeEmail(profile?.email)?address:"";
}
function currentRecipient(p,profile,now){
 return p?.enabled===true&&Number.isFinite(p.verifiedAt)&&p.verifiedAt>0&&p.verifiedAt<=now&&
   Number.isFinite(p.expiresAt)&&p.expiresAt>now&&p.expiresAt<=p.verifiedAt+90*DAY&&central(profile)&&
   validEmail(normalizeEmail(p.recipient))&&typeof p.recipient==="string"&&p.recipient===normalizeEmail(profile.email);
}
function onlySlots(doc,now){
 const slots=Array.isArray(doc?.slots)?doc.slots:[];
 return [...new Map(slots.filter(slot=>validUid(slot?.uid)&&Number.isFinite(slot.expiresAt)&&slot.expiresAt>now)
  .map(slot=>[slot.uid,slot])).values()].slice(0,RECIPIENT_CAP);
}
const iso=value=>Number.isFinite(value)&&value>0?new Date(value).toISOString():null;
function publicPreference(preference,user,available,now){
 return {emailAvailable:available,emailEligible:Boolean(verifiedRecipient(user)),
   enabled:currentRecipient(preference,user.profile,now),
   expiresAt:iso(preference?.expiresAt),
   deliveryStatus:preference?.delivery?.state||"not_sent",
   lastAcceptedAt:iso(preference?.delivery?.lastAcceptedAt),
   // No recipient email or other account identifiers are exposed.
   deliveryCadence:"Hourly check; at most one regular digest per six hours, with a daily outstanding reminder."};
}

/** Projection only, never request the actual review contents. Limit +1 detects saturation. */
export function approvalAlertQuery(q){
 if(!APPROVAL_ALERT_QUEUES.includes(q))fail("Unknown approval queue.");
 const vals=q.states.map(stringValue=>({stringValue}));
 return {select:{fields:[{fieldPath:"__name__"}]},from:[{collectionId:q.collection}],
  where:{fieldFilter:{field:{fieldPath:q.field},op:vals.length===1?"EQUAL":"IN",value:vals.length===1?vals[0]:{arrayValue:{values:vals}}}},
  orderBy:[{field:{fieldPath:"__name__"},direction:"ASCENDING"}],limit:APPROVAL_ALERT_SAMPLE+1};
}
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),byte=>byte.toString(16).padStart(2,"0")).join("");

/** A bounded concurrency group prevents a dashboard load from flooding Firestore.
 * Missing/failed queues are carried as unavailable. Never display a false all-clear. */
export async function readApprovalAlertSnapshot({query,now=Date.now,digest=hash}){
 const rows=[];
 let capacityBlocked=false;
 for(let offset=0;offset<APPROVAL_ALERT_QUEUES.length;offset+=4){
  const batch=await Promise.all(APPROVAL_ALERT_QUEUES.slice(offset,offset+4).map(async q=>{
   if(capacityBlocked)return {key:q.key,unavailable:true};
   try{
    const names=await query(approvalAlertQuery(q));
    if(!Array.isArray(names)||names.some(name=>typeof name!=="string"||!name))throw Error("Invalid queue response.");
    const unique=[...new Set(names)].sort();
    const atLeast=unique.length>APPROVAL_ALERT_SAMPLE;
    return {key:q.key,count:Math.min(APPROVAL_ALERT_SAMPLE,unique.length),atLeast,
     fingerprints:digest?await Promise.all(unique.slice(0,APPROVAL_ALERT_SAMPLE).map(name=>digest(q.key+"\u0000"+name))):[]};
   }catch(error){
    if(error?.firestoreStatus==="RESOURCE_EXHAUSTED"||error?.providerFailure?.status==="RESOURCE_EXHAUSTED")capacityBlocked=true;
    return {key:q.key,unavailable:true};
   }
  }));
  rows.push(...batch);
 }
 return {checkedAt:now(),rows};
}
function publicSnapshot(snapshot){
 const byKey=new Map(snapshot.rows.map(row=>[row.key,row]));
 const queues=APPROVAL_ALERT_QUEUES.map(({key,label,href})=>{
  const row=byKey.get(key);
  return {key,label,href,count:row?.unavailable||!row?null:row.count,atLeast:Boolean(row?.atLeast)};
 });
 return {checkedAt:iso(snapshot.checkedAt),queues,pending:queues.some(q=>q.count>0),
  incomplete:queues.some(q=>q.count===null),lowerBound:queues.reduce((n,q)=>n+(q.count||0),0),
  capped:queues.some(q=>q.atLeast)};
}
// One private shared reservation per interval across all browser sessions and Worker
// isolates. A failed/crashed scan cannot cause an immediate retry storm. Counts only;
// request names and fingerprints never enter the dashboard cache.
function cachedSummary(doc,t){
 if(doc?.version!==APPROVAL_ALERT_CACHE_VERSION||!Number.isFinite(doc.reservedAt)||doc.reservedAt>t||t-doc.reservedAt>=APPROVAL_ALERT_SUMMARY_TTL)return null;
 const rows=APPROVAL_ALERT_QUEUES.map(({key})=>{
  const row=doc.counts?.[key];
  if(!row||!Number.isSafeInteger(row.count)||row.count<0||row.count>APPROVAL_ALERT_SAMPLE)return {key,unavailable:true};
  return {key,count:row.count,atLeast:row.atLeast===true};
 });
 return {...publicSnapshot({checkedAt:doc.checkedAt,rows}),cached:true,
  refreshInProgress:doc.state==="scanning"&&t-doc.reservedAt<90000,
  nextCheckAt:iso(doc.reservedAt+APPROVAL_ALERT_SUMMARY_TTL)};
}
export async function readBoundedApprovalSummary({get,transaction,query,now=Date.now,uuid=()=>crypto.randomUUID()}){
 const cached=cachedSummary(await get(SUMMARY_CACHE),now());
 if(cached)return cached;
 const lease=uuid();
 const reservation=await transaction(async tx=>{
  const t=now(),existing=cachedSummary(await tx.get(SUMMARY_CACHE),t);
  if(existing)return {cached:existing};
  tx.set(SUMMARY_CACHE,{version:APPROVAL_ALERT_CACHE_VERSION,reservedAt:t,state:"scanning",lease});
  return {reservedAt:t};
 });
 if(reservation.cached)return reservation.cached;
 const snapshot=await readApprovalAlertSnapshot({query,now,digest:null});
 const counts=Object.fromEntries(snapshot.rows.map(row=>[row.key,row.unavailable?{}:{count:row.count,atLeast:row.atLeast}]));
 await transaction(async tx=>{
  const current=await tx.get(SUMMARY_CACHE);
  if(current?.lease===lease)tx.set(SUMMARY_CACHE,{version:APPROVAL_ALERT_CACHE_VERSION,reservedAt:reservation.reservedAt,state:"complete",checkedAt:snapshot.checkedAt,counts});
 });
 return {...publicSnapshot(snapshot),cached:false,refreshInProgress:false,nextCheckAt:iso(reservation.reservedAt+APPROVAL_ALERT_SUMMARY_TTL)};
}
export async function approvalAlertsRoute({user,action,data={},env,get,transaction,query,now=Date.now,retain=()=>{}}){
 requireApprovalAlertActor(user);
 const available=approvalAlertEmailAvailable(env);
 if(action==="summary"){
  // Retain the complete authenticated scan promise before awaiting it: a browser
  // navigation or closed tab must not strand the shared 30-minute reservation.
  const summary=readBoundedApprovalSummary({get,transaction,query,now});
  retain(summary);
  const [snapshot,preference]=await Promise.all([summary,get(preferencePath(user.uid))]);
  return { ...snapshot,preference:publicPreference(preference,user,available,now())};
 }
 if(action!=="preference")fail("Unknown approval alert operation.",404);
 if(typeof data.enabled!=="boolean"||Object.keys(data).some(key=>key!=="enabled"))fail("Choose whether email alerts are enabled.");
 if(data.enabled&&!available)fail("Email alerts are not enabled for this deployment.",503);
 const recipient=data.enabled?verifiedRecipient(user):"";
 if(data.enabled&&!recipient)fail("A verified sign-in email matching your admin profile is required.",403);
 const t=now();
 const result=await transaction(async tx=>{
  // Current role and bound email are independently re-read inside the write transaction.
  const [profile,existing,registry]=await Promise.all([tx.get("users/"+user.uid),tx.get(preferencePath(user.uid)),tx.get(REGISTRY)]);
  if(!central(profile))fail("Approved central super-admin access is required.",403);
  if(data.enabled&&recipient!==verifiedRecipient(user,profile))fail("Your verified email no longer matches your profile.",403);
  const slots=onlySlots(registry,t).filter(slot=>slot.uid!==user.uid);
  if(data.enabled&&slots.length>=RECIPIENT_CAP)fail("The secure digest recipient limit has been reached.",409);
  const expiresAt=data.enabled?t+90*DAY:0;
  // Replace the record when the recipient changes or is disabled; keep only the
  // accepted snapshot/cadence if the same recipient renews an existing subscription.
  const keepDelivery=data.enabled&&existing?.enabled&&existing.recipient===recipient;
  const previous=existing?.delivery||{};
  const cadence={lastAcceptedAt:Number(previous.lastAcceptedAt)||0,
   lastNotifiedAt:Math.max(Number(previous.lastNotifiedAt)||0,previous.pending?t:0)};
  const preference={enabled:data.enabled,recipient,expiresAt,verifiedAt:data.enabled?t:0,
   delivery:keepDelivery?previous:cadence};
  if(data.enabled)slots.push({uid:user.uid,expiresAt});
  tx.set(REGISTRY,{slots});
  tx.set(preferencePath(user.uid),preference);
  return preference;
 });
 return publicPreference(result,user,available,t);
}

const asKnown=snapshot=>Object.fromEntries(snapshot.rows.filter(row=>!row.unavailable).map(row=>[row.key,row.fingerprints]));
const availablePending=snapshot=>snapshot.rows.some(row=>!row.unavailable&&row.count>0);
const newPending=(snapshot,known)=>snapshot.rows.some(row=>!row.unavailable&&row.fingerprints.some(value=>!(known[row.key]||[]).includes(value)));
function pruneKnown(snapshot,known){
 const result={...known};
 for(const row of snapshot.rows){
  if(row.unavailable)continue;
  // Preserve unread/new items across cooldown. A failed queue does not clear state.
  result[row.key]=(known[row.key]||[]).filter(value=>row.fingerprints.includes(value));
 }
 return result;
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const MESSAGE=Object.freeze({
 subject:"SpeakOut — approval review update",
 text:"Your SpeakOut review queue has an update or outstanding items. Sign in to the secure Admin Command Center to review the current queue. No decision is made by this email.\n\nhttps://speakoutmentalhealth.org/admin-dashboard.html#approval-alerts\n\nYou can disable or renew approval email alerts in Admin Command Center."
});

/** One serialized claim per recipient with a provider-idempotent retry key.
 * A definitive failure or ambiguous send is visible in the inbox; a capped sample
 * receives a once-daily outstanding reminder so activity past the sample isn't hidden. */
export async function deliverApprovalDigest({uid,snapshot,transaction,get,send,now=Date.now,uuid=()=>crypto.randomUUID()}){
 if(!validUid(uid))return {status:"disabled"};
 const path=preferencePath(uid);
 const claim=await transaction(async tx=>{
  const [preference,profile]=await Promise.all([tx.get(path),tx.get("users/"+uid)]);
  const t=now();
  if(!currentRecipient(preference,profile,t))return {status:"disabled"};
  const old=preference.delivery||{},known=old.known||{},pending=old.pending;
  const pruned=pruneKnown(snapshot,known);
  const put=delivery=>tx.set(path,{...preference,delivery});
  if(!availablePending(snapshot)){
   // Don't send a stale backlog purely because a prior attempt was incomplete.
   // Unknown states remain visible; an unavailable queue never implies resolution.
   if(snapshot.rows.some(row=>row.unavailable))return {status:"incomplete"};
   if(pending?.leaseUntil>t)return {status:"in_progress"};
   if(pending||!equal(pruned,known))put({...old,known:pruned,pending:null,
    ...(pending?{state:old.state==="failed"?"failed":"review_required",lastNotifiedAt:t}:{})});
   return {status:"empty"};
  }
  if(pending){
   if(pending.leaseUntil>t)return {status:"in_progress"};
   if(pending.retryAfter>t)return {status:"retry_later"};
   if(t-pending.startedAt>=RETRY_WINDOW||pending.attempts>=MAX_ATTEMPTS){
    // We cannot safely resend beyond the provider idempotency window. A distinct
    // update can still trigger later. Expose the unresolved delivery in the inbox.
    put({...old,state:"review_required",known:{...known,...pending.snapshot},pending:null,lastNotifiedAt:t,nextAttemptAfter:t+DIGEST_INTERVAL});
    return {status:"review_required"};
   }
   const record={...pending,leaseUntil:t+LEASE,retryAfter:0,attempts:pending.attempts+1};
   put({...old,state:"sending",pending:record});
   return {status:"claimed",recipient:preference.recipient,record};
  }
  const last=Math.max(Number(old.lastAcceptedAt)||0,Number(old.lastNotifiedAt)||0);
  const due=(!last||t-last>=DIGEST_INTERVAL)&&(!old.nextAttemptAfter||t>=old.nextAttemptAfter);
  const notify=newPending(snapshot,known)||(!last||t-last>=REMINDER_INTERVAL);
  if(!due||!notify){
   if(!equal(pruned,known))put({...old,known:pruned});
   return {status:due?"unchanged":"cooldown"};
  }
  const record={key:uuid(),startedAt:t,leaseUntil:t+LEASE,retryAfter:0,attempts:1,snapshot:asKnown(snapshot)};
  put({...old,state:"sending",pending:record});
  return {status:"claimed",recipient:preference.recipient,record};
 });
 if(claim.status!=="claimed")return claim;
 // Recheck authorization, opt-in and claim immediately before contacting the provider.
 // A concurrent opt-out can cancel before this point; no external content is sensitive.
 const [latest,profile]=await Promise.all([get(path),get("users/"+uid)]);
 if(!currentRecipient(latest,profile,now())||latest.recipient!==claim.recipient||
   latest.delivery?.pending?.key!==claim.record.key||latest.delivery.pending.attempts!==claim.record.attempts)
  return {status:"disabled"};
 let outcome;
 try{outcome=await send({recipient:claim.recipient,...MESSAGE,key:"speakout-approval/"+uid+"/"+claim.record.key});}
 catch{outcome={status:"unknown"};}
 return transaction(async tx=>{
  const preference=await tx.get(path),delivery=preference?.delivery;
  const record=delivery?.pending;
  if(!preference?.enabled||record?.key!==claim.record.key||record.attempts!==claim.record.attempts)return {status:"superseded"};
  const t=now();
  const accepted=outcome?.status==="accepted"&&Boolean(outcome.id);
  const state=accepted?"accepted":outcome?.status==="rejected"?"failed":"unknown";
  const next=accepted?{state,lastAcceptedAt:t,lastNotifiedAt:t,known:{...(delivery.known||{}),...record.snapshot},pending:null}:
   {...delivery,state,pending:{...record,leaseUntil:0,retryAfter:t+HOUR}};
  tx.set(path,{...preference,delivery:next});
  return {status:state};
 });
}
export async function runApprovalAlertDigest({env,get,query,transaction,send,now=Date.now,uuid}){
 if(!approvalAlertEmailAvailable(env))return {status:"disabled"};
 const registry=await get(REGISTRY);
 const slots=onlySlots(registry,now());
 if(!slots.length)return {status:"no_recipients"};
 // Validate roles before queue queries; if every subscription is invalid, no scan.
 const checks=await Promise.all(slots.map(async({uid})=>{
  const [p,profile]=await Promise.all([get(preferencePath(uid)),get("users/"+uid)]);
  return currentRecipient(p,profile,now())?uid:null;
 }));
 const recipients=checks.filter(Boolean);
 if(!recipients.length)return {status:"no_verified_recipients"};
 const snapshot=await readApprovalAlertSnapshot({query,now});
 const deliveries=[];
 // Serialize sends within a cron invocation, transactions serialize across invocations.
 for(const uid of recipients)deliveries.push(await deliverApprovalDigest({uid,snapshot,transaction,get,send,now,uuid}));
 return {status:"checked",deliveries};
}
