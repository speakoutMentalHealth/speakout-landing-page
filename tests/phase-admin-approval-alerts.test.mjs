import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 APPROVAL_ALERT_QUEUES,APPROVAL_ALERT_SAMPLE,APPROVAL_ALERT_CHECK_CRON,APPROVAL_ALERT_SUMMARY_TTL,APPROVAL_ALERT_CACHE_VERSION,
 approvalAlertQuery,approvalAlertEmailAvailable,approvalAlertsRoute,
 deliverApprovalDigest,readApprovalAlertSnapshot,runApprovalAlertDigest
} from "../workers/platform-api/src/approval-alerts.js";
const HOUR=3600000,DAY=24*HOUR;
const env={FIREBASE_PROJECT_ID:"speaakout-portal",ACCOUNT_EMAIL_ENABLED:"true",APPROVAL_ALERT_EMAIL_ENABLED:"true",RESEND_API_KEY:"synthetic",RESEND_FROM_EMAIL:"example@example.test"};
const profile=(role="super_admin",status="approved",email="admin@example.test")=>({role,status,email,approved:true});
const actor=(p=profile(),uid="central",email=p.email,emailVerified=true)=>({uid,profile:p,email,emailVerified});
const P="adminApprovalAlertPreferences/central",R="adminApprovalAlertRecipients/registry";
function fixture(){
 let t=1800000000000,n=0,serial=Promise.resolve(),queryCalls=0;
 const records=new Map(),sources=new Map(),sent=[];
 let sender=async()=>({status:"accepted",id:"synthetic-delivery"});
 const now=()=>t,advance=ms=>t+=ms,get=async path=>structuredClone(records.get(path)||null),
  set=(path,value)=>records.set(path,structuredClone(value));
 const transaction=operation=>{
  const task=serial.then(async()=>{
   const writes=new Map();const result=await operation({get,set:(path,value)=>writes.set(path,structuredClone(value))});
   for(const [path,value] of writes)set(path,value);
   return result;
  });serial=task.catch(()=>{});return task;
 };
 const query=async q=>{
  queryCalls++;
  assert.deepEqual(q.select,{fields:[{fieldPath:"__name__"}]});
  assert.equal(q.limit,APPROVAL_ALERT_SAMPLE+1);
  const found=sources.get(q.from[0].collectionId);
  if(found instanceof Error)throw found;
  return (found||[]).map(id=>q.from[0].collectionId+"/"+id).slice(0,q.limit);
 };
 const send=async data=>{sent.push(data);return sender(data);};
 const uuid=()=>"digest-"+(++n);
 const route=(action,data={},user=actor(),config=env,retain)=>approvalAlertsRoute({action,data,user,env:config,get,query,transaction,now,retain});
 const run=(config=env)=>runApprovalAlertDigest({env:config,get,query,transaction,send,now,uuid});
 const snap=()=>readApprovalAlertSnapshot({query,now});
 const deliver=async snapshot=>deliverApprovalDigest({uid:"central",snapshot:snapshot||await snap(),get,transaction,send,now,uuid});
 set("users/central",profile());
 return {route,run,deliver,snap,records,sources,sent,now,advance,set,get,queryCalls:()=>queryCalls,sendBehavior:fn=>sender=fn};
}

