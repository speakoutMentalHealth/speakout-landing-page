import { chromium } from "playwright";
import { runCleanup } from "./staging-cleanup.mjs";
import assert from "node:assert/strict";
import { createHash, createSign, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const projectId = "speakout-portal-staging";
const apiKey = "AIzaSyAfe0T3E__vQBxZKQHpoiABrSXOfXkh7FA";
const workerBase = "https://speakout-platform-api-staging.speakout-platform-api.workers.dev";
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_FILE;
const artifactsDir = "artifacts/school-commercial-staging";

if (!serviceAccountPath) throw new Error("FIREBASE_SERVICE_ACCOUNT_FILE is required.");

const serviceAccount = JSON.parse(await readFile(serviceAccountPath, "utf8"));
assert.equal(serviceAccount.project_id, projectId);

const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const password = `Stage-${randomBytes(18).toString("base64url")}!9a`;
const schoolAId = `commerce-a-${suffix}`;
const schoolBId = `commerce-b-${suffix}`;
const authUrl = operation => `https://identitytoolkit.googleapis.com/v1/accounts:${operation}?key=${apiKey}`;
const firestoreBase = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
const cleanupPaths = new Set();
const authUsers = [];
let adminToken = "";

function base64Url(value) {
  return Buffer.from(value).toString("base64url");
}

async function serviceAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    sub: serviceAccount.client_email,
    aud: "https://oauth2.googleapis.com/token",
    scope: "https://www.googleapis.com/auth/datastore",
    iat: now,
    exp: now + 3500
  }));
  const unsigned = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  const assertion = `${unsigned}.${signer.sign(serviceAccount.private_key).toString("base64url")}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const body = await response.json();
  assert.equal(response.ok, true, "service-account OAuth exchange failed");
  return body.access_token;
}

function encode(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === "string") return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key,item]) => [key,encode(item)])) } };
}

function decode(value) {
  if (!value) return null;
  for (const [type,item] of Object.entries(value)) {
    if (type === "nullValue") return null;
    if (type === "integerValue" || type === "doubleValue") return Number(item);
    if (type === "stringValue" || type === "timestampValue" || type === "booleanValue") return item;
    if (type === "arrayValue") return (item.values || []).map(decode);
    if (type === "mapValue") return Object.fromEntries(Object.entries(item.fields || {}).map(([key,field]) => [key,decode(field)]));
  }
  return null;
}

const fields = object => Object.fromEntries(Object.entries(object).map(([key,value]) => [key,encode(value)]));
const decodedFields = object => Object.fromEntries(Object.entries(object || {}).map(([key,value]) => [key,decode(value)]));

async function firestore(path, { method = "GET", data, token = adminToken } = {}) {
  const response = await fetch(`${firestoreBase}/${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: data ? JSON.stringify({ fields: fields(data) }) : undefined
  });
  const body = await response.json().catch(() => ({}));
  return { response, body, data: decodedFields(body.fields) };
}

async function seed(path, data) {
  const result = await firestore(path, { method: "PATCH", data });
  assert.equal(result.response.ok, true, `failed to seed ${path}`);
  cleanupPaths.add(path);
}

async function signup(label) {
  const response = await fetch(authUrl("signUp"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: `commerce-uat-${label}-${suffix}@example.test`,
      password,
      returnSecureToken: true
    })
  });
  const body = await response.json();
  assert.equal(response.ok, true, `${label} staging signup failed`);
  authUsers.push(body);
  return body;
}

