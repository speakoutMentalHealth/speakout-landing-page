import {chromium} from "playwright";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import assert from "node:assert/strict";
const root=resolve(new URL("..",import.meta.url).pathname),origin="https://speaakout-portal.web.app",worker="https://speakout-platform-api.speakout-platform-api.workers.dev";
const config=`export const auth={currentUser:null,app:{options:{projectId:"speaakout-portal"}}},db={app:auth.app};const callbacks=new Set();window.fixture={profile:null,watch(cb){callbacks.add(cb);cb(auth.currentUser)},set(uid,role="student",status="approved"){this.profile=uid?{uid,role,status}:null;auth.currentUser=uid?{uid,getIdToken:async()=>uid}:null;for(const cb of callbacks)cb(auth.currentUser);}};`;
const authsdk="export const onAuthStateChanged=(auth,cb)=>window.fixture.watch(cb);",firestore="export const doc=(db,c,uid)=>({uid});export const getDocFromServer=async()=>({exists:()=>!!window.fixture.profile,metadata:{fromCache:false,hasPendingWrites:false},data:()=>window.fixture.profile});";
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png"};
const records=new Map(),calls=[];
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:["--no-sandbox"]}:{})});
try{
 for(const width of [320,390,820,1440]){
 const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:"block"}),page=await ctx.newPage();
 await ctx.route("**/*",async route=>{
  const url=new URL(route.request().url());
  if(url.origin==="https://www.gstatic.com"&&url.pathname.endsWith("firebase-auth.js"))return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:authsdk});
  if(url.origin==="https://www.gstatic.com"&&url.pathname.endsWith("firebase-firestore.js"))return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:firestore});
  if(url.origin===worker){
   const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"Authorization, Content-Type","cache-control":"no-store"};
   if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
   const id=route.request().headers().authorization?.replace("Bearer ",""),action=url.pathname.split("/").at(-1),body=route.request().postDataJSON();calls.push({id,action});
   if(action==="school-status"){const application=records.get(id)||null;return route.fulfill({headers,json:{mode:"structured-school",application,classes:application?.status==="admitted"?[{grade:"jss-3",state:"revision-pending"},{grade:"ss-1",state:"admitted"},{grade:"ss-2",state:"locked"},{grade:"ss-3",state:"locked"}]:[],academic:null,officialProgressionAvailable:false}});}
   if(action==="admission-request"){assert.equal(body.grade,"primary-1");assert.deepEqual(Object.keys(body).sort(),["ageBand","grade","requestId"]);const application={grade:body.grade,mode:"independent",status:"requested"};records.set(id,application);return route.fulfill({headers,json:{application}});}
   if(action==="admission-withdraw"){const application={...records.get(id),status:"withdrawn"};records.set(id,application);return route.fulfill({headers,json:{application}});}
   return route.fulfill({status:403,headers,json:{error:"Denied"}});
  }
  if(url.origin!==origin)return route.abort();
  if(url.pathname==="/js/account-session.js")return route.fulfill({contentType:"text/javascript",body:"export const loginUrl='auth.html#login';export const logoutSession=async()=>window.fixture.set(null);"});
  if(url.pathname==="/js/learner-appearance.js")return route.fulfill({contentType:"text/javascript",body:"export const enhanceAppearance=()=>{};"});
  if(url.pathname==="/js/firebase-config.js")return route.fulfill({contentType:"text/javascript",body:config});
  if(!/^\/(structured-school\.html|js\/[a-z0-9-]+\.js|css\/(?:pages\/)?[a-z0-9-]+\.css|images\/[a-z0-9/_.-]+)$/i.test(url.pathname))return route.abort();
  try{return route.fulfill({contentType:types[extname(url.pathname)]||"application/octet-stream",body:await readFile(resolve(root,url.pathname.slice(1)))});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+"/structured-school.html");
 await page.getByRole("heading",{name:"Begin your school journey",exact:true}).waitFor();
 assert.equal(await page.getByRole("heading",{name:"Open Learning",exact:true}).count(),0);
 assert.equal(await page.getByRole("link",{name:"Community Library",exact:true}).getAttribute("href"),"library-welcome.html");
 assert.equal(await page.locator("a[href='community-curriculum.html']").count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator("#ss-account").isVisible(),false);
 await page.getByRole("button",{name:"Open my school account"}).click();
 await page.getByRole("link",{name:"Sign in / create account"}).waitFor();
 assert.equal(await page.getByRole("link",{name:"Sign in / create account"}).getAttribute("href"),"auth.html?academyReturn=%2Fstructured-school.html%3Faccount%3D1#login");
 await page.evaluate(id=>window.fixture.set(id),"student-"+width);
 await page.getByRole("button",{name:"Submit placement request"}).waitFor();
 await page.getByLabel("Requested class").selectOption("primary-1");
 await page.getByLabel("Age band").selectOption("adult");
 await page.getByRole("button",{name:"Submit placement request"}).click();
 await page.getByText("Placement request received. It has not enrolled you or unlocked assessment credit.",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Advance when verified"}).count(),0);
 await page.getByRole("button",{name:"Withdraw request"}).click();await page.getByText("Request withdrawn.",{exact:true}).waitFor();
 await page.evaluate(()=>window.fixture.set("student-other"));
 await page.getByRole("button",{name:"Submit placement request"}).waitFor();
 assert.equal(await page.getByText("No current placement request.",{exact:true}).count(),1);
 records.set("admitted-"+width,{grade:"ss-1",mode:"independent",status:"admitted"});
 await page.evaluate(id=>window.fixture.set(id),"admitted-"+width);
 await page.getByText("Class admission confirmed",{exact:true}).waitFor();
 assert.equal(await page.locator(".ss-grade-locked").count(),2);
 assert.equal(await page.getByRole("button",{name:"Withdraw request"}).count(),0);
 assert.equal(await page.getByRole("button",{name:"Submit placement request"}).count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.evaluate(()=>window.dispatchEvent(new Event("offline")));
 await page.getByText("Private records cleared. Reconnect to resume.",{exact:true}).waitFor();
 assert.equal(await page.locator("#ss-workspace").innerText(),"");
 assert.equal(await page.evaluate(()=>localStorage.length),0);
 console.log("PASS: single structured academic route and separate library, responsive layout, placement request, cancellation, account isolation and offline clearing at "+width+"px");
 await ctx.close();
 }
 assert.ok(calls.some(c=>c.action==="admission-request"));
 // Mount the production admin module inside the actual dashboard section with a
 // controlled backend: no synthetic accounts or writes reach production.
 for(const width of [320,390,820,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block"}),page=await ctx.newPage();
  const dashboard=await readFile(resolve(root,"admin-dashboard.html"),"utf8"),markup=dashboard.match(/<section id="academic-admissions"[\s\S]*?<\/section>/)[0];
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
   if(url.pathname==="/fixture-admin")return route.fulfill({contentType:"text/html",body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/pages/admin-academics.css"><style>*{box-sizing:border-box}body{font:16px system-ui;margin:12px}</style>${markup}<script type="module">
    import {mountAdminAcademics} from "/js/admin-academics.js";
    const items=[{studentId:"learner-1",studentName:"Fixture Learner",grade:"ss-1",mode:"independent",status:"placement-review",requestId:"req1",ageBand:"adult",accountApproved:true},{studentId:"learner-2",studentName:"Fixture Minor",grade:"primary-1",mode:"independent",status:"requested",requestId:"req2",ageBand:"minor",accountApproved:true}];
    let accounts=[{id:"pending-1",fullName:"Pending Student",status:"pending"}];window.actions=[];
    window.stop=mountAdminAcademics({root:document.querySelector("#academic-admissions"),user:{uid:"admin"},profile:{role:"super_admin",status:"approved"},isCurrent:()=>true,
     request:async(path,data)=>{const action=path.split("/").at(-1);window.actions.push({action,data});if(action==="school-queue")return {items,nextCursor:""};if(action==="admission-approve"){items.find(a=>a.studentId===data.studentId).status="admitted";return {};}if(action==="school-record")return {application:items[0],academic:null,classes:[{grade:"ss-1",state:"admitted"},{grade:"ss-2",state:"locked"}]};throw Error("Unexpected action");},
     listAccounts:async()=>({items:accounts,nextCursor:null}),approveAccount:async id=>{window.actions.push({action:"account",id});accounts=[];}});
   </script>`});
   try{return route.fulfill({contentType:types[extname(url.pathname)]||"application/octet-stream",body:await readFile(resolve(root,url.pathname.slice(1)))});}catch{return route.fulfill({status:404});}
  });
  await page.goto(origin+"/fixture-admin");await page.getByText("Fixture Learner",{exact:true}).waitFor();
  const adult=page.locator(".aa-card").filter({hasText:"Fixture Learner"}),minor=page.locator(".aa-card").filter({hasText:"Fixture Minor"});
  await adult.getByLabel("Safeguarding confirmation").selectOption("adult-verified");
  await adult.getByRole("button",{name:"Approve SS 1"}).click();
  await page.getByText("SS 1 admission approved. No future class was unlocked.",{exact:true}).waitFor();
  assert.equal(await adult.getByRole("button",{name:"Approve SS 1"}).count(),0);
  await minor.getByLabel("Safeguarding confirmation").selectOption("guardian-consent");
  assert.equal(await minor.getByLabel("Consent record reference (no personal details)").isVisible(),true);
  await minor.getByLabel("Consent record reference (no personal details)").fill("verified-ref");
  await minor.getByRole("button",{name:"Approve Primary 1"}).click();
  await page.getByText("Primary 1 admission approved. No future class was unlocked.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Student accounts",exact:true}).click();
  await page.getByRole("button",{name:"Approve student account"}).click();
  await page.getByText("Student account approved. They can now request a starting class.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Progression",exact:true}).click();await page.getByLabel("Learner account reference").fill("learner-1");
  await page.getByRole("button",{name:"Find learner"}).click();await page.locator(".aa-class.aa-locked").waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const actions=await page.evaluate(()=>window.actions);assert.ok(actions.some(x=>x.action==="admission-approve"&&x.data.requestId==="req1"&&x.data.consentRef===""));assert.ok(actions.some(x=>x.action==="admission-approve"&&x.data.consentRef==="verified-ref"));assert.ok(actions.some(x=>x.action==="account"));
  await page.evaluate(()=>window.dispatchEvent(new Event("offline")));assert.equal(await page.locator("#aa-content").innerText(),"");
  console.log("PASS: direct dashboard class approval, minor consent, account approval, locked progression and private clearing at "+width+"px");
  await ctx.close();
 }
 for(const width of [320,390,820,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block"}),page=await ctx.newPage();
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
   if(url.pathname==="/fixture-records")return route.fulfill({contentType:"text/html",body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/pages/structured-school.css"><link rel="stylesheet" href="/css/pages/school-records.css"><main class="ss-main"><section id="records" class="ss-card"><h3>Academic records</h3></section><section id="review" class="ss-card"></section><section id="attendance" class="ss-card"></section></main><script type="module">
    import {mountAcademicRecords} from "/js/school-records-ui.js";
    import {mountCurriculumReview} from "/js/structured-curriculum-review.js";
    import {withWellbeingCurriculum} from "/js/wellbeing-strand.js";
    import {buildWellbeingLesson} from "/workers/platform-api/src/wellbeing-curriculum.js";
    import {mountAttendance} from "/js/school-attendance-ui.js";
    const attendance=new Map();
    mountAttendance(document.querySelector("#attendance"),{grade:"primary-1",term:1,studentId:"synthetic-pilot",canMark:true,request:async(action,data)=>{window.calls.push({action,data});if(action==="school-attendance-mark")attendance.set(data.week,data.state);return {grade:data.grade,term:data.term,syntheticOnly:true,academicCredit:false,recorded:attendance.size,present:[...attendance.values()].filter(x=>x==="present").length,weeks:Array.from({length:10},(_,i)=>({week:i+1,state:attendance.get(i+1)||"unrecorded"}))};}});
    const base={syntheticOnly:true,learnerName:"Synthetic learner",version:"pilot-v1",initialGrade:"ss-1",currentGrade:"ss-3",graduated:true};
    const term={term:1,status:"completed",completed:true,lessons:{required:10,verified:10},assignments:{required:1,verified:1},assessmentMode:"exam",subjects:[{subject:"mathematics",continuous:85,assessment:92}],termExamination:88,verifiedAt:1700000000000};
    const report={grade:"ss-3",completed:true,terms:[term,{...term,term:2},{...term,term:3,promotionExamination:90}]};
    window.calls=[];window.print=()=>window.printed=true;
    mountAcademicRecords(document.querySelector("#records"),{grades:["ss-1","ss-2","ss-3"],currentGrade:"ss-3",canIssue:true,request:async(action,data)=>{window.calls.push({action,data});if(action==="school-results")return {...base,report:{...report,grade:data.grade}};if(action==="school-transcript")return {...base,reports:["ss-1","ss-2","ss-3"].map(grade=>({...report,grade}))};if(action==="school-completion")return {...base,eligible:true,status:"ready-to-issue"};return {...base,eligible:true,status:"issued",statement:{reference:"SO-PILOT-EXAMPLE",initialGrade:"ss-1",finalGrade:"ss-3",graduatedAt:1700000000000,issuedAt:1700000000000,completedTerms:9,syntheticOnly:true}};}});
    const lessons=new Map(),make=(g,t,w,s,p=null)=>{const item={id:"lesson-"+s.replaceAll(" ","-")+"-"+t+"-"+w,grade:g,term:t,week:w,subject:s,pathway:p,title:s+" week "+w,explanation:"Reviewed teaching notes",example:"Worked example",practice:"Practice exercise",answer:"Practice explanation",activity:"Independent activity"};lessons.set(item.id,item);return item;};
    const model={GRADES:["Primary 1"],offerings:()=>[{name:"Core subject framework",subjects:["Mathematics","English Studies"]},{name:"Optional offerings",subjects:["French"]}],getSubjectPathways:()=>[],getWeeklyLesson:(g,t,w,s)=>make(g,t,w,s==="M"?"Mathematics":"English Studies"),getSubjectWeeklyLesson:(g,s,t,w,p)=>make(g,t,w,s,p),getIndependentAssessment:()=>null,getLesson:id=>lessons.get(id)};
    mountCurriculumReview(document.querySelector("#review"),withWellbeingCurriculum(model),{requestDraft:async lessonId=>{window.calls.push({action:"wellbeing-draft",lessonId});return {status:"educator-review-pending",lesson:buildWellbeingLesson("Primary 1",1,1)};}});
   </script>`});
   try{return route.fulfill({contentType:types[extname(url.pathname)]||"application/octet-stream",body:await readFile(resolve(root,url.pathname.slice(1)))});}catch{return route.fulfill({status:404});}
  });
  await page.goto(origin+"/fixture-records");
  await page.getByRole("button",{name:"View report card"}).click();await page.getByRole("heading",{name:"SS 3 report card"}).waitFor();assert.equal(await page.getByText("92%",{exact:true}).count(),3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.getByRole("button",{name:"Print / save record"}).click();assert.equal(await page.evaluate(()=>window.printed),true);
  await page.getByRole("button",{name:"View transcript"}).click();await page.getByRole("heading",{name:"Academic transcript",exact:true}).waitFor();
  await page.getByRole("button",{name:"Completion statement",exact:true}).click();await page.getByRole("button",{name:"Generate pilot completion statement"}).click();await page.getByText("Record reference: SO-PILOT-EXAMPLE").waitFor();
  assert.ok(await page.getByText("SYNTHETIC PILOT • NOT AN OFFICIAL CREDENTIAL").isVisible());
  await page.getByLabel("Curriculum version",{exact:true}).fill("pilot-v1");
  await page.getByLabel("Reviewed source commit (40 hexadecimal characters)").fill("a".repeat(40));
  await page.getByLabel("Independent educator review reference").fill("educator-review");
  for(const t of [1,2,3])await page.getByLabel("Term "+t+" reviewed assignment identifiers (one per line)").fill("assignment-"+t);
  await page.getByRole("button",{name:"Validate curriculum review draft"}).click();
  const value=JSON.parse(await page.getByRole("textbox",{name:"Generated curriculum policy draft"}).inputValue());assert.equal(value.policy.terms[0].lessons.length,30);assert.ok(value.policy.terms[0].subjects.includes("wellbeing-and-personal-development"));assert.equal(value.policy.approved,undefined);
  await page.getByLabel("Lesson educator review reference").fill("lesson-review");
  await page.getByRole("button",{name:"Prepare selected private lesson proposal"}).click();
  const lesson=JSON.parse(await page.getByRole("textbox",{name:"Generated private lesson proposal"}).inputValue());assert.equal(lesson.body.sections.length,5);assert.equal(lesson.sourceCommit,"a".repeat(40));
  await page.getByLabel("Linked lesson").selectOption("wb-primary-1-t1-w01");
  await page.getByRole("button",{name:"Prepare selected private lesson proposal"}).click();
  await page.getByRole("heading",{name:"Recognising feelings",exact:true}).waitFor();
  const wb=JSON.parse(await page.getByRole("textbox",{name:"Generated private lesson proposal"}).inputValue());assert.equal(wb.body.sections.length,10);
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.action==="wellbeing-draft").length),1);
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.action==="school-attendance").length),0);
  await page.getByRole("button",{name:"View attendance"}).click();await page.getByText("0 present · 0 recorded of 10 weekly sessions").waitFor();
  await page.getByLabel("Attendance week 1",{exact:true}).selectOption("present");await page.locator("#attendance .ss-attendance-week").first().getByRole("button",{name:"Save"}).click();await page.getByText("1 present · 1 recorded of 10 weekly sessions").waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.SCHOOL_QA_SCREENSHOT&&width===390){await page.locator("#records").screenshot({path:process.env.SCHOOL_QA_SCREENSHOT});}
  console.log("PASS: report, transcript, pilot completion, reviewed curriculum, protected wellbeing proposal and scoped attendance at "+width+"px");await ctx.close();
 }
}finally{await browser.close();}
