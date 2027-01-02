// Real mobile application + real assessment route handlers in an isolated fictional learner journey.
// Simplified synthetic curriculum and approved test fixtures only. No external network or live writes.
import {chromium} from "playwright";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {fixture,ROOT as prefix,uid,version,school,consent,author,reviewer,grant,enrol,sourceCommit} from "./automated-academics-fixture.mjs";
import assert from "node:assert/strict";

const origin="https://speakout-portal-staging.web.app",worker="https://speakout-platform-api-staging.speakout-platform-api.workers.dev",root=resolve(new URL("..",import.meta.url).pathname);
const grade="ss-1",nextGrade="ss-2";
const output=process.env.SCHOOL_CAPTURE_DIR,manifest={};
if(output)await mkdir(output,{recursive:true});
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json",".woff2":"font/woff2"};
const f=await fixture(grade),learner=f.db.get("users/"+uid),get=async k=>structuredClone(f.db.get(k)??null),set=async(k,v)=>f.put(k,v),call=(a,d={},actor=uid)=>f.call(a,d,actor);
// Synthetic centre/consent setup is in memory; direct application and placement use genuine routes.
for(const path of ["users/"+uid,prefix+"structuredApplications/"+uid,grant,enrol])f.db.delete(path);
const samplePolicy={assessmentMode:"exam",minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60,terms:[1,2,3].map(term=>({term,lessons:["linear-equations-"+term],assignments:["algebra-practice-"+term],subjects:["math"]}))};
const bank=(slot,t)=>({durationMinutes:5,forms:[0,1].map(i=>{const x=4+t+i;return {questions:[{id:"q-"+i,prompt:"Solve for x: x + "+(i+2)+" = "+(x+i+2),options:[String(x),String(x+1),String(x+2)],correct:0,topic:"Solving linear equations",explanation:"Subtract the same number from both sides of the equation."}]};})});
for(const g of [grade,nextGrade]){
 await call("operator-policy-propose",{grade:g,version,sourceCommit,reviewRef:"synthetic-demo-policy",policy:samplePolicy},author);
 await call("operator-policy-approve",{grade:g,version},reviewer);
 for(const t of (g===grade?[1,2,3]:[1])){
  const fields={grade:g,version,term:t},lessonId="linear-equations-"+t;
  const proposed=await call("auto-plan-propose",{...fields,reviewRef:"synthetic-demo-plan"},author);
  await call("auto-plan-approve",fields,reviewer);
  await call("private-lesson-propose",{...fields,lessonId,sourceCommit,reviewRef:"synthetic-demo-lesson",body:{title:"Mathematics · Linear equations",sections:[{heading:"Learning objective",text:"Solve a simple linear equation by keeping both sides balanced."},{heading:"Worked example",text:"If x + 3 = 8, subtract 3 from both sides. Then x = 5. Check: 5 + 3 = 8."},{heading:"Practice",text:"Solve x + 4 = 11. Check your answer by substituting it into the original equation."}]}},author);
  await call("private-lesson-approve",{...fields,lessonId},reviewer);
  for(const slot of proposed.slots){await call("auto-bank-propose",{...fields,slot,reviewRef:"synthetic-demo-bank",bank:bank(slot,t)},author);await call("auto-bank-approve",{...fields,slot},reviewer);}
 }
}
const config=`const user=()=>({uid:"learner-auto",email:"ada@example.test",providerData:[],getIdToken:async()=>"learner-auto"});export const auth={currentUser:sessionStorage.getItem("fixture-auth")==="1"?user():null,app:{options:{projectId:"speakout-portal-staging"}}},db={app:auth.app},app=auth.app;const watchers=new Set();export function watch(cb){watchers.add(cb);queueMicrotask(()=>cb(auth.currentUser));return ()=>watchers.delete(cb)};export function signedIn(){auth.currentUser=user();sessionStorage.setItem("fixture-auth","1");for(const cb of watchers)cb(auth.currentUser);return {user:auth.currentUser}};export function signedOut(){auth.currentUser=null;sessionStorage.removeItem("fixture-auth");for(const cb of watchers)cb(null)};`;
const authsdk=`import {watch,signedIn,signedOut} from "${origin}/js/firebase-config.js";export const onAuthStateChanged=(a,cb)=>watch(cb),createUserWithEmailAndPassword=async()=>signedIn(),signInWithEmailAndPassword=async()=>signedIn(),signOut=async()=>signedOut(),deleteUser=async()=>signedOut(),setPersistence=async()=>{},sendPasswordResetEmail=async()=>{},browserSessionPersistence="session",browserLocalPersistence="local";export class GoogleAuthProvider{};export const signInWithPopup=async()=>{throw Error("Not used by fixture")};`;
const firestore=`export const doc=(db,c,id)=>c+"/"+id,serverTimestamp=()=>10000;const snap=v=>({exists:()=>!!v,data:()=>v,metadata:{fromCache:false,hasPendingWrites:false}});export const getDoc=async ref=>snap(await window.fixtureGet(ref)),getDocFromServer=getDoc;export const runTransaction=async(db,fn)=>{const writes=[];await fn({get:getDoc,set:(k,v)=>writes.push([k,v])});for(const [k,v]of writes)await window.fixtureSet(k,v)};`;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:"block"});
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
 await page.getByRole("button",{name:"Continue",exact:true}).click();await page.locator("#schoolRequestedGrade").selectOption(grade);assert.ok(page.url().includes("grade%3Dss-1"));await shot("04-class",page.locator("#schoolRequestedGrade"),true);
 await page.getByRole("button",{name:"Continue",exact:true}).click();await page.locator("#password").fill("DemoOnly-Pass123");await page.locator("#confirmPassword").fill("DemoOnly-Pass123");await page.locator("#terms").check();await shot("05-security",page.locator("#registerForm button[type=submit]"),true);
 await page.locator("#registerForm button[type=submit]").click();await page.getByText(/Account created successfully/).waitFor();assert.equal((await get("users/"+uid)).status,"pending");await shot("06-pending",page.locator("#regMsg"));
 // Deliberate synthetic reviewer action. No real approval or student record is written.
 await set("users/"+uid,{...await get("users/"+uid),status:"approved",approved:true,syntheticOnly:true});
 await page.getByRole("link",{name:"Sign in after approval"}).click();await page.locator("#loginEmail").fill("ada@example.test");await page.locator("#loginPassword").fill("DemoOnly-Pass123");await shot("07-signin",page.locator("#loginForm button[type=submit]"),true);
 await page.locator("#loginForm button[type=submit]").click();await page.waitForURL("**/structured-school.html?account=1&grade=ss-1");
 await page.getByLabel("Requested class").waitFor();assert.equal(await page.getByLabel("Requested class").inputValue(),grade);await page.getByLabel("Age band").selectOption("adult");await shot("08-placement",page.getByRole("button",{name:"Submit placement request"}),true);
 await page.getByRole("button",{name:"Submit placement request"}).click();await page.getByText("Placement request received. It has not enrolled you or unlocked assessment credit.",{exact:true}).waitFor();await shot("09-review",page.locator(".ss-placement-card"));
 const appPath=prefix+"structuredApplications/"+uid;
 await call("admission-approve",{studentId:uid,requestId:(await get(appPath)).requestId,safeguard:"adult-verified",consentRef:""},author);
 assert.equal((await get(appPath)).status,"admitted");
 // Seed only the synthetic verified centre identity after the genuine direct admission.
 await set("users/"+uid,{...await get("users/"+uid),...learner,syntheticOnly:true});
 await set(prefix+"consents/"+consent,{...await get(prefix+"consents/"+consent),verifiedBy:reviewer});
 await call("operator-place",{grade,version,studentId:uid,schoolId:school,placementRef:"synthetic-centre-review",expiresAt:20000000},author);
 await page.getByRole("button",{name:"Refresh records"}).click();
 await page.getByRole("button",{name:"Confirm approved enrolment"}).waitFor();
 await shot("10-approved",page.getByRole("button",{name:"Confirm approved enrolment"}),true);
 await page.getByRole("button",{name:"Confirm approved enrolment"}).click();
 await page.getByText("SS 1 · Term 1",{exact:true}).waitFor();
 await f.admit();await page.getByRole("button",{name:"Refresh records"}).click();
 await page.locator(".da-hero").waitFor();await shot("11-term-one",page.locator(".da-hero"));
 const group=(name)=>page.locator(".da-group").filter({has:page.locator("summary").getByText(name,{exact:true})});
 const start=(name,button="Start")=>group(name).getByRole("button",{name:button,exact:true});
 const result=page.locator(".da-result");
 const answer=async(correct=true)=>{await page.getByRole("radio").nth(correct?0:1).check();await page.getByRole("button",{name:"Submit assessment",exact:true}).click();await result.waitFor();};
 const back=async()=>{await page.getByRole("button",{name:"Return to my learning",exact:true}).click();await page.locator(".da-hero").waitFor();};
 async function pass(name,shotName){await start(name).click();await page.getByRole("radio").first().waitFor();if(shotName)await shot(shotName,page.locator(".da-question"));await answer();assert.match(await result.innerText(),/100%/);}
 await group("Lesson checkpoints").getByRole("button",{name:"Read lesson"}).click();
 await page.getByRole("heading",{name:"Mathematics · Linear equations"}).waitFor();
 await shot("12-lesson",page.locator(".da-reader"));await page.getByRole("button",{name:"Close lesson"}).click();
 await pass("Lesson checkpoints","13-checkpoint");await shot("14-checkpoint-result",result);await back();
 await pass("Assignments","15-assignment");await shot("16-assignment-result",result);await back();
 await start("Continuous assessment").click();await page.getByRole("radio").first().check();
 await page.getByRole("button",{name:"Save & return"}).click();
 await start("Continuous assessment","Resume").click();assert.ok(await page.getByRole("radio").first().isChecked());
 await shot("17-CA-resume",page.locator(".da-attempt-header"));await answer();await back();
 await start("Subject CBTs").click();await shot("18-CBT",page.locator(".da-question"));await answer(false);
 assert.match(await result.innerText(),/0%/);await shot("19-failed-CBT",result);
 assert.ok(await page.getByText(/Formal CBT answer keys remain protected/).isVisible());
 await shot("20-feedback",page.locator(".da-feedback"));f.advanceTime(60001);await back();
 await start("Subject CBTs","Retake").click();await shot("21-retake",page.locator(".da-question"));await answer();
 assert.match(await result.innerText(),/100%/);await shot("22-retake-result",result);await back();
 await pass("Term examination","23-term-exam");
 await page.getByText("Next stage unlocked").waitFor();await shot("24-term-unlocked",result);
 await page.getByRole("button",{name:"Continue to next stage"}).click();await page.getByRole("heading",{name:"SS 1 · Term 2"}).waitFor();await shot("25-term-two",page.locator(".da-hero"));
 // Time-compressed montage: actual independently reviewed synthetic assessment forms are submitted using the actual route.
 // The video must explicitly acknowledge elapsed study time and the intentionally reduced sample syllabus.
 for(const {id:slot} of (await call("auto-status")).slots){const a=await f.start(grade,2,slot);await f.submit(grade,2,slot,a.attemptId,[0]);}
 await page.getByRole("button",{name:"Refresh records"}).click();await page.getByRole("heading",{name:"SS 1 · Term 3"}).waitFor();await shot("26-term-three",page.locator(".da-hero"));
 for(const {id:slot} of (await call("auto-status")).slots.filter(x=>x.id!=="promotion-exam")){const a=await f.start(grade,3,slot);await f.submit(grade,3,slot,a.attemptId,[0]);}
 await page.getByRole("button",{name:"Refresh records"}).click();
 await pass("Promotion examination","27-promotion-exam");await page.getByText("Next stage unlocked").waitFor();await shot("28-promotion-result",result);
 await page.getByRole("button",{name:"Continue to next stage"}).click();await page.getByRole("heading",{name:"SS 2 · Term 1"}).waitFor();await shot("29-promoted",page.locator(".da-hero"));
 assert.equal((await call("auto-status")).record.grade,nextGrade);
 await page.getByLabel("Select a class and term for results").selectOption("ss-1|1");await page.getByRole("button",{name:"View results"}).click();await page.locator(".da-summary").getByText(/Subject average/).last().waitFor();await shot("30-history",page.getByRole("heading",{name:"My academic results"}));
 await assert.rejects(call("access",{grade:"ss-3",term:1}),{status:403});
 await page.goto(origin+"/school-without-walls.html");await shot("31-resources",page.locator(".school-resources"));
 // Responsive layout of the actual public entrance at all widths.
 for(const width of [320,390,820,1440]){const wide=await ctx.newPage();await wide.setViewportSize({width,height:844});await wide.goto(origin+"/school-without-walls.html");assert.ok(await wide.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"campus width "+width);await wide.close();}
 if(output)await writeFile(resolve(output,"manifest.json"),JSON.stringify(manifest,null,2));
 console.log("PASS: actual mobile UI + actual automated academic handler: registration, admission, reviewed study, checkpoint, assignment, saved CBT, failure, retake, term unlock and class promotion; zero live writes.");
 await ctx.close();
}finally{await browser.close();}