async function worker(path, user, data = {}) {
  const response = await fetch(`${workerBase}${path}`, {
    method: "POST",
    cache: "no-store",
    headers: { authorization: `Bearer ${user.idToken}`, "content-type": "application/json" },
    body: JSON.stringify(data)
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}


if(process.env.SPEAKOUT_COMMERCIAL_STAGING!=="1")throw Error("Explicit isolated staging opt-in is required.");
const HOST="https://speakout-portal-staging.web.app";
for(const file of ["school-commercial.html","js/school-commercial.js","css/pages/school-commercial.css"]){
 const hosted=await fetch(HOST+"/"+file+"?acceptance="+suffix,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)});
 assert.equal(hosted.status,200,"Hosted file missing: "+file);
 assert.deepEqual(Buffer.from(await hosted.arrayBuffer()),await readFile(file),"Hosted candidate differs: "+file);
}
const events=[];
let browser=null;
async function call(user,action,data={},status=200){
 const result=await worker("/v1/school-commercial",user,{action,...data});
 assert.equal(result.response.status,status,action+" unexpected HTTP "+result.response.status);
 assert.match(result.response.headers.get("cache-control")||"",/no-store/,action+" response must explicitly prohibit caching");
 events.push(action+":"+status);return result.body;
}
function plan(schoolId,reference){const path="schoolCommercial/v1/schools/"+schoolId;cleanupPaths.add(path);for(let n=1;n<=5;n++)cleanupPaths.add(path+"/audits/"+n);cleanupPaths.add("schoolCommercial/v1/evidence/"+createHash("sha256").update(reference.toUpperCase().replace(/[^A-Z0-9]/g,"")).digest("hex"));}
const referenceA="SYNTHETIC-A-"+suffix.toUpperCase(),referenceB="SYNTHETIC-B-"+suffix.toUpperCase();
try{
 adminToken=await serviceAccessToken();
 // Sequential creation means failed requests cannot leave undiscovered auth users.
 const seller=await signup("seller"),reviewer=await signup("reviewer"),a=await signup("school-a"),b=await signup("school-b"),student=await signup("student");
 for(const schoolId of [schoolAId,schoolBId])await seed("schools/"+schoolId,{schoolName:"Synthetic commercial acceptance "+schoolId,status:"approved",syntheticFixture:suffix});
 for(const [user,role,schoolId] of [[seller,"super_admin",""],[reviewer,"admin",""],[a,"school_admin",schoolAId],[b,"school_admin",schoolBId],[student,"student",schoolAId]])await seed("users/"+user.localId,{uid:user.localId,email:user.email,role,schoolId,status:"approved",approved:true,schoolVerificationStatus:"verified",syntheticFixture:suffix});
 plan(schoolAId,referenceA);plan(schoolBId,referenceB);
 assert.equal((await call(a,"identity")).schoolId,schoolAId);
 await call(a,"status",{schoolId:schoolBId},403);
 await call(student,"status",{schoolId:schoolAId},403);
 await call(seller,"status",{schoolId:schoolAId,__supportSchoolId:schoolAId},403);
 for(const [user,schoolId,model,reference] of [[a,schoolAId,"cloud",referenceA],[b,schoolBId,"enterprise",referenceB]]){
  const q=await call(seller,"quote",{schoolId,revision:0,model,amountKobo:1234500,supportAmountKobo:model==="enterprise"?100000:0,scope:"Synthetic controlled school agreement: no actual payment or delivery.",termsRef:"SYNTHETIC-TERMS-"+suffix,validDays:1});
  assert.equal(q.pending.state,"offered");
  await call(user,"accept",{revision:0,termsRef:q.pending.termsRef,confirmed:true},409);
  await call(user,"accept",{revision:1,termsRef:q.pending.termsRef,confirmed:true});
  if(model==="enterprise")await call(user,"evidence",{revision:2,paymentReference:referenceA},409);
  await call(user,"evidence",{revision:2,paymentReference:reference});
  const check={schoolId,revision:3,decision:"verify",amountKobo:1234500,paymentReference:reference,confirmed:true,reconciliationRef:"SYNTHETIC-REVIEW-"+suffix};
  await call(seller,"reconcile",check,403);
  await call(reviewer,"reconcile",{...check,amountKobo:1234501},400);
  await call(reviewer,"reconcile",check);
  const active=await call(seller,"activate",{schoolId,revision:4,deliveryRef:"SYNTHETIC-DELIVERY-"+suffix,confirmed:true});
  assert.equal(active.agreement.coverageStatus,model==="cloud"?"active":"licensed");
  if(model==="enterprise")assert.equal(active.agreement.supportStatus,"optional-not-purchased");
  else assert.ok(Date.parse(active.agreement.coverageEndsAt)>Date.now());
  const direct=await firestore("schoolCommercial/v1/schools/"+schoolId,{token:user.idToken});
  assert.equal(direct.response.status,403);
  const directSeller=await firestore("schoolCommercial/v1/schools/"+schoolId,{token:seller.idToken});
  assert.equal(directSeller.response.status,403);
  const unchanged=await firestore("schools/"+schoolId);assert.equal(unchanged.data.status,"approved");
 }
 // Exercise renewal against a single synthetic agreement. An early quote must
 // be refused; only the test-owned staging fixture is backdated to enter the
 // 60-day window. Production time and controls are never overridden.
 const renewalRef="SYNTHETIC-RENEWAL-"+suffix.toUpperCase();
 const recordPath="schoolCommercial/v1/schools/"+schoolAId;
 const quoteInput={schoolId:schoolAId,revision:5,model:"cloud",amountKobo:2345600,scope:"Synthetic renewal, no payment or delivery performed.",termsRef:"SYNTHETIC-RENEW-TERMS-"+suffix,validDays:1};
 await call(seller,"quote",quoteInput,409);
 const current=await firestore(recordPath);
 assert.equal(current.response.status,200);
 assert.equal(current.data.revision,5);
 assert.equal(current.data.agreement.model,"cloud");
 const fixtureSchool=await firestore("schools/"+schoolAId);
 assert.equal(fixtureSchool.data.syntheticFixture,suffix);
 assert.equal(serviceAccount.project_id,"speakout-portal-staging");
 const priorEnd=new Date(Date.now()+30*86400000).toISOString();
 const priorStart=new Date(priorEnd);
 priorStart.setUTCFullYear(priorStart.getUTCFullYear()-1);
 const fixture={...current.data,agreement:{...current.data.agreement,coverageStartsAt:priorStart.toISOString(),periodStartsAt:priorStart.toISOString(),coverageEndsAt:priorEnd}};
 await seed(recordPath,fixture);
 for(let n=6;n<=10;n++)cleanupPaths.add(recordPath+"/audits/"+n);
 cleanupPaths.add("schoolCommercial/v1/evidence/"+createHash("sha256").update(renewalRef.replace(/[^A-Z0-9]/g,"")).digest("hex"));
 const offer=await call(seller,"quote",quoteInput);
 assert.equal(offer.pending.state,"offered");
 assert.equal(offer.agreement.coverageEndsAt,priorEnd);
 assert.equal(offer.agreement.coverageStatus,"active");
 await call(a,"accept",{revision:6,termsRef:offer.pending.termsRef,confirmed:true});
 await call(a,"evidence",{revision:7,paymentReference:referenceA},409);
 await call(a,"evidence",{revision:7,paymentReference:renewalRef});
 await call(reviewer,"reconcile",{schoolId:schoolAId,revision:8,decision:"verify",amountKobo:2345600,paymentReference:renewalRef,confirmed:true,reconciliationRef:"SYNTHETIC-RENEW-REVIEW-"+suffix});
 const beforeRenewal=await call(a,"status");
 assert.equal(beforeRenewal.agreement.coverageEndsAt,priorEnd);
 assert.equal(beforeRenewal.agreement.coverageStatus,"active");
 const renewed=await call(seller,"activate",{schoolId:schoolAId,revision:9,deliveryRef:"SYNTHETIC-RENEW-DELIVERY-"+suffix,confirmed:true});
 const nextEnd=new Date(priorEnd);nextEnd.setUTCFullYear(nextEnd.getUTCFullYear()+1);
 assert.equal(renewed.agreement.coverageStartsAt,priorStart.toISOString());
 assert.equal(renewed.agreement.periodStartsAt,priorEnd);
 assert.equal(renewed.agreement.coverageEndsAt,nextEnd.toISOString());
 assert.equal(renewed.agreement.coverageStatus,"active");
 assert.equal(renewed.revision,10);
 await call(seller,"quote",{...quoteInput,revision:10},409);
 browser=await chromium.launch();
 const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:"dark"});
 const origins=new Set([HOST,workerBase,"https://www.gstatic.com","https://identitytoolkit.googleapis.com","https://securetoken.googleapis.com","https://firestore.googleapis.com","https://firebaseinstallations.googleapis.com"]);
 await context.route("**/*",async route=>{const u=new URL(route.request().url());if(!origins.has(u.origin)||/speaakout-portal|AIzaSyARxKEaNvQhl4ZPKj4ZRxA0boiZJGqNOQ4/.test(u.href+(route.request().postData()||"")))return route.abort();return route.continue();});
 const page=await context.newPage();
 await page.goto(HOST+"/school-commercial.html",{waitUntil:"domcontentloaded"});
 await page.evaluate(async({email,password})=>{const {auth}=await import("/js/firebase-config.js");assertStage();function assertStage(){if(auth.app.options.projectId!=="speakout-portal-staging")throw Error("Wrong environment");}const {signInWithEmailAndPassword}=await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js");await signInWithEmailAndPassword(auth,email,password);},{email:a.email,password});
 await page.locator("#agreement").waitFor({state:"visible",timeout:30000});
 assert.match(await page.locator("#coverage").innerText(),/active/);
 assert.ok(!(await page.locator("#schoolName").innerText()).includes(schoolBId));
 for(const width of [390,768,1440]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await page.screenshot({path:artifactsDir+"/synthetic-cloud-agreement.png",fullPage:true});
 await page.evaluate(async()=>{const {auth}=await import("/js/firebase-config.js");const {signOut}=await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js");await signOut(auth);});
 await page.locator("#agreement").waitFor({state:"hidden",timeout:15000});
 await writeFile(artifactsDir+"/summary.json",JSON.stringify({ok:true,synthetic:true,events,models:["cloud","enterprise"],hostedRenewal:true,hostedUI:true},null,2));
 console.log("Commercial hosted acceptance passed: two models, annual renewal continuity, independent reviewer, duplicate evidence rejection, school isolation, direct rule denial, responsive school agreement and sign-out.");
}finally{
 await browser?.close();
 const tasks=[];
 for(const path of [...cleanupPaths].reverse())tasks.push({label:path,run:()=>firestore(path,{method:"DELETE"})});
 for(const user of authUsers)tasks.push({label:"Synthetic auth user "+user.localId,run:()=>fetch(authUrl("delete"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({idToken:user.idToken})})});
 await runCleanup(tasks,artifactsDir);
}
