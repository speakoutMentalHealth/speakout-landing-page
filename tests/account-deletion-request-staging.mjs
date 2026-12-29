import { chromium } from "playwright";
import { runCleanup } from "./staging-cleanup.mjs";
import assert from "node:assert/strict";
import { createHash, createSign, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const projectId = "speakout-portal-staging";
const apiKey = "AIzaSyAfe0T3E__vQBxZKQHpoiABrSXOfXkh7FA";
const workerBase = "https://speakout-platform-api-staging.speakout-platform-api.workers.dev";
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_FILE;
const artifactsDir = "artifacts/account-deletion-request-staging";

if (!serviceAccountPath) throw new Error("FIREBASE_SERVICE_ACCOUNT_FILE is required.");

const serviceAccount = JSON.parse(await readFile(serviceAccountPath, "utf8"));
assert.equal(serviceAccount.project_id, projectId);

const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const password = `Stage-${randomBytes(18).toString("base64url")}!9a`;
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
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit",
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
      email: `deletion-uat-${label}-${suffix}@example.test`,
      password,
      returnSecureToken: true
    })
  });
  const body = await response.json();
  assert.equal(response.ok, true, `${label} staging signup failed`);
  authUsers.push(body);
  return body;
}

// No email is sent. Only a newly created, uniquely tagged example.test identity
// in the isolated staging project may receive the synthetic verified-email flag.
async function verifySyntheticEmail(user) {
  assert.ok(authUsers.includes(user));
  assert.match(user.email,/^deletion-uat-[a-z]+-[0-9]+-[a-f0-9]{6}@example\.test$/);
  assert.equal(serviceAccount.project_id,"speakout-portal-staging");
  const res=await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:update`,{
    method:"POST",headers:{authorization:"Bearer "+adminToken,"content-type":"application/json"},
    body:JSON.stringify({localId:user.localId,emailVerified:true,returnSecureToken:true})
  });
  if(!res.ok){
    const body=await res.json().catch(()=>({}));
    const status=/^[A-Z_]{1,64}$/.test(body?.error?.status||"")?body.error.status:"UNSPECIFIED";
    // Never log response bodies, tokens, emails or provider credentials.
    throw Error("Stage-only synthetic identity verification rejected: HTTP "+res.status+" ("+status+"). No permission changes attempted.");
  }
  const signin=await fetch(authUrl("signInWithPassword"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:user.email,password,returnSecureToken:true})});
  const fresh=await signin.json();
  assert.equal(signin.ok,true,"Synthetic reauthentication failed.");
  assert.equal(fresh.localId,user.localId);
  assert.equal(JSON.parse(Buffer.from(fresh.idToken.split(".")[1],"base64url")).email_verified,true);
  Object.assign(user,fresh);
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


if(process.env.SPEAKOUT_ACCOUNT_DELETION_REQUEST_STAGING!=="1")throw Error("Explicit isolated staging opt-in required.");
const HOST="https://speakout-portal-staging.web.app";
for(const file of ["account-deletion-request.html","js/account-deletion-request.js"]){
 const response=await fetch(HOST+"/"+file+"?uat="+suffix,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)});
 assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(file));
}
let browser=null;
async function call(user,action,data={},status=200){
 const result=await worker("/v1/account-deletion-request",user,{action,...data});
 assert.equal(result.response.status,status,action+" unexpected HTTP "+result.response.status);
 assert.match(result.response.headers.get("cache-control")||"",/no-store/);
 return result.body;
}
try{
 adminToken=await serviceAccessToken();
 const pending=await signup("pending"),other=await signup("other"),reviewer=await signup("reviewer"),central=await signup("central");
 for(const [user,role,approved] of [[pending,"student",false],[other,"school_admin",true],[reviewer,"volunteer",true],[central,"super_admin",true]])await seed("users/"+user.localId,{uid:user.localId,email:user.email,role,status:approved?"approved":"pending",approved,syntheticFixture:suffix});
 const record="accountDeletionRequests/"+pending.localId;cleanupPaths.add(record);for(let n=1;n<=5;n++)cleanupPaths.add(record+"/audits/"+n);
 const a=(await call(pending,"submit",{confirmed:true,accountId:other.localId})).request;
 assert.equal(a.state,"requested");assert.deepEqual((await call(pending,"submit",{confirmed:true})).request,a);
 assert.equal((await call(other,"status",{accountId:pending.localId})).request,null);
 await call(other,"list",{},403);await call(other,"acknowledge",{accountId:pending.localId,requestId:a.requestId,revision:1},403);
 const grantPath="accountDeletionReviewGrants/"+reviewer.localId;
 const stamp=Date.now();
 const grant={reviewerUid:reviewer.localId,email:reviewer.email,scope:"deletion.request.review",active:true,approvedByUid:central.localId,approvedAt:new Date(stamp-1000).toISOString(),expiresAt:new Date(stamp+3600000).toISOString(),syntheticFixture:suffix};
 await seed(grantPath,grant);
 await call(reviewer,"list",{},403);
 assert.equal((await call(reviewer,"status")).canReview,false);
 await verifySyntheticEmail(reviewer);
 await verifySyntheticEmail(central);
 await call(central,"list",{},403);
 await call(central,"acknowledge",{accountId:pending.localId,requestId:a.requestId,revision:1},403);
 assert.equal((await call(central,"status")).canReview,false);
 assert.equal((await call(reviewer,"status")).canReview,true);
 await call(reviewer,"acknowledge",{accountId:reviewer.localId,requestId:a.requestId,revision:1},403);
 const q=await call(reviewer,"list");assert.ok(q.requests.some(r=>r.accountId===pending.localId&&r.requestId===a.requestId));
 for(const invalid of [{active:false},{expiresAt:new Date(stamp-1).toISOString()},{email:"unrelated@example.test"},{approvedByUid:reviewer.localId}]){
  await seed(grantPath,{...grant,...invalid});
  await call(reviewer,"list",{},403);
  await call(reviewer,"acknowledge",{accountId:pending.localId,requestId:a.requestId,revision:1},403);
 }
 await seed(grantPath,grant);
 const b=(await call(reviewer,"acknowledge",{accountId:pending.localId,requestId:a.requestId,revision:1})).request;
 assert.equal(b.state,"under_review");assert.equal((await call(pending,"status")).request.state,"under_review");
 await call(pending,"withdraw",{requestId:a.requestId,revision:1},409);
 assert.equal((await call(pending,"withdraw",{requestId:a.requestId,revision:2})).request.state,"withdrawn");
 const c=(await call(pending,"submit",{confirmed:true})).request;assert.equal(c.revision,4);
 for(const token of [pending.idToken,other.idToken,reviewer.idToken,central.idToken]){
  for(const path of [record,grantPath]){
   assert.equal((await firestore(path,{token})).response.status,403);
   assert.equal((await firestore(path,{method:"PATCH",data:{syntheticAttempt:true},token})).response.status,403);
  }
 }
 const profile=await firestore("users/"+pending.localId);assert.equal(profile.data.status,"pending");
 browser=await chromium.launch();
 const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:"dark"});
 const origins=new Set([HOST,workerBase,"https://www.gstatic.com","https://identitytoolkit.googleapis.com","https://securetoken.googleapis.com","https://firestore.googleapis.com","https://firebaseinstallations.googleapis.com"]);
 await context.route("**/*",async route=>{const u=new URL(route.request().url());if(!origins.has(u.origin)||/speaakout-portal|AIzaSyARxKEaNvQhl4ZPKj4ZRxA0boiZJGqNOQ4/.test(u.href+(route.request().postData()||"")))return route.abort();return route.continue();});
 const page=await context.newPage();await page.goto(HOST+"/account-deletion-request.html",{waitUntil:"domcontentloaded"});
 await page.evaluate(async({email,password})=>{const {auth}=await import("/js/firebase-config.js");if(auth.app.options.projectId!=="speakout-portal-staging")throw Error("Wrong environment");const {signInWithEmailAndPassword}=await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js");await signInWithEmailAndPassword(auth,email,password);},{email:pending.email,password});
 await page.locator("#agreement").waitFor({state:"visible",timeout:30000});assert.match(await page.locator("#requestStatus").innerText(),new RegExp(c.requestId));assert.equal(await page.locator("#review").isVisible(),false);
 await page.screenshot({path:artifactsDir+"/synthetic-request.png",fullPage:true});
 await page.evaluate(async()=>{const {auth}=await import("/js/firebase-config.js");const {signOut}=await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js");await signOut(auth);});
 await page.locator("#agreement").waitFor({state:"hidden",timeout:15000});assert.equal(await page.locator("#review").isVisible(),false);
 // The real stage browser must independently see the granted reviewer queue;
 // confirm only the newly created synthetic case, never screenshot the queue.
 await page.evaluate(async({email,password})=>{const {auth}=await import("/js/firebase-config.js");if(auth.app.options.projectId!=="speakout-portal-staging")throw Error("Wrong environment");const {signInWithEmailAndPassword}=await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js");await signInWithEmailAndPassword(auth,email,password);},{email:reviewer.email,password});
 await page.locator("#review").waitFor({state:"visible",timeout:30000});
 await page.locator("#load").click();
 const card=page.locator("#requests article").filter({hasText:c.requestId});
 await card.getByRole("button",{name:"Acknowledge review"}).waitFor({state:"visible",timeout:30000});
 await card.getByRole("button",{name:"Acknowledge review"}).click();
 await card.getByText("under review").waitFor({state:"visible",timeout:30000});
 assert.equal((await call(pending,"status")).request.state,"under_review");
 await page.evaluate(async()=>{const {auth}=await import("/js/firebase-config.js");const {signOut}=await import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js");await signOut(auth);});
 await page.locator("#review").waitFor({state:"hidden",timeout:15000});
 assert.equal(await page.locator("#requests article").count(),0);
 console.log("Hosted scoped deletion-review acceptance passed: dedicated verified reviewer, no global administrator fallback, revoked/expired/mismatched/self-approved denial, own-request exclusion, direct grant/request isolation, browser acknowledgment and sign-out, no erasure.");
}finally{
 await browser?.close();
 const tasks=[];for(const path of [...cleanupPaths].reverse())tasks.push({label:path,run:()=>firestore(path,{method:"DELETE"})});
 for(const user of authUsers)tasks.push({label:"Synthetic auth user "+user.localId,run:()=>fetch(authUrl("delete"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({idToken:user.idToken})})});
 await runCleanup(tasks,artifactsDir);
}
