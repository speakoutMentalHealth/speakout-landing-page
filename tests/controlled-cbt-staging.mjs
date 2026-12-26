import { runCleanup } from "./staging-cleanup.mjs";
import assert from "node:assert/strict";
import { createHash, createSign, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const projectId = "speakout-portal-staging";
const apiKey = "AIzaSyAfe0T3E__vQBxZKQHpoiABrSXOfXkh7FA";
const workerBase = "https://speakout-platform-api-staging.speakout-platform-api.workers.dev";
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_FILE;
const artifactsDir = "artifacts/controlled-cbt-staging";

if (!serviceAccountPath) throw new Error("FIREBASE_SERVICE_ACCOUNT_FILE is required.");

const serviceAccount = JSON.parse(await readFile(serviceAccountPath, "utf8"));
assert.equal(serviceAccount.project_id, projectId);

const suffix = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const password = `Stage-${randomBytes(18).toString("base64url")}!9a`;
const schoolAId = `school-a-${suffix}`;
const schoolBId = `school-b-${suffix}`;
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
      email: `cbt-uat-${label}-${suffix}@example.test`,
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
    headers: { authorization: `Bearer ${user.idToken}`, "content-type": "application/json" },
    body: JSON.stringify(data)
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
}


const root = "examSchools/" + schoolAId;
const bankId = "controlled-bank";
const examId = "controlled-exam";
const examPath = root + "/exams/" + examId;
const digest = value => createHash("sha256").update(value).digest("hex");
const sleepUntil = async at => { await new Promise(resolve => setTimeout(resolve, Math.max(0, at - Date.now()))); };
if (process.env.SPEAKOUT_CONTROLLED_CBT_STAGING !== "1") throw new Error("Explicit staging test opt-in is required.");
await mkdir(artifactsDir, {recursive:true});
let fixtureReady = false;
let student;
const events = [];
const call = async (user, action, data = {}, status = 200) => {
  const result = await worker("/v1/exams/" + action, user, {examId, ...data});
  assert.equal(result.response.status, status, action + " unexpected HTTP status");
  assert.match(result.response.headers.get("cache-control") || "", /no-store/);
  events.push(action + ":" + status);
  return result.body;
};
try {
  adminToken = await serviceAccessToken();
  const [teacher, administrator, candidate, parent, outsider, wrongClass] = await Promise.all(
    ["teacher","administrator","candidate","parent","outsider","wrong-class"].map(signup));
  student = candidate;
  for (const schoolId of [schoolAId, schoolBId]) await seed("schools/" + schoolId, {
    schoolName:"Synthetic controlled CBT " + suffix, status:"approved", syntheticFixture:suffix
  });
  fixtureReady = true;
  for (const [user, role, schoolId, registrationNumber] of [
    [teacher,"teacher",schoolAId,""],[administrator,"school_admin",schoolAId,""],
    [candidate,"student",schoolAId,"CBT1"],[parent,"parent",schoolAId,""],
    [outsider,"school_admin",schoolBId,""],[wrongClass,"student",schoolAId,"CBT2"]
  ]) {
    await seed("users/" + user.localId, {uid:user.localId,email:user.email,role,schoolId,status:"approved",
      approved:true,schoolVerificationStatus:"verified",registrationNumber,syntheticFixture:suffix});
    if (registrationNumber) await seed("schoolStudentRoster/" + digest(schoolId + ":" + registrationNumber), {
      schoolId,linkedUserId:user.localId,classLevel:user === candidate ? "JSS 2" : "JSS 1",
      status:"active",linkedUserStatus:"approved",syntheticFixture:suffix
    });
  }
  const linkPath = "parentStudentLinks/" + digest(parent.localId + ":" + candidate.localId);
  const questions = [
    {question:"Which answer is even?",options:["3","4"],answer:1,points:2},
    {type:"multiple",question:"Select both even numbers.",options:["2","3","4"],correct:[0,2],points:3},
    {type:"true_false",question:"A square has four sides.",answer:0},
    {type:"theory",question:"Explain your choice.",points:4}
  ];
  // Register only paths under this run's unguessable isolated school namespace.
  for (const path of [root+"/banks/"+bankId,examPath,examPath+"/private/paper",examPath+"/private/key",
    examPath+"/attempts/"+candidate.localId,examPath+"/attempts/"+wrongClass.localId,
    root+"/candidateResults/"+candidate.localId+"/records/"+examId]) cleanupPaths.add(path);
  await call(teacher,"context");
  await call(teacher,"import-bank",{bankId,title:"Synthetic mathematics",questions});
  const opensAt = Date.now()+30000;
  const closesAt = opensAt+65000;
  await call(teacher,"create",{bankId,title:"Synthetic controlled CBT",classLevel:"JSS 2",opensAt,closesAt,minutes:1,count:4});
  await call(teacher,"approve",{},403);
  await call(outsider,"approve",{schoolId:schoolAId},404);
  const {key} = await call(administrator,"approve");
  assert.match(key,/^[a-f0-9-]{36}$/);
  await call(candidate,"start",{key},409);
  await sleepUntil(opensAt+1000);
  await call(candidate,"start",{key:"00000000-0000-0000-0000-000000000000"},403);
  await call(wrongClass,"start",{key},403);
  const attempt = await call(candidate,"start",{key});
  assert.equal(attempt.questions.length,4);
  assert.ok(attempt.questions.every(q => Object.keys(q).every(k => ["type","question","points","options"].includes(k))));
  assert.ok(!JSON.stringify(attempt).includes(key));
  const directPaper = await firestore(examPath+"/private/paper",{token:candidate.idToken});
  assert.equal(directPaper.response.status,403,"Candidate can read the private paper directly");
  const directKey = await firestore(examPath+"/private/key",{token:candidate.idToken});
  assert.equal(directKey.response.status,403,"Candidate can read the private key directly");
  const keys = {single:1,multiple:[2,0],true_false:0,theory:"A synthetic explanation."};
  const answers = Object.fromEntries(attempt.questions.map((q,i) => [i,keys[q.type]]));
  const saved = await call(candidate,"save",{revision:0,operationId:"save-1",answers});
  assert.equal(saved.revision,1);
  const resumed = await call(candidate,"resume");
  assert.deepEqual(resumed.answers,saved.answers);
  await call(candidate,"save",{revision:0,operationId:"stale",answers},409);
  const submitted = await call(candidate,"submit",{revision:1,answers});
  assert.equal(submitted.status,"submitted");
  assert.equal(submitted.result,null);
  assert.equal(submitted.questions,undefined);
  assert.equal((await call(candidate,"submit",{revision:1,answers})).status,"submitted");
  await call(candidate,"result",{},404);
  await call(teacher,"theory",{studentId:candidate.localId},409);
  await call(outsider,"monitor",{schoolId:schoolAId},404);
  await sleepUntil(closesAt+1000);
  const {theory} = await call(teacher,"theory",{studentId:candidate.localId});
  assert.equal(theory.length,1);
  await call(teacher,"grade",{studentId:candidate.localId,marks:{[theory[0].position]:3}});
  await call(administrator,"release-result",{studentId:candidate.localId},409);
  await call(candidate,"result",{},404);
  await call(administrator,"approve-result",{studentId:candidate.localId});
  await call(administrator,"release-result",{studentId:candidate.localId});
  const {result} = await call(candidate,"result");
  assert.equal(result.score,9);
  assert.equal(result.maximum,10);
  await call(parent,"result",{studentId:candidate.localId},403);
  await seed(linkPath,{parentId:parent.localId,studentId:candidate.localId,schoolId:schoolAId,status:"approved",syntheticFixture:suffix});
  assert.equal((await call(parent,"result",{studentId:candidate.localId})).result.score,9);
  const report = await call(candidate,"report-card");
  assert.ok(report.results.some(row => row.score === 9 && row.maximum === 10));
  await writeFile(artifactsDir+"/summary.json",JSON.stringify({ok:true,synthetic:true,events,scoreVerified:true},null,2));
  console.log("Controlled staging CBT completed: independent approval, schedule, private keys, resume, stale rejection, grading, release, linked parent and school isolation.");
} finally {
  const tasks = [];
  if (fixtureReady) {
    try {
      const audit = await firestore(root+"/audit?pageSize=100");
      assert.equal(audit.response.ok,true,"Synthetic audit discovery failed");
      assert.ok(!audit.body.nextPageToken,"Synthetic audit exceeds cleanup bound");
      const actorIds = new Set(authUsers.map(user => user.localId));
      for (const document of audit.body.documents || []) {
        const path = document.name.split("/documents/")[1];
        assert.match(path,new RegExp("^"+root+"/audit/[a-f0-9-]{36}$"));
        assert.ok(actorIds.has(decodedFields(document.fields).actorUid),"Foreign audit actor");
        cleanupPaths.add(path);
      }
    } catch (error) { tasks.push({label:"Synthetic audit discovery",run:async()=>{throw error;}}); }
  }
  for (const path of [...cleanupPaths].reverse()) tasks.push({label:path,run:()=>firestore(path,{method:"DELETE"})});
  for (const user of authUsers) tasks.push({label:"Synthetic auth user "+user.localId,run:()=>fetch(authUrl("delete"),{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({idToken:user.idToken})})});
  await runCleanup(tasks,artifactsDir);
}
