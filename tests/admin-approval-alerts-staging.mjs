// Dedicated real staging acceptance. No copied client keys, no raw credential
// parsing, no secret inspection or outbound email. Existing staging Firebase
// config is selected in a browser; the Admin SDK uses runner ADC internally.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {initializeApp,applicationDefault,deleteApp} from "firebase-admin/app";
import {getFirestore,FieldPath} from "firebase-admin/firestore";
import {APPROVAL_ALERT_QUEUES,APPROVAL_ALERT_CACHE_VERSION} from "../workers/platform-api/src/approval-alerts.js";
import {chromium} from "playwright";
if(process.env.SPEAKOUT_APPROVAL_ALERT_STAGING_TEST!=="1")throw Error("Use only the approved staging acceptance job.");
const projectId="speakout-portal-staging";
const origin="http://127.0.0.1:5000";
const worker="https://speakout-platform-api-staging.speakout-platform-api.workers.dev";
const app=initializeApp({projectId,credential:applicationDefault()});
assert.equal(app.options.projectId,projectId);
const db=getFirestore(app);
const suffix=randomBytes(12).toString("hex");
const email="approval-alerts-"+suffix+"@example.test",password="Stage-"+randomBytes(20).toString("base64url")+"!9a";
let browser,page,uid,token;
let completed=false;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 await context.route(origin+"/approval-alerts-stage-bootstrap.html",route=>route.fulfill({
  contentType:"text/html",body:"<!doctype html><html lang='en'><title>Isolated staging approval acceptance</title><body>Staging fixture</body></html>"
 }));
 await context.route("**/js/firebase-config.js",async route=>{
  const response=await route.fetch(),body=await response.text();
  const pattern=".includes(location.hostname);";
  assert.ok(body.includes(pattern),"Expected staging host guard not found");
  await route.fulfill({response,body:body.replace(pattern,'.includes(location.hostname) || location.hostname==="127.0.0.1";')});
 });
 await context.route("**/js/platform-config.js",async route=>{
  const response=await route.fetch(),body=await response.text();
  const pattern='"speakout-portal-staging.firebaseapp.com"\n]);';
  assert.ok(body.includes(pattern),"Expected staging Worker config not found");
  await route.fulfill({response,body:body.replace(pattern,'"speakout-portal-staging.firebaseapp.com","127.0.0.1"\n]);')});
 });
 // Optional sign-in metrics are separate and disabled for this fixture.
 await context.route("**/js/sign-in-metrics.js",route=>route.fulfill({contentType:"application/javascript",body:"export async function recordSignIn(){}"}));
 page=await context.newPage();
 await page.goto(origin+"/approval-alerts-stage-bootstrap.html");
 const identity=await page.evaluate(async({email,password,projectId})=>{
  const {auth,app}=await import("/js/firebase-config.js");
  if(app.options.projectId!==projectId)throw Error("Refusing non-staging auth.");
  const {createUserWithEmailAndPassword}=await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js");
  const credential=await createUserWithEmailAndPassword(auth,email,password);
  return {uid:credential.user.uid,token:await credential.user.getIdToken()};
 },{email,password,projectId});
 uid=identity.uid;token=identity.token;
 assert.match(uid,/^[A-Za-z0-9_-]{1,128}$/);
 const userRef=db.doc("users/"+uid);
 const seed=(role,status)=>userRef.set({uid,email,role,status,approved:status==="approved",fullName:"Synthetic approval alerts acceptance",source:"approval-alerts-staging-acceptance"});
 const probe=action=>fetch(worker+"/v1/admin/approval-alerts/"+action,{
  method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},
  body:action==="preference"?JSON.stringify({enabled:true}):"{}"
 });
 await seed("student","approved");
 let response=await probe("summary");assert.equal(response.status,403);assert.equal((await response.json()).queues,undefined);
 await seed("super_admin","pending");
 response=await probe("summary");assert.equal(response.status,403);assert.equal((await response.json()).queues,undefined);
 // Reuse only the disposable staging fixture; never promote a real existing user.
 await seed("super_admin","approved");
 const responsePromise=page.waitForResponse(res=>res.url()===worker+"/v1/admin/approval-alerts/summary",{timeout:30000});
 await page.goto(origin+"/admin-dashboard.html#approval-alerts");
 const actual=await responsePromise;
 assert.equal(actual.status(),200,"Central queue API denied");
 assert.match(actual.headers()["cache-control"]||"",/no-store/);
 let summary=await actual.json();
 // A dashboard opened by the earlier approval matrix may have already reserved
 // the scan. Wait briefly for its retained completion; these requests use the
 // existing shared reservation and cannot create a fresh scan within 30m.
 for(let i=0;summary.refreshInProgress&&i<3;i++){
  await new Promise(resolve=>setTimeout(resolve,2000));
  const refreshed=await probe("summary");assert.equal(refreshed.status,200);
  summary=await refreshed.json();
 }
 const cache=await db.doc("adminApprovalAlertRecipients/queueSummary").get();
 const aggregate=cache.data()||{};
 console.log("Shared staging summary state:",aggregate.state||"missing","cache version:",aggregate.version||0,"has completion timestamp:",Number.isFinite(aggregate.checkedAt));
 assert.equal(aggregate.version,APPROVAL_ALERT_CACHE_VERSION);
 if(aggregate.state==="complete"){
  assert.equal(Object.keys(aggregate.counts||{}).length,20);
  for(const row of Object.values(aggregate.counts))assert.ok(Object.keys(row).every(key=>["count","atLeast"].includes(key)));
 }
 assert.equal(summary.queues.length,20);
 if(summary.incomplete){
  const missing=summary.queues.filter(q=>q.count===null).map(q=>q.key);
  console.log("Unavailable staging approval queues:",missing.join(", "),"cache:",Boolean(summary.cached),"refresh in progress:",Boolean(summary.refreshInProgress));
  // One bounded identifier-only read per failed source; log no document names,
  // contents, provider error messages, access tokens or credential material.
  for(const q of APPROVAL_ALERT_QUEUES.filter(q=>missing.includes(q.key))){
   try{
    await db.collection(q.collection).where(q.field,q.states.length===1?"==":"in",q.states.length===1?q.states[0]:q.states).orderBy(FieldPath.documentId()).select(FieldPath.documentId()).limit(1).get();
    console.log("Staging query diagnostic:",q.key,"ok");
   }catch(error){
    console.log("Staging query diagnostic:",q.key,"provider code",Number.isInteger(error?.code)?error.code:"unavailable");
    if(error?.code===8)break;
   }
  }
 }
 assert.equal(summary.incomplete,false,"A monitored actual staging query was unavailable");
 assert.equal(aggregate.state,"complete","The retained scan did not persist the aggregate");
 assert.equal(summary.preference.emailAvailable,false);
 assert.doesNotMatch(JSON.stringify(summary),/fingerprints|@example\.test|receipt|providerMessageId/);
 await page.locator("#approval-alerts").waitFor({state:"visible",timeout:30000});
 await page.waitForFunction(()=>document.getElementById("approval-alerts-status")?.textContent.includes("Last checked"),null,{timeout:30000});
 assert.equal(await page.locator("#approval-alerts-email-toggle").isEnabled(),false);
 response=await probe("preference");assert.equal(response.status,503,"Staging email activation must be denied");
 assert.equal((await db.doc("adminApprovalAlertPreferences/"+uid).get()).exists,false,"Staging preference write must not occur");
 completed=true;
}finally{
 // Remove only the disposable test identity and its profile. Never touch other records.
 const cleanup=[];
 if(page)cleanup.push((async()=>{
  await page.goto(origin+"/approval-alerts-stage-bootstrap.html");
  const deleted=await page.evaluate(async({email,uid})=>{
   const {auth,app}=await import("/js/firebase-config.js");
   if(app.options.projectId!=="speakout-portal-staging")throw Error("Refusing non-staging cleanup.");
   await auth.authStateReady();
   if(!auth.currentUser)return null;
   if(auth.currentUser.email!==email||uid&&auth.currentUser.uid!==uid)throw Error("Refusing unrelated identity cleanup.");
   const id=auth.currentUser.uid;
   const {deleteUser}=await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js");
   await deleteUser(auth.currentUser);return id;
  },{email,uid});
  if(uid&&!deleted)throw Error("Synthetic staging identity cleanup not confirmed.");
  if(deleted&&!uid)uid=deleted;
 })());
 const outcomes=await Promise.allSettled(cleanup);
 if(uid)outcomes.push(...await Promise.allSettled([db.doc("users/"+uid).delete()]));
 outcomes.push(...await Promise.allSettled([browser?.close(),deleteApp(app)]));
 if(outcomes.some(result=>result.status==="rejected"))throw Error("Disposable staging fixture cleanup not fully confirmed.");
}
assert.equal(completed,true);
console.log("Real staging approval inbox verified: approved central access, pending/noncentral denial, 20 projected queues, no-store response and email activation blocked. Synthetic fixture deleted.");
