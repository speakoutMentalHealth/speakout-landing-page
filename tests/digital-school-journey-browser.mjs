// Isolated browser acceptance: actual auth/navigation/workspace and progression handler,
// with a synthetic in-memory identity store and reviewer evidence. No external network or live writes.
import {chromium} from "playwright";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {communityProgressionRoute,LEVELS} from "../workers/platform-api/src/community-progression.js";
const origin="https://speakout-portal-staging.web.app",worker="https://speakout-platform-api-staging.speakout-platform-api.workers.dev",root=resolve(new URL("..",import.meta.url).pathname);
const prefix="communityAcademic/v1/",uid="demo-ada",version="demo-reviewed-v1",school="demo-centre",now=10000,grade="primary-1";
const env={FIREBASE_PROJECT_ID:"speakout-portal-staging",COMMUNITY_PROGRESSION_SYNTHETIC_PILOT:"true"};
const output=process.env.SCHOOL_CAPTURE_DIR,manifest={};
if(output)await mkdir(output,{recursive:true});
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json",".woff2":"font/woff2"};
const db=new Map(),get=async k=>structuredClone(db.get(k)??null),set=async(k,v)=>db.set(k,structuredClone(v));
let queue=Promise.resolve();
const transaction=fn=>{const job=queue.then(async()=>{const writes=[];const result=await fn({get,set:(k,v)=>writes.push([k,v])});for(const [k,v]of writes)await set(k,v);return result;});queue=job.catch(()=>{});return job;};
const digest=async v=>createHash("sha256").update(v).digest("hex"),call=(action,data={},actor=uid)=>communityProgressionRoute({path:"/v1/community-progression/"+action,data,user:{uid:actor},env,now,transaction,digest,normalizeRegistration:v=>String(v).trim().toUpperCase()});
const policy=g=>({grade:g,version,approved:true,sourceCommit:"a".repeat(40),assessmentMode:g.startsWith("nursery-")?"observation":"exam",minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60,terms:[1,2,3].map(term=>({term,lessons:["math-counting-"+term],assignments:["math-practice-"+term],subjects:["math"]}))});
for(const g of LEVELS)await set(prefix+"progressionPolicies/"+g+"--"+version,policy(g));
await set("users/reviewer-a",{role:"super_admin",status:"approved",syntheticOnly:true});
await set("users/reviewer-b",{role:"super_admin",status:"approved",syntheticOnly:true});
const config=`const user=()=>({uid:"demo-ada",email:"ada@example.test",providerData:[],getIdToken:async()=>"demo-ada"});export const auth={currentUser:sessionStorage.getItem("fixture-auth")==="1"?user():null,app:{options:{projectId:"speakout-portal-staging"}}},db={app:auth.app},app=auth.app;const watchers=new Set();export function watch(cb){watchers.add(cb);queueMicrotask(()=>cb(auth.currentUser));return ()=>watchers.delete(cb)};export function signedIn(){auth.currentUser=user();sessionStorage.setItem("fixture-auth","1");for(const cb of watchers)cb(auth.currentUser);return {user:auth.currentUser}};export function signedOut(){auth.currentUser=null;sessionStorage.removeItem("fixture-auth");for(const cb of watchers)cb(null)};`;
const authsdk=`import {watch,signedIn,signedOut} from "${origin}/js/firebase-config.js";export const onAuthStateChanged=(a,cb)=>watch(cb),createUserWithEmailAndPassword=async()=>signedIn(),signInWithEmailAndPassword=async()=>signedIn(),signOut=async()=>signedOut(),deleteUser=async()=>signedOut(),setPersistence=async()=>{},sendPasswordResetEmail=async()=>{},browserSessionPersistence="session",browserLocalPersistence="local";export class GoogleAuthProvider{};export const signInWithPopup=async()=>{throw Error("Not used by fixture")};`;
const firestore=`export const doc=(db,c,id)=>c+"/"+id,serverTimestamp=()=>10000;const snap=v=>({exists:()=>!!v,data:()=>v,metadata:{fromCache:false,hasPendingWrites:false}});export const getDoc=async ref=>snap(await window.fixtureGet(ref)),getDocFromServer=getDoc;export const runTransaction=async(db,fn)=>{const writes=[];await fn({get:getDoc,set:(k,v)=>writes.push([k,v])});for(const [k,v]of writes)await window.fixtureSet(k,v)};`;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
try{
 const ctx=await browser.newContext({viewport:{width:412,height:820},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:"block"});
 await ctx.exposeFunction("fixtureGet",get);await ctx.exposeFunction("fixtureSet",set);
 await ctx.route("**/*",async route=>{
  const u=new URL(route.request().url()),p=u.pathname;
  const cors={"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"Authorization, Content-Type","cache-control":"no-store"};
  if(u.origin==="https://www.gstatic.com"&&p.endsWith("firebase-auth.js"))return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:authsdk});
  if(u.origin==="https://www.gstatic.com"&&p.endsWith("firebase-firestore.js"))return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:firestore});
  if(u.origin===worker){if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers:cors});
    try{assert.equal(route.request().headers().authorization,"Bearer "+uid);const result=await call(p.split("/").at(-1),route.request().postDataJSON());return route.fulfill({headers:cors,json:result});}catch(e){return route.fulfill({status:e.status||500,headers:cors,json:{error:e.message}});}
  }
  if(u.origin!==origin)return route.abort();
  if(p==="/js/firebase-config.js")return route.fulfill({contentType:"text/javascript",body:config});
  if(p==="/js/account-session.js")return route.fulfill({contentType:"text/javascript",body:"export const loginUrl='auth.html#login';export const logoutSession=async()=>{};"});
  if(p==="/js/learner-appearance.js")return route.fulfill({contentType:"text/javascript",body:"export const enhanceAppearance=()=>{};"});
  if(p==="/js/platform-api.js")return route.fulfill({contentType:"text/javascript",body:"export const onboardingApi={notifyRegistration:async()=>({email:{status:'accepted'}})};"});
  if(!/^\/(?:[a-z0-9_.-]+\/)*[a-z0-9_.-]+$/i.test(p)||p.includes(".."))return route.abort();
  try{return route.fulfill({contentType:types[extname(p)]||"application/octet-stream",body:await readFile(resolve(root,p.slice(1)))});}catch{return route.fulfill({status:404});}
 });
 const page=await ctx.newPage();page.on("pageerror",e=>console.log("Page:",e.message));
 const shot=async(name,target=null,tap=false)=>{
  let point=null;if(target){await target.waitFor({state:"visible"});await target.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));const b=await target.boundingBox();if(tap&&b)point={x:b.x+b.width/2,y:b.y+b.height/2};}
  await page.waitForTimeout(150);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+": overflow");
  if(output){await page.screenshot({path:resolve(output,name+".png"),animations:"disabled"});manifest[name]={point};}console.log("PASS",name);
 };
 await page.goto(origin+"/school-without-walls.html");const enroll=page.getByRole("link",{name:"Enroll as a student"}),sign=page.getByRole("link",{name:"Sign in as a student"});
 await page.getByRole("heading",{name:"Welcome to SpeakOut Digital School."}).waitFor();assert.equal(await page.getByText("Open Learning",{exact:true}).count(),0);assert.ok(await sign.isVisible());
 await shot("01-campus",page.locator("#welcome-title"));await shot("02-enroll",enroll,true);await enroll.click();
 await page.locator("body[data-school-entry]").waitFor();assert.equal(await page.locator("#role").inputValue(),"student");
 await page.locator("#firstName").fill("Ada");await page.locator("#lastName").fill("Example");await page.locator("#email").fill("ada@example.test");await page.locator("#location").fill("Nasarawa");await shot("03-details",page.locator("#firstName"));
 await page.getByRole("button",{name:"Continue",exact:true}).click();await page.locator("#schoolRequestedGrade").selectOption(grade);assert.ok(page.url().includes("grade%3Dprimary-1"));await shot("04-class",page.locator("#schoolRequestedGrade"),true);
 await page.getByRole("button",{name:"Continue",exact:true}).click();await page.locator("#password").fill("DemoOnly-Pass123");await page.locator("#confirmPassword").fill("DemoOnly-Pass123");await page.locator("#terms").check();await shot("05-security",page.locator("#registerForm button[type=submit]"),true);
 await page.locator("#registerForm button[type=submit]").click();await page.getByText(/Account created successfully/).waitFor();assert.equal((await get("users/"+uid)).status,"pending");await shot("06-pending",page.locator("#regMsg"));
 // Deliberate synthetic reviewer action. No real approval or student record is written.
 await set("users/"+uid,{...await get("users/"+uid),status:"approved",approved:true,syntheticOnly:true});
 await page.getByRole("link",{name:"Sign in after approval"}).click();await page.locator("#loginEmail").fill("ada@example.test");await page.locator("#loginPassword").fill("DemoOnly-Pass123");await shot("07-signin",page.locator("#loginForm button[type=submit]"),true);
 await page.locator("#loginForm button[type=submit]").click();await page.waitForURL("**/structured-school.html?account=1&grade=primary-1");
 await page.getByLabel("Requested class").waitFor();assert.equal(await page.getByLabel("Requested class").inputValue(),grade);await page.getByLabel("Age band").selectOption("adult");await shot("08-placement",page.getByRole("button",{name:"Submit placement request"}),true);
 await page.getByRole("button",{name:"Submit placement request"}).click();await page.getByText("Placement request received. It has not enrolled you or unlocked assessment credit.",{exact:true}).waitFor();await shot("09-review",page.locator(".ss-placement-card"));
 const appPath=prefix+"structuredApplications/"+uid;
 await call("admission-approve",{studentId:uid,requestId:(await get(appPath)).requestId,safeguard:"adult-verified",consentRef:""},"reviewer-a");
 assert.equal((await get(appPath)).status,"admitted");
 // Seed an approved placement grant in the fixture, representing the independent centre/consent review.
 // The real operator-place validation is tested separately; this video does not claim live approval.
 await set(prefix+"progressionGrants/"+uid,{uid,initialGrade:grade,version,schoolId:school,active:true,syntheticOnly:true,expiresAt:now+100000});
 await page.getByRole("button",{name:"Refresh records"}).click();await page.getByRole("button",{name:"Confirm approved enrolment"}).waitFor();await shot("10-approved",page.getByRole("button",{name:"Confirm approved enrolment"}),true);
 await page.getByRole("button",{name:"Confirm approved enrolment"}).click();await page.getByText("Primary 1 · Term 1",{exact:true}).waitFor();await shot("11-term-one",page.locator(".ss-academic-card"));
 const lesson={grade,version,term:1,lessonId:"math-counting-1"};
 await call("private-lesson-propose",{...lesson,sourceCommit:"a".repeat(40),reviewRef:"demo-lesson-review",body:{title:"Mathematics · Counting objects",sections:[{heading:"Learning objective",text:"Count a group of objects from 1 to 10 and connect the number to the quantity."},{heading:"Worked example",text:"Ada has 3 pencils. Her teacher gives her 2 more. Count them together: 1, 2, 3, 4, 5. Ada now has 5 pencils."},{heading:"Practice",text:"Count 4 books and 3 more books. How many books altogether? Explain your answer to your facilitator."}]}},"reviewer-a");
 await call("private-lesson-approve",lesson,"reviewer-b");
 await page.getByRole("button",{name:"Open private lesson"}).click();await page.getByRole("heading",{name:"Mathematics · Counting objects"}).waitFor();await shot("12-lesson",page.getByRole("heading",{name:"Mathematics · Counting objects"}));assert.ok(await page.getByRole("dialog",{name:"Private lesson classroom"}).isVisible());await page.getByRole("dialog").getByRole("button",{name:"Exit class"}).first().click();assert.equal(await page.getByRole("dialog").isVisible(),false);
 await page.getByLabel("Report math-counting-1").check();await page.getByText("Required lessons · 1/1 reported").waitFor();await page.getByLabel("Report math-practice-1").check();await page.getByText("Required assignments · 1/1 reported").waitFor();await shot("13-report",page.getByText("Required assignments · 1/1 reported"));
 assert.ok(await page.getByRole("button",{name:"Advance when verified"}).isDisabled());await shot("14-locked",page.locator(".ss-assessment-result"));
 // Evidence from a separate synthetic reviewer, not a learner-supplied score.
 const verify=async term=>{await set(prefix+"progressionSubmissions/"+uid+"/records/"+grade+"--"+version+"--"+term,{status:"approved"});return set(prefix+"progressionEvidence/"+uid+"/records/"+grade+"--"+version+"--"+term,{uid,grade,version,term,status:"verified",syntheticOnly:true,reviewId:"review-"+term,verifiedBy:"reviewer-b",completedLessons:["math-counting-"+term],submittedAssignments:["math-practice-"+term],subjectScores:{math:85},continuousScores:{math:80},examReleased:true,examResultId:"exam-"+term,examScore:85,...(term===3?{promotionReleased:true,promotionScore:88,promotionResultId:"promotion-exam"}:{})});};
 await verify(1);await page.getByRole("button",{name:"Refresh records"}).click();await page.getByText("Verified requirements met. You are eligible to advance.").waitFor();await shot("15-verified",page.locator(".ss-assessment-result"),true);
 await page.getByRole("button",{name:"Advance when verified"}).click();await page.getByText("Primary 1 · Term 2",{exact:true}).waitFor();await shot("16-term-two",page.locator(".ss-academic-card"));
 await verify(2);await call("advance",{grade,term:2});await verify(3);await page.getByRole("button",{name:"Refresh records"}).click();await page.getByText("Primary 1 · Term 3",{exact:true}).waitFor();await shot("17-term-three",page.locator(".ss-assessment-result"),true);
 await page.getByRole("button",{name:"Advance when verified"}).click();await page.getByText("Primary 2 · Term 1",{exact:true}).waitFor();await shot("18-promoted",page.locator(".ss-academic-card"));
 assert.equal((await call("status")).record.grade,"primary-2");assert.equal((await call("status")).record.term,1);
 await page.goto(origin+"/school-without-walls.html");await shot("19-resources",page.locator(".school-resources"));
 // Responsive layout of the actual public entrance at all widths.
 for(const width of [320,390,820,1440]){const wide=await ctx.newPage();await wide.setViewportSize({width,height:844});await wide.goto(origin+"/school-without-walls.html");assert.ok(await wide.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"campus width "+width);await wide.close();}
 if(output)await writeFile(resolve(output,"manifest.json"),JSON.stringify(manifest,null,2));
 console.log("PASS: real UI and real local academic handler, pending registration, class preference, learner reporting, verified term advancement, next-class lock, no external writes.");
 await ctx.close();
}finally{await browser.close();}