test("inbox queries contain only explicit operational review sources, identifier projection, bounded name order and pending states",()=>{
 const seen=new Set();
 for(const q of APPROVAL_ALERT_QUEUES){
  assert.ok(!seen.has(q.key));seen.add(q.key);
  const query=approvalAlertQuery(q);
  assert.deepEqual(query.select,{fields:[{fieldPath:"__name__"}]});
  assert.deepEqual(query.orderBy,[{field:{fieldPath:"__name__"},direction:"ASCENDING"}]);
  assert.equal(query.limit,11);
  assert.equal(query.from[0].collectionId,q.collection);
  assert.equal(query.where.fieldFilter.field.fieldPath,q.field);
  assert.ok(query.where.fieldFilter.op==="EQUAL"||query.where.fieldFilter.op==="IN");
  assert.ok(q.href.endsWith(".html"));
  assert.doesNotMatch(q.collection,/mindcheck|clinical|playground|traffic|schoolStudentRegistrations|forumReports/i);
 }
 assert.equal(seen.size,20);
 assert.throws(()=>approvalAlertQuery({collection:"users"}),/Unknown approval queue/);
});
test("approved real central role only; no extra reads or writes for other, stale, revoked or delegated users",async()=>{
 const f=fixture();
 for(const user of [
  actor(profile("admin")),actor(profile("school_admin")),actor(profile("student")),
  actor(profile("super_admin","pending")),actor(profile("super_admin","suspended")),
  {...actor(),supportMode:true},actor({...profile(),supportMode:true}),actor({...profile(),actualRole:"teacher"}),
  {...actor(),uid:null}
 ]){
  await assert.rejects(f.route("summary",{},user),{status:403});
  await assert.rejects(f.route("preference",{enabled:true},user),{status:403});
 }
 assert.equal(f.queryCalls(),0);assert.equal(f.records.size,1);
});
test("summary uses lower bounds, flags failed queues, and never returns identities, fingerprints or source details",async()=>{
 const f=fixture();
 f.sources.set("users",Array.from({length:33},(_,i)=>"private-learner-"+i));
 f.sources.set("payments",new Error("SENSITIVE PRIVATE SOURCE"));
 f.sources.set("bookSubmissions",["private-book-submission"]);
 const out=await f.route("summary");
 const account=out.queues.find(q=>q.key==="accounts"),payment=out.queues.find(q=>q.key==="payments");
 assert.equal(account.count,APPROVAL_ALERT_SAMPLE);assert.equal(account.atLeast,true);
 assert.equal(payment.count,null);assert.equal(out.capped,true);assert.equal(out.incomplete,true);
 assert.equal(out.pending,true);assert.equal(out.lowerBound,11);
 const serialized=JSON.stringify(out);
 assert.doesNotMatch(serialized,/private-learner|SENSITIVE PRIVATE SOURCE|private-book-submission|fingerprints|admin@example.test/);
 assert.equal(f.queryCalls(),20);
});
test("shared dashboard budget reserves a single scan, stores only aggregate counts and refreshes after 30 minutes",async()=>{
 const f=fixture();f.sources.set("users",["private-case-abc"]);
 const results=await Promise.all([f.route("summary"),f.route("summary")]);
 assert.equal(f.queryCalls(),20);
 const fresh=results.find(x=>!x.cached);
 assert.equal(fresh.lowerBound,1);
 const cached=await f.route("summary");
 assert.equal(cached.cached,true);assert.equal(cached.lowerBound,1);
 assert.equal(cached.checkedAt,fresh.checkedAt);assert.equal(cached.nextCheckAt,fresh.nextCheckAt);
 const stored=await f.get("adminApprovalAlertRecipients/queueSummary");
 assert.doesNotMatch(JSON.stringify(stored),/private-case-abc|fingerprint|admin@example.test|recipient/);
 assert.equal(stored.counts.accounts.count,1);
 f.sources.set("users",[]);f.advance(APPROVAL_ALERT_SUMMARY_TTL-1);
 assert.equal((await f.route("summary")).lowerBound,1);assert.equal(f.queryCalls(),20);
 f.advance(1);assert.equal((await f.route("summary")).lowerBound,0);assert.equal(f.queryCalls(),40);
});
test("authenticated summary retains the full reserved scan independently of the browser response",async()=>{
 const f=fixture(),retained=[];
 await assert.rejects(f.route("summary",{},actor(profile("student")),env,p=>retained.push(p)),{status:403});
 assert.equal(retained.length,0);
 const result=await f.route("summary",{},actor(),env,p=>retained.push(p));
 assert.equal(retained.length,1);assert.equal((await retained[0]).checkedAt,result.checkedAt);
 assert.equal((await f.get("adminApprovalAlertRecipients/queueSummary")).state,"complete");
});
test("in-progress or abandoned dashboard reservation cannot appear as an all-clear or cause duplicate reads",async()=>{
 const f=fixture(),path="adminApprovalAlertRecipients/queueSummary";
 f.set(path,{version:APPROVAL_ALERT_CACHE_VERSION,reservedAt:f.now(),state:"scanning",lease:"synthetic"});
 const active=await f.route("summary");assert.equal(active.refreshInProgress,true);assert.equal(active.checkedAt,null);
 assert.equal(active.incomplete,true);assert.equal(f.queryCalls(),0);
 f.advance(100000);const stale=await f.route("summary");
 assert.equal(stale.refreshInProgress,false);assert.equal(stale.incomplete,true);assert.equal(f.queryCalls(),0);
});
test("capacity exhaustion stops later batches and marks every unqueried queue unavailable",async()=>{
 const f=fixture();f.sources.set("users",Object.assign(new Error("quota"),{firestoreStatus:"RESOURCE_EXHAUSTED"}));
 const result=await f.route("summary");
 assert.equal(result.incomplete,true);
 assert.ok(f.queryCalls()<=4);
 assert.equal(result.queues.find(q=>q.key==="kiddies-drafts").count,null);
});
test("existing provider is explicitly gated; staging and production-disabled never send or scan",async()=>{
 const f=fixture();
 assert.equal(approvalAlertEmailAvailable(env),true);
 for(const config of [{...env,FIREBASE_PROJECT_ID:"speakout-portal-staging"},{...env,APPROVAL_ALERT_EMAIL_ENABLED:"false"},{...env,RESEND_API_KEY:""}]){
  assert.equal(approvalAlertEmailAvailable(config),false);
  await assert.rejects(f.route("preference",{enabled:true},actor(),config),{status:503});
  assert.deepEqual(await f.run(config),{status:"disabled"});
 }
 assert.equal(f.queryCalls(),0);assert.equal(f.sent.length,0);assert.equal(f.records.size,1);
 assert.equal((await f.run()).status,"no_recipients");
});
test("opt-in requires matching verified identity, explicit Boolean, current role and recipient cap; never accepts arbitrary target",async()=>{
 const f=fixture();
 await assert.rejects(f.route("preference",{enabled:true,email:"attacker@example.test"}),{status:400});
 await assert.rejects(f.route("preference",{enabled:"true"}),{status:400});
 await assert.rejects(f.route("preference",{enabled:true},actor(profile(),"central","admin@example.test",false)),{status:403});
 await assert.rejects(f.route("preference",{enabled:true},actor(profile(),"central","attacker@example.test")), {status:403});
 f.set("users/central",profile("teacher"));
 await assert.rejects(f.route("preference",{enabled:true}),{status:403});
 f.set("users/central",profile());
 const enabled=await f.route("preference",{enabled:true});
 assert.equal(enabled.enabled,true);assert.equal(enabled.emailEligible,true);
 assert.doesNotMatch(JSON.stringify(enabled),/admin@example.test/);
 assert.equal((await f.get(P)).recipient,"admin@example.test");
 f.set("users/backup",profile("super_admin","approved","backup@example.test"));
 await f.route("preference",{enabled:true},actor(await f.get("users/backup"),"backup"));
 f.set("users/third",profile("super_admin","approved","third@example.test"));
 await assert.rejects(f.route("preference",{enabled:true},actor(await f.get("users/third"),"third")),{status:409});
 const off=await f.route("preference",{enabled:false},actor(),{...env,APPROVAL_ALERT_EMAIL_ENABLED:"false"});
 assert.equal(off.enabled,false);assert.equal((await f.get(P)).recipient,"");
 assert.deepEqual((await f.get(R)).slots.map(s=>s.uid),["backup"]);
});
test("initial backlog digest is generic; duplicate same backlog suppressed; new identity at same count is detected after cooldown",async()=>{
 const f=fixture();
 await f.route("preference",{enabled:true});f.sources.set("users",["synthetic-learner-A"]);
 assert.equal((await f.run()).deliveries[0].status,"accepted");assert.equal(f.sent.length,1);
 const message=f.sent[0];assert.equal(message.recipient,"admin@example.test");
 assert.match(message.text,/https:\/\/speakoutmentalhealth\.org\/admin-dashboard\.html#approval-alerts/);
 assert.doesNotMatch(message.text,/synthetic-learner|users|payment|mental health|\b1\b/i);
 f.advance(HOUR);assert.equal((await f.run()).deliveries[0].status,"cooldown");
 f.advance(5*HOUR);assert.equal((await f.run()).deliveries[0].status,"unchanged");
 f.sources.set("users",["synthetic-learner-B"]);
 assert.equal((await f.run()).deliveries[0].status,"accepted");assert.equal(f.sent.length,2);
 assert.notEqual(f.sent[0].key,f.sent[1].key);
});
test("concurrent schedules reserve one delivery; transient provider uncertainty reuses its exact idempotency key",async()=>{
 const f=fixture();await f.route("preference",{enabled:true});f.sources.set("users",["case-1"]);
 const snapshot=await f.snap();
 f.sendBehavior(async()=>{await new Promise(r=>setTimeout(r,15));return {status:"unknown"};});
 const outcomes=await Promise.all([f.deliver(snapshot),f.deliver(snapshot)]);
 assert.equal(f.sent.length,1);assert.ok(outcomes.some(o=>o.status==="in_progress"));assert.ok(outcomes.some(o=>o.status==="unknown"));
 const key=f.sent[0].key;
 assert.equal((await f.deliver(snapshot)).status,"retry_later");
 f.advance(HOUR);f.sendBehavior(async()=>({status:"accepted",id:"synthetic-success"}));
 assert.equal((await f.deliver(snapshot)).status,"accepted");
 assert.equal(f.sent[1].key,key);assert.equal(f.sent[1].text,f.sent[0].text);
});
test("ambiguous delivery expires safely; no replay of identical backlog after idempotency window",async()=>{
 const f=fixture();await f.route("preference",{enabled:true});f.sources.set("users",["case-1"]);
 f.sendBehavior(async()=>({status:"unknown"}));
 assert.equal((await f.run()).deliveries[0].status,"unknown");
 f.advance(24*HOUR);
 assert.equal((await f.run()).deliveries[0].status,"review_required");assert.equal(f.sent.length,1);
 f.advance(6*HOUR);
 assert.equal((await f.run()).deliveries[0].status,"unchanged");assert.equal(f.sent.length,1);
 assert.equal((await f.route("summary")).preference.deliveryStatus,"review_required");
});
test("capped queues receive daily outstanding reminder; no all-clear during failed query",async()=>{
 const f=fixture();await f.route("preference",{enabled:true});
 f.sources.set("users",Array.from({length:80},(_,i)=>"backlog-"+i));
 assert.equal((await f.run()).deliveries[0].status,"accepted");
 f.advance(7*HOUR);assert.equal((await f.run()).deliveries[0].status,"unchanged");
 f.advance(17*HOUR);assert.equal((await f.run()).deliveries[0].status,"accepted");
 f.sources.set("users",new Error("quota"));f.advance(DAY);
 assert.equal((await f.run()).deliveries[0].status,"incomplete");
 assert.equal(f.sent.length,2);
 assert.equal((await f.route("summary")).incomplete,true);
});
test("invalidated email, revoked role, expiration or opt-out skips queries/sends; toggling can't evade digest cooldown",async()=>{
 const f=fixture();await f.route("preference",{enabled:true});f.sources.set("users",["case-1"]);
 f.set("users/central",profile("super_admin","approved","changed@example.test"));
 assert.equal((await f.run()).status,"no_verified_recipients");assert.equal(f.queryCalls(),0);
 f.set("users/central",profile("super_admin","suspended"));
 assert.equal((await f.run()).status,"no_verified_recipients");assert.equal(f.queryCalls(),0);
 f.set("users/central",profile());
 const consent=await f.get(P);
 f.set(P,{...consent,verifiedAt:0});
 assert.equal((await f.run()).status,"no_verified_recipients");
 f.set(P,consent);
 await f.run();assert.equal(f.sent.length,1);
 await f.route("preference",{enabled:false});assert.equal((await f.run()).status,"no_recipients");
 await f.route("preference",{enabled:true});f.sources.set("users",["case-2"]);
 assert.equal((await f.run()).deliveries[0].status,"cooldown");assert.equal(f.sent.length,1);
 f.advance(91*DAY);assert.equal((await f.run()).status,"no_recipients");
});
test("cleared items are not resent; observed reopening of the same record produces new review alert",async()=>{
 const f=fixture();await f.route("preference",{enabled:true});f.sources.set("users",["case-1"]);await f.run();
 f.sources.set("users",[]);f.advance(HOUR);
 assert.equal((await f.run()).deliveries[0].status,"empty");
 f.sources.set("users",["case-1"]);f.advance(5*HOUR);
 assert.equal((await f.run()).deliveries[0].status,"accepted");
 assert.equal(f.sent.length,2);
});
test("deployment routing is authenticated/no-store and private ledger cannot bypass generic Firestore admin rules",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const worker=read("workers/platform-api/src/index.js"),rules=read("firebase/firestore.rules"),page=read("admin-dashboard.html");
 assert.match(worker,/user = await applySuperAdminSchoolContext[\s\S]*?approvalAlertsRoute\(/);
 assert.match(worker,/emailVerified: payload.email_verified === true/);
 assert.match(worker,/approval-alerts\/"\)\)Object.assign\(headers,\{"cache-control":"private, no-store/);
 assert.match(worker,/controller.cron===APPROVAL_ALERT_CHECK_CRON/);
 for(const collection of ["adminApprovalAlertRecipients","adminApprovalAlertPreferences"]){
  assert.ok(rules.includes("match /"+collection+"/{document=**} { allow read, write: if false; }"));
  assert.equal((rules.split('!(collection in ["adminApprovalAlertRecipients", "adminApprovalAlertPreferences"])').length-1),4);
 }
 assert.match(page,/id="approval-alerts" aria-labelledby="approval-alerts-heading" hidden/);
 assert.match(page,/mountApprovalAlerts\(\{/);
 for(const deployment of ["staging","production"]){
  const cfg=JSON.parse(read("workers/platform-api/wrangler."+deployment+".jsonc"));
  assert.equal(cfg.vars.APPROVAL_ALERT_EMAIL_ENABLED,"false");
  assert.equal(cfg.triggers.crons.includes(APPROVAL_ALERT_CHECK_CRON),deployment==="production");
 }
});
