import {academyWorkspaceRoutes} from "../js/academy-workspace-policy.js";
import {academyWorkspacePage} from "../workers/platform-api/src/academy-workspace-access.js";
import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import {studentWorkspaceRoutes,isStudentWorkspaceRoute} from "../js/student-workspace-policy.js";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { requirePublicHosting } from "./student-public-hosting-preflight.mjs";
const base=process.env.STUDENT_BASE_URL||"http://127.0.0.1:4173";
const origin=new URL(base).origin;
const live=process.env.STUDENT_LIVE==="1";
if(live)assert.equal(origin,"https://speaakout-portal.web.app");
else assert.equal(origin,"http://127.0.0.1:4173");
const evidence="artifacts/student-public-release";
await mkdir(evidence,{recursive:true});
const report={commit:process.env.STUDENT_RELEASE_SHA||"unknown",origin,mode:live?"deployed-public":"local-public",checks:[],limitations:["Public access boundaries and isolated authorized-template fixtures. Real approved accounts, video playback, editorial approval, publisher rights and clinical consent require separate acceptance. External CDN requests blocked for the isolated browser interactions."]};
const read=path=>readFile(new URL("../"+path,import.meta.url));
const results=[];
async function check(name,fn){
 try{const detail=await fn();report.checks.push({name,status:"passed",detail:detail??null});console.log("PASS",name);}
 catch(error){report.checks.push({name,status:"failed",detail:String(error.message).slice(0,500)});results.push(name);console.error("FAIL",name,error.stack||error.message);}
}
const core=["css/pages/institutional-experience.css","teacher-dashboard.html","parent-dashboard.html","school-dashboard.html","volunteer-dashboard.html","school-students.html","school-parents.html","school-teachers.html","school-users.html","css/pages/student-learning-foundation.css","speakhub.html","my-learning.html","my-library.html","my-courses.html","course-details.html","exams.html","talent.html","student-progress.html","student-link-requests.html","css/pages/student-design-foundation.css","css/pages/student-experience.css","css/pages/student-dashboard-experience.css","css/pages/role-dashboard.css","css/pages/student-library-experience.css","css/student-volunteering.css","student-dashboard.html","student-profile.html","student-activity.html","student-library.html","student-volunteering.html","e-library.html","library-welcome.html","css/pages/library-welcome.css","css/pages/living-library.css","images/living-library-room.svg", "css/design-system.css","css/pages/library-unified-experience.css","submit-book.html","bookstore-pilot.html","bookstore-author-pilot.html","book-details.html","js/library-navigation.js","book-reader.html","course-player.html","course-viewer.html","js/safe-dom.js","js/reading-format.js","css/reading-prose.css","pages/student-advantage.html","pages/student-learning.html","pages/student-reading-collections.html","pages/student-free-courses.html","pages/student-short-courses.html","pages/student-original-lessons.html","pages/student-subject-practice.html","pages/student-talent.html","pages/student-support.html","pages/student-growth.html","pages/student-media.html","pages/student-wellbeing.html","pages/student-opportunities.html","talent-practice-library.html","data/student-practice-bank-v1.json","js/student-practice-library.js","js/student-reading-filters.js","js/student-learning-discovery.js","js/student-short-course.js","js/student-opportunity-hub.js","js/student-opportunity-expiry.js"];
const catalogue=(await read(studentWorkspaceSource("pages/student-short-courses.html"))).toString("utf8");
const coursePaths=[...catalogue.matchAll(/href="student-course-([a-z-]+)\.html"/g)].map(m=>"pages/student-course-"+m[1]+".html");
assert.equal(new Set(coursePaths).size,30);
async function verifyFiles(host,paths){
 const failures=[];
 for(let i=0;i<paths.length;i+=6){
  await Promise.all(paths.slice(i,i+6).map(async path=>{
   try{
    const url=new URL("/"+path,host);
    const response=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
    assert.equal(response.status,200,path);
    const actual=Buffer.from(await response.arrayBuffer()),expected=await read(path);
    assert.ok(actual.equals(expected),path+" does not match checkout bytes");
   }catch(error){failures.push(path+": "+error.message);}
  }));
 }
 assert.equal(failures.length,0,failures.join("; "));
 return paths.length+" exact file comparisons";
}
// A failed live availability probe must fail the release gate, not generate
// dozens of duplicate network requests or misleading UI failures.
let hostingAvailable=true;
if(live){
 await check("Firebase Hosting availability",async()=>{
  try{return await requirePublicHosting(origin);}
  catch(error){hostingAvailable=false;throw error;}
 });
}
if(hostingAvailable){
 await check("hosting bytes match tested checkout",()=>verifyFiles(origin,[...new Set([...core,...coursePaths,...studentWorkspaceRoutes.map(p=>p.slice(1)),"pages/student-advantage-intro.html","css/pages/student-access-intro.css","js/student-workspace-gateway.js","js/student-workspace-policy.js"])]));
}else{
 report.checks.push({name:"hosting bytes match tested checkout",status:"blocked",detail:"Firebase Hosting availability failed; exact file comparisons not attempted."});
 report.checks.push({name:"Firebase public browser journeys",status:"blocked",detail:"Firebase Hosting availability failed; browser journeys were not attempted."});
}
if(live)await check("official domain matches the deployed checkout",()=>verifyFiles("https://speakoutmentalhealth.org",core.filter(p=>p.endsWith(".html")||p==="css/pages/library-unified-experience.css")));
if(hostingAvailable){
const bank=JSON.parse((await read("data/student-practice-bank-v1.json")).toString("utf8"));
const browser=await chromium.launch();
let context;
try{
 context=await browser.newContext({viewport:{width:390,height:844}});
 // Isolate public learning interactions from external services. No login or writes.
 await context.route("**/*",route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin||!["GET","HEAD"].includes(req.method()))return route.abort();
  return route.continue();
 });
 const page=await context.newPage();page.setDefaultTimeout(12000);
 await check("native Academy public gates and removed data URL",async()=>{
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   for(const path of academyWorkspaceRoutes){
    const response=await page.goto(origin+path,{waitUntil:"domcontentloaded"});
    assert.ok(response?.ok(),path);assert.equal(await page.locator("[data-academy-access]").count(),1,path);
    assert.equal(await page.locator("#academy-native-data,#lesson").count(),0,path);
    assert.ok(await page.locator("#academy-sign-in").isVisible(),path);
    assert.ok(await page.locator("#academy-join").isVisible(),path);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+" overflow at "+width);
   }
  }
  assert.ok((await fetch(origin+"/data/academy-native-lessons.json")).status>=400,"Old lesson JSON must not be served");
  if(live)assert.ok((await fetch(origin+"/workers/platform-api/private/academy-native-lessons.json")).status>=400,"Private lesson JSON must not be hosted");
  return "Four native routes at three viewport widths and removed public data path.";
 });
 await check("native Academy gateway approved and denied synthetic journeys",async()=>{
  const path="/pages/academy-native-lessons.html",fixtureApi="https://academy-workspace-fixture.invalid";
  const templates={[path]:(await read("workers/platform-api/private/academy-pages/academy-native-lessons.html")).toString("utf8")};
  const data=JSON.parse((await read("workers/platform-api/private/academy-native-lessons.json")).toString("utf8"));
  for(const mode of ["guest","pending","approved"]){
   const c=await browser.newContext({viewport:{width:390,height:844}});let calls=0;
   try{
    await c.route("**/*",async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin===origin&&url.pathname==="/js/firebase-config.js")return route.fulfill({contentType:"text/javascript",body:'export const auth={currentUser:'+(mode==="guest"?'null':'{uid:"fixture",getIdToken:async()=>"fixture-token"}')+'};export const db={};'});
     if(url.origin===origin&&url.pathname==="/js/platform-config.js")return route.fulfill({contentType:"text/javascript",body:'export const PLATFORM_API_BASE='+JSON.stringify(fixtureApi)+';'});
     if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("/firebase-auth.js"))return route.fulfill({contentType:"text/javascript",body:'export function onAuthStateChanged(auth,cb){queueMicrotask(()=>cb(auth.currentUser));return ()=>{};}export async function signOut(){}'});
     if(url.origin===fixtureApi){
      const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"authorization,content-type","cache-control":"private, no-store"};
      if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
      calls++;assert.equal(url.pathname,"/v1/academy-workspace/page");assert.equal(req.headers().authorization,"Bearer fixture-token");assert.equal(req.postDataJSON().path,path);
      const reply=academyWorkspacePage({profile:{status:mode==="approved"?"approved":"pending"}},req.postDataJSON(),templates,data);
      return route.fulfill({status:reply.status,headers,json:await reply.json()});
     }
     if(url.origin!==origin||!["GET","HEAD"].includes(req.method()))return route.abort();
     return route.continue();
    });
    const p=await c.newPage();await p.goto(origin+path+"?lesson=p4-basic-science-hygiene",{waitUntil:"domcontentloaded"});
    if(mode==="approved"){await p.waitForFunction(()=>document.querySelector("#lesson")?.options.length>1);assert.equal(await p.locator("#lesson").inputValue(),"p4-basic-science-hygiene");assert.equal(await p.locator("[data-academy-access]").count(),0);}
    else{await p.waitForFunction(m=>document.getElementById("academy-access-status")?.textContent.includes(m),mode==="guest"?"Sign in with an approved":"Access is restricted");assert.equal(await p.locator("#academy-native-data").count(),0);}
    assert.equal(calls,mode==="guest"?0:1,mode);
   }finally{await c.close();}
  }
  return "Isolated guest, pending and approved HTML/data delivery; staging checks real token enforcement.";
 });
 await check("public Student Advantage introduction and direct member route boundaries",async()=>{
  for(const path of ["/pages/student-advantage-intro.html",...studentWorkspaceRoutes]){
   const response=await page.goto(origin+path,{waitUntil:"domcontentloaded"});
   assert.ok(response?.ok(),path);assert.equal(await page.locator("[data-student-access]").count(),1,path);
   assert.equal(await page.locator(".sa-dock,#opportunity-list,[data-lesson-complete]").count(),0,path);
   assert.ok(await page.locator("#student-sign-in").isVisible(),path);
   assert.ok(await page.locator("#student-join").isVisible(),path);
  }
  return "Public introduction and 46 direct member routes return only the access gateway with external auth blocked.";
 });
 await check("student gateway login, denied and approved delivery using isolated browser fixtures",async()=>{
  const routePath="/pages/student-advantage.html",fixtureApi="https://student-workspace-fixture.invalid";
  for(const mode of ["guest","pending","wrong-role","unavailable","approved"]){
   const c=await browser.newContext({viewport:{width:390,height:844}});
   let calls=0;
   try{
    await c.route("**/*",async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin===origin&&url.pathname==="/js/firebase-config.js")return route.fulfill({contentType:"text/javascript",body:'export const auth={currentUser:'+(mode==="guest"?'null':'{uid:"fixture",getIdToken:async()=>"fixture-token"}')+'};export const db={};'});
     if(url.origin===origin&&url.pathname==="/js/platform-config.js")return route.fulfill({contentType:"text/javascript",body:'export const PLATFORM_API_BASE='+JSON.stringify(fixtureApi)+';'});
     if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("/firebase-auth.js"))return route.fulfill({contentType:"text/javascript",body:'export function onAuthStateChanged(auth,cb){queueMicrotask(()=>cb(auth.currentUser));return ()=>{};}export async function signOut(){}'});
     if(url.origin===fixtureApi){
      const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"POST,OPTIONS","access-control-allow-headers":"authorization,content-type","cache-control":"private, no-store"};
      if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
      calls++;assert.equal(req.headers().authorization,"Bearer fixture-token");assert.equal(req.postDataJSON().path,routePath);
      return route.fulfill({status:mode==="approved"?200:mode==="unavailable"?503:403,headers,json:mode==="approved"?{path:routePath,html:(await read(studentWorkspaceSource(routePath.slice(1)))).toString("utf8")}:{error:"Fixture denied"}});
     }
     if(url.origin!==origin||!["GET","HEAD"].includes(req.method()))return route.abort();
     return route.continue();
    });
    const p=await c.newPage();await p.goto(origin+routePath,{waitUntil:"domcontentloaded"});
    if(mode==="approved"){await p.locator(".sa-dock").waitFor({state:"visible"});assert.equal(await p.locator("[data-student-access]").count(),0);await p.getByRole("navigation",{name:"Account",exact:true}).getByRole("button",{name:"Logout",exact:true}).waitFor({state:"visible"});}
    else{await p.waitForFunction(m=>document.getElementById("student-access-status")?.textContent.includes(m),mode==="guest"?"Sign in with an approved":mode==="unavailable"?"We could not verify access":"Access is restricted");assert.equal(await p.locator(".sa-dock").count(),0);}
    assert.equal(calls,mode==="guest"?0:1,mode);
   }finally{await c.close();}
  }
  return "Five isolated auth/API cases; real staging validates the token and role checks separately.";
 });
 // Existing layout/content checks use explicitly authorized-template fixtures.
 await context.route("**/pages/student-*.html",async route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin&&isStudentWorkspaceRoute(url.pathname))return route.fulfill({contentType:"text/html",body:await read(studentWorkspaceSource(url.pathname.slice(1)))});
  return route.fallback();
 });
 await check("unified library shell across connected pages and viewport widths",async()=>{
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   for(const path of ["library-welcome.html","e-library.html","book-details.html","book-reader.html","submit-book.html","bookstore-pilot.html","bookstore-author-pilot.html"]){
    const response=await page.goto(origin+"/"+path,{waitUntil:"domcontentloaded"});
    assert.ok(response?.ok(),path);
    await page.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue("--so-ui-version").trim()==="1");
    assert.equal(await page.locator("body").getAttribute("data-so-experience"),"library",path);
    const actual=await page.evaluate(()=>{
     const body=getComputedStyle(document.body),header=document.querySelector("body>header");
     return {canvas:body.getPropertyValue("--so-ui-canvas").trim(),primary:body.getPropertyValue("--so-brand-blue").trim(),accent:body.getPropertyValue("--so-brand-orange").trim(),header:header&&getComputedStyle(header).backgroundColor,fit:document.documentElement.scrollWidth<=innerWidth+1};
    });
    assert.equal(actual.canvas,"#f7f4ed",path);assert.equal(actual.primary,"#075bbb",path);assert.equal(actual.accent,"#f59c13",path);
    assert.equal(actual.header,"rgb(255, 253, 248)",path+" shared header");
    assert.ok(actual.fit,path+" horizontal overflow at "+width);
    if (path === "e-library.html" && width <= 390) {
      const navigation = page.getByRole("navigation", {name: "SpeakOut navigation"});
      const links = navigation.getByRole("link");
      assert.ok(await links.count() >= 5, "Mobile catalogue navigation is visible");
      const clipped = await links.evaluateAll(anchors => anchors.filter(anchor => {
        const bounds = anchor.getBoundingClientRect();
        const nav = anchor.closest("nav").getBoundingClientRect();
        return bounds.width === 0 || bounds.height < 44 ||
          bounds.left < Math.max(nav.left, 0) - 1 ||
          bounds.right > Math.min(nav.right, innerWidth) + 1;
      }).map(anchor => anchor.textContent.trim()));
      assert.deepEqual(clipped, [], "Mobile catalogue links fit at " + width);
    }
    if(path==="submit-book.html"){
     assert.ok(await page.getByRole("link",{name:"Catalogue",exact:true}).isVisible(),"Author return navigation at "+width);
     assert.ok(await page.locator(".hero h1").evaluate(el=>getComputedStyle(el).fontFamily.includes("Georgia")),"Author typography");
     assert.equal(await page.locator("#submissionForm").count(),1);
    }
    if(width===390)await page.screenshot({path:evidence+"/unified-"+path.replace(".html","")+".png",fullPage:false});
   }
  }
  return "Seven linked surfaces at 320, 390 and 1280 px; shared tokens, chrome and author navigation. External calls blocked.";
 });
 async function visit(path){
  const response=await page.goto(origin+"/"+path,{waitUntil:"domcontentloaded",timeout:30000});
  assert.ok(response&&response.ok(),path);
  await page.locator("main h1").first().waitFor();
 }
 async function fit(){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Horizontal overflow at "+page.url());}
 await check("responsive authorized-template navigation at 320/390/1280px",async()=>{
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   for(const path of ["pages/student-advantage.html","pages/student-learning.html","pages/student-media.html","pages/student-wellbeing.html","pages/student-support.html","pages/student-talent.html"]){
    await visit(path);await fit();
   }
  }
  return "18 authorized-template page/viewport checks; no live auth or media playback";
 });
 await check("shared student foundation, active dock and light/dark readability",async()=>{
  const samples=["pages/student-advantage.html","pages/student-learning.html","pages/student-support-money.html","pages/student-course-academic-presentations.html","student-dashboard.html","student-volunteering.html"];
  for(const width of [390,1280]){
   await page.setViewportSize({width,height:844});
   for(const path of samples){
    const response=await page.goto(origin+"/"+path,{waitUntil:"domcontentloaded",timeout:30000});assert.ok(response?.ok(),path);
    const data=await page.evaluate(()=>{
     const style=getComputedStyle(document.body);const token=style.getPropertyValue("--so-radius-card").trim();
     const dock=document.querySelector(".sa-dock [aria-current],.student-dock [aria-current]");
     const read=()=>getComputedStyle(document.body).getPropertyValue("--so-ink").trim();
     document.documentElement.dataset.learnerAppearance="light";const light=read();
     document.documentElement.dataset.learnerAppearance="dark";const dark=read();
     document.documentElement.dataset.learnerAppearance="light";
     return {token,light,dark,dock:dock?getComputedStyle(dock).backgroundColor:null};
    });
    assert.equal(data.token,"22px",path);assert.equal(data.light,"#142744",path);assert.equal(data.dark,"#edf4ff",path);
    if(data.dock!==null)assert.equal(data.dock,"rgb(228, 237, 252)",path+" active dock");
    await fit();
   }
  }
  return "12 static page/viewport checks; shared tokens, theme palette, active dock; library aliases verified separately; no authenticated data access";
 });
 await check("Academy and academic shared design at phone and desktop widths",async()=>{
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   for(const path of ["speakhub.html","my-learning.html","talent-practice-library.html","talent.html","exams.html","student-progress.html","student-link-requests.html"]){
    const response=await page.goto(origin+"/"+path,{waitUntil:"domcontentloaded",timeout:30000});assert.ok(response?.ok(),path);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.body).getPropertyValue("--so-radius-card").trim()),"22px",path);
    await fit();
   }
  }
  await page.setViewportSize({width:390,height:844});await page.goto(origin+"/talent-practice-library.html",{waitUntil:"domcontentloaded"});
  await page.evaluate(()=>document.documentElement.dataset.learnerAppearance="dark");
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).getPropertyValue("--so-ink").trim()),"#edf4ff");
  return "21 static page/viewport checks and academic dark palette; no protected data or real exam attempt.";
 });
 await check("institutional and volunteer shared design and dashboard shortcuts",async()=>{
  for(const width of [390,1280]){
   await page.setViewportSize({width,height:844});
   for(const path of ["teacher-dashboard.html","parent-dashboard.html","school-dashboard.html","volunteer-dashboard.html","school-students.html","school-parents.html","school-teachers.html","school-users.html"]){
    const response=await page.goto(origin+"/"+path,{waitUntil:"domcontentloaded",timeout:30000});assert.ok(response?.ok(),path);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.body).getPropertyValue("--so-radius-card").trim()),"22px",path);
    const shortcut=page.locator(".so-role-shortcuts");
    if(await shortcut.count()){
     assert.equal(await shortcut.locator("a").count(),4,path);
     const hrefs=await shortcut.locator("a").evaluateAll(links=>links.map(a=>a.getAttribute("href")));
     for(const href of hrefs.filter(h=>h.startsWith("#")))assert.equal(await page.locator(href).count(),1,path+" "+href);
    }
    await fit();
   }
  }
  return "16 static page/viewport checks; shortcut targets and shared visual tokens. Protected data access is not exercised.";
 });
 await page.setViewportSize({width:390,height:844});
 await check("reading directory stage, topic and reset",async()=>{
  await visit("pages/student-reading-collections.html");
  await page.locator("#reading-filters").waitFor();
  assert.equal(await page.locator(".reading-source:visible").count(),84);
  await page.locator("#reading-stage").selectOption("Secondary");
  await page.locator("#reading-subject").selectOption("Mathematics and statistics");
  assert.ok(await page.locator(".reading-source:visible").count()>0);
  await page.locator("#reading-search").fill("no-result-acceptance-test");
  assert.equal(await page.locator(".reading-source:visible").count(),0);
  await page.locator("#reading-clear").click();
  assert.equal(await page.locator(".reading-source:visible").count(),84);await fit();
 });
 await check("course and subject discovery plus checklist",async()=>{
  for(const [path,selector,total] of [["pages/student-short-courses.html",".short-course-card",30],["pages/student-subject-practice.html",".original-lesson",76]]){
   await visit(path);await page.locator("#learning-discovery").waitFor();
   assert.equal(await page.locator(selector+":visible").count(),total);
   await page.locator("#learning-stage").selectOption("Secondary");
   const n=await page.locator(selector+":visible").count();assert.ok(n>0&&n<total);
   await page.locator("#learning-query").fill("no-result-acceptance-test");
   assert.equal(await page.locator(selector+":visible").count(),0);
   await page.locator("#learning-clear").click();
   assert.equal(await page.locator(selector+":visible").count(),total);await fit();
  }
  await visit("pages/student-short-courses.html");
  await page.locator(".short-course-card a").first().click();
  await page.locator("[data-lesson-complete]").first().check();
  assert.match(await page.locator("#short-course-status").textContent(),/^1 of 4/);
  await page.reload();await page.waitForFunction(()=>document.getElementById("short-course-progress")?.value===0);
  assert.equal(await page.locator("[data-lesson-complete]:checked").count(),0);await fit();
 });
 await check("Talent practice answers, scoring, reset and uniqueness",async()=>{
  await visit("talent-practice-library.html");
  await page.getByText("Practice materials ready.",{exact:true}).waitFor();
  for(const level of ["foundation","junior","senior"]){
   await page.locator("#practice-level").selectOption(level);
   await page.locator("#practice-length").selectOption("10");
   await page.locator("#practice-select button").click();
   const seen=new Set();
   for(let i=0;i<10;i++){
    const prompt=await page.locator("#practice-prompt").textContent();
    const row=bank.find(r=>r.level===level&&r.prompt===prompt);assert.ok(row&&!seen.has(row.id),prompt);seen.add(row.id);
    await page.locator("#practice-options input").nth(row.answer).check();
    await page.locator("#practice-check").click();
    assert.match(await page.locator("#practice-explanation").textContent(),/^Correct\./);
    await page.locator("#practice-next").click();
   }
   assert.equal(await page.locator("#practice-score").textContent(),"You answered 10 of 10 questions correctly.");
   await fit();await page.locator("#practice-restart").click();
  }
 });
 await check("Opportunity Hub accessible heading",async()=>{
  await visit("pages/student-opportunities.html");
  assert.equal(await page.locator("#opportunities-title").textContent(),"Verified listings");await fit();
 });
 await check("real book and lesson structure survives safe rendering at phone widths",async()=>{
  const books=JSON.parse((await read("firestore-seed/priority-library-books.json")).toString("utf8"));
  const book=books.find(b=>b.id==="anxiety-management");
  const chapter=book.chapters.find(c=>c.content.includes("Case Study: From Avoidance to Action"));
  assert.ok(chapter);
  const courses=JSON.parse((await read("firestore-seed/priority-courses.json")).toString("utf8"));
  const lesson=courses[0].modules[0].lessons[0];
  assert.ok(typeof lesson.content==="string");
  for(const [path,markup] of [["book-reader.html",chapter.content],["course-player.html",lesson.content],["course-viewer.html",lesson.content]]){
   await page.goto(origin+"/"+path,{waitUntil:"domcontentloaded"});
   const data=await page.evaluate(async markup=>{
    const {sanitizeRichHtml}=await import("/js/safe-dom.js");
    const {formatReadingHtml}=await import("/js/reading-format.js");
    const before=new DOMParser().parseFromString(markup,"text/html").body;
    const sanitized=sanitizeRichHtml(markup);
    const formatted=formatReadingHtml(sanitized);
    document.body.innerHTML='<main style="padding:16px"><div class="slide-body"><article class="reading-prose"></article></div></main>';
    const prose=document.querySelector(".reading-prose");prose.innerHTML=formatted;
    const attack=document.createElement("div");attack.innerHTML=sanitizeRichHtml('<section><h3>Safe</h3><p onclick="alert(1)">Text</p><a href="javascript:alert(1)">Link</a><script>alert(1)<\/script></section>');
    return {sameWords:before.textContent.replace(/\s+/g," ").trim()===prose.textContent.replace(/\s+/g," ").trim(),paragraphs:prose.querySelectorAll("p").length,originalParagraphs:before.querySelectorAll("p").length,sections:prose.querySelectorAll("section").length,headings:prose.querySelectorAll("h3").length,activities:prose.querySelectorAll(".reader-activity").length,margin:parseFloat(getComputedStyle(prose.querySelector("p")).marginBottom),unsafe:!!attack.querySelector("script,[onclick],[href^=javascript]")};
   },markup);
   assert.equal(data.sameWords,true,path);assert.ok(data.paragraphs>=data.originalParagraphs,path);assert.ok(data.margin>0,path);assert.equal(data.unsafe,false);
   if(path==="book-reader.html"){assert.ok(data.sections>0&&data.headings>0&&data.activities>0);}
   for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});await fit();}
   await page.setViewportSize({width:390,height:844});
   await page.screenshot({path:evidence+"/"+path.replace(".html","-reading-mobile.png"),fullPage:false});
  }
  return "Original chapter and course fixture, structural preservation, safe links, spacing, three viewport widths; no database access";
 });

 // Exercise the real public pages with one reviewed fixture. Anonymous authentication
 // and Firestore imports are intercepted locally; no live data is read or written.
 await check("signed-out e-library search, details, reading and return on phone and desktop",async()=>{
  const book={
   id:"public-smoke-free", title:"Public Reading Smoke Book", author:"Acceptance Fixture",
   category:"mental-health", status:"active", accessType:"free", coverUrl:"images/logo.png",
   shortDescription:"A synthetic wellbeing workbook for browser acceptance.",
   chapters:["First section","Second section","Last section"].map(title=>({title,content:"<p>"+("Reading fixture with practice prompts and clear printable words. ".repeat(115))+"</p>"}))
  };
  const shelfFixtures=[
   {...book,id:"primary-one",title:"Very Long Primary Mathematics and Creative Problem Solving Workbook",author:"SpeakOut Mental Health Outreach",schoolClass:"Primary 1"},
   {...book,id:"primary-two",title:"Primary Two English Language and Comprehension",author:"SpeakOut Mental Health Outreach",schoolClass:"Primary 2"},
   {...book,id:"contemporary",title:"Contemporary Reading and Reflective Story Collection",author:"An exceptionally long author name for typography containment",category:"fiction"},
   {...book,id:"financial",title:"Budgeting and Cash-Flow Workbook",author:"SpeakOut Mental Health Outreach",category:"financial-literacy"},
   {...book,id:"external-paid",title:"External Paid Reading Fixture",accessType:"paid",price:1500,currency:"NGN",purchaseUrl:"https://example.com/book-checkout",category:"mental-health",chapters:[]},
   {...book,id:"native-premium",title:"Native Premium Reading Fixture",accessType:"premium",price:1500,currency:"NGN",category:"mental-health"},
   {id:"reserved-fixture",title:"Reserved Members Workbook Fixture",author:"SpeakOut",category:"mental-health",status:"published",accessType:"members",price:0,contentVersion:"v1",coverUrl:"images/logo.png",shortDescription:"Metadata-only reserved title"}
  ];
  let unexpectedWrites=0;
  const proxied=await browser.newContext({reducedMotion:"reduce"});
  try{
   await proxied.addInitScript(()=>{
    class TestUtterance{constructor(text){this.text=text;}}
    const voices=[{name:"Compact English",lang:"en-GB",voiceURI:"compact",localService:true},{name:"English Enhanced",lang:"en-GB",voiceURI:"enhanced",localService:true},{name:"English Natural",lang:"en-US",voiceURI:"network",localService:false},{name:"French",lang:"fr-FR",voiceURI:"french",localService:true}];
    const control={spoken:0,last:null,paused:false,getVoices(){return voices},speak(u){this.spoken++;this.last=u;this.paused=false;},cancel(){this.paused=false;},pause(){this.paused=true;},resume(){this.paused=false;}};
    Object.defineProperty(window,"speechSynthesis",{configurable:true,value:control});
    Object.defineProperty(window,"SpeechSynthesisUtterance",{configurable:true,value:TestUtterance});
   });
   await proxied.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(!["GET","HEAD"].includes(req.method())){unexpectedWrites++;return route.abort();}
    const js=body=>route.fulfill({status:200,contentType:"text/javascript",headers:{"access-control-allow-origin":origin},body});
    if(url.origin===origin){
     if(url.pathname==="/firebase-config.js")return js('export const auth={currentUser:null},db={},app={options:{projectId:"demo-library-acceptance"}};');
     if(url.pathname==="/progress-tracker.js")return js("export function trackBookOpen(){throw new Error('Guest cannot save book progress');} export function trackBookDownload(){throw new Error('Guest cannot save downloads');}");
     return route.continue();
    }
    if(url.origin!=="https://www.gstatic.com")return route.abort();
    if(/\/firebasejs\/[^/]+\/firebase-auth\.js$/.test(url.pathname))return js("export function onAuthStateChanged(auth,callback){queueMicrotask(()=>callback(null));return ()=>{};}");
    if(/\/firebasejs\/[^/]+\/firebase-firestore\.js$/.test(url.pathname))return js([
     "const book="+JSON.stringify(book)+";",
     "const snap={ id:book.id, data:()=>book, exists:()=>true };",
     "export const doc=(_db,group,id)=>({group,id});",
     "export const getDoc=async ref=>{if(ref.group!=='books')return {exists:()=>false};const item=[book,...fixtures].find(row=>row.id===ref.id);return item?{id:item.id,data:()=>item,exists:()=>true}:{exists:()=>false};};",
     "export const collection=(_db,group)=>({group});",
     "export const query=collection=>collection; export const where=()=>({});",
     "const fixtures="+JSON.stringify(shelfFixtures)+";",
     "export const getDocs=async ref=>{const docs=ref.group==='books'?[snap,...fixtures.map(item=>({id:item.id,data:()=>item,exists:()=>true}))]:[];return {docs,forEach:fn=>docs.forEach(fn)};};",
     "export const setDoc=async()=>{window.__libraryWrites=(window.__libraryWrites||0)+1;throw Error('Guest cannot write');}; export const serverTimestamp=()=>0;"
    ].join("\n"));
    return route.abort();
   });
   const tab=await proxied.newPage();tab.setDefaultTimeout(12000);
   const fitLibrary=async width=>assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Horizontal overflow at "+width+"px: "+tab.url());
   for(const width of [320,390,1280]){
    await tab.setViewportSize({width,height:844});
    const welcome=await tab.goto(origin+"/library-welcome.html",{waitUntil:"domcontentloaded"});
    assert.ok(welcome?.ok(),"Library entrance unavailable");
    await fitLibrary(width);
    const artwork=tab.locator(".welcome-architecture");
    assert.ok(await artwork.isVisible(),"Reading room art missing from entrance at "+width);
    assert.match(await artwork.evaluate(el=>getComputedStyle(el).backgroundImage),/living-library-room\.svg/);
    assert.ok((await tab.request.get(origin+"/images/living-library-room.svg")).ok(),"Reading room artwork asset unavailable");
    assert.equal(await tab.locator("#welcome-title").evaluate(el=>getComputedStyle(el).fontFamily.includes("Georgia")),true,"Entrance editorial typography");
    assert.equal(await tab.locator(".welcome-doors a").count(),4,"All four library destinations must remain available");
    const enter=tab.getByRole("link",{name:"Enter the library",exact:true});
    assert.ok(await enter.isVisible(),"Library entrance CTA missing at "+width);
    // Verify the member door, then exercise the explicit public free-books entrance.
    assert.equal(new URL(await enter.getAttribute("href"),origin).searchParams.get("communityEntry"),"library");
    await tab.getByRole("link",{name:"Discover free books",exact:true}).click();
    await tab.waitForURL(url=>url.pathname==="/e-library.html"&&url.searchParams.get("access")==="free");
    await tab.waitForLoadState("domcontentloaded");
    assert.ok(await tab.locator(".catalogue-back").isVisible(),"Catalogue entrance return missing at "+width);
    assert.equal(await tab.locator(".catalogue-back").getAttribute("href"),"library-welcome.html");
    await tab.locator("#bookGrid article").first().waitFor();
    await tab.locator("#accessFilter").selectOption("all"); // Public metadata remains visible; protected reading is tested below.
    assert.equal(await tab.locator("#bookGrid .shelf-section").count(),5);
    assert.equal(await tab.locator("#bookGrid .shelf-section-head h3").first().textContent(),"Primary 1");
    await fitLibrary(width);
    assert.equal(await tab.locator("#bookGrid").evaluate(el=>el.scrollWidth>el.clientWidth),true);
    const contained=await tab.locator("#bookGrid .shelf-spine").evaluateAll(spines=>spines.every(spine=>{
     const outer=spine.getBoundingClientRect();
     return [".spine-text",".spine-price"].every(selector=>{
      const inner=spine.querySelector(selector).getBoundingClientRect();
      return inner.left>=outer.left-1&&inner.right<=outer.right+1&&inner.top>=outer.top-1&&inner.bottom<=outer.bottom+1;
     });
    }));
    assert.equal(contained,true,"Long titles and author names stay inside spines at "+width+"px");
    await tab.getByRole("button",{name:"Scroll shelves right"}).click();
    await tab.waitForFunction(()=>document.getElementById("bookGrid").scrollLeft>0);
    await tab.locator("#sectionFilter").selectOption("primary-2");
    assert.equal(await tab.locator("#bookGrid article").count(),1);
    assert.equal(await tab.locator("#bookGrid .shelf-section-head h3").textContent(),"Primary 2");
    await tab.locator("#sectionFilter").selectOption("all");
    if(width===390)await tab.screenshot({path:evidence+"/horizontal-reading-rooms-mobile.png",fullPage:true});
    const search=tab.getByRole("searchbox",{name:"Search books",exact:true});
    await search.fill("not-a-fixture");
    assert.equal(await tab.locator("#bookGrid article").count(),0);
    await search.fill("External Paid Reading Fixture");
    await tab.locator("#bookGrid .shelf-spine").click();
    await tab.locator("#shelfDialog[open]").waitFor();
    assert.equal(await tab.locator("#shelfDialog iframe").count(),0,"External seller is never embedded");
    const seller=tab.locator("#shelfDialog a").filter({hasText:"View purchase options"});
    assert.match(await seller.getAttribute("href"),/^book-details\.html\?id=external-paid/);
    assert.equal(await tab.locator('#shelfDialog a[href="https://example.com/book-checkout"]').count(),0);
    await tab.locator("#shelfClose").click();
    await tab.locator("#shelfDialog").waitFor({state:"hidden"});
    await search.fill("Native Premium Reading Fixture");
    await tab.locator("#bookGrid .shelf-spine").click();
    const gate=tab.frameLocator("#shelfBody iframe");
    await gate.getByRole("heading",{name:"Sign in to unlock this book"}).waitFor();
    assert.equal(await gate.locator("#shell").isHidden(),true,"Guest premium reader stays locked");
    assert.equal(new URL(await gate.getByRole("link",{name:"Sign in or create an account"}).getAttribute("href"),origin).searchParams.get("libraryReturn"),"/book-reader.html?id=native-premium");
    await tab.locator("#shelfClose").click();
    await tab.locator("#shelfDialog").waitFor({state:"hidden"});
    await search.fill("Reserved Members Workbook Fixture");
    await tab.locator("#bookGrid .shelf-spine").click();
    const reservedGate=tab.frameLocator("#shelfBody iframe");
    await reservedGate.getByRole("heading",{name:"Sign in to unlock this book"}).waitFor();
    assert.equal(await reservedGate.locator("#shell").isHidden(),true);
    assert.equal(new URL(await reservedGate.getByRole("link",{name:"Sign in or create an account"}).getAttribute("href"),origin).searchParams.get("libraryReturn"),"/book-reader.html?id=reserved-fixture");
    await tab.locator("#shelfClose").click();
    await tab.locator("#shelfDialog").waitFor({state:"hidden"});
    await search.fill(book.title);
    assert.equal(await tab.locator("#bookGrid article").count(),1);
    await fitLibrary(width);
    assert.ok(await tab.locator(".catalogue-entrance").isVisible(),"Focused catalogue heading missing at "+width);
    assert.ok(await tab.locator(".nav-links a[aria-current='page']").isVisible(),"Library navigation missing at "+width);
    assert.equal(await tab.locator(".library-hero h1").evaluate(el=>getComputedStyle(el).fontFamily.includes("Georgia")),true,"Premium editorial typography");
    assert.equal(await tab.locator(".so-mobile-actions").isHidden(),true,"Generic fixed action bar must not obstruct books");
    const spine=tab.locator("#bookGrid .shelf-spine").first();
    assert.equal(await spine.locator(".spine-price").getAttribute("data-access"),"free");
    await tab.emulateMedia({reducedMotion:width===390?"no-preference":"reduce"});
    await spine.click();
    await tab.locator("#shelfDialog[open]").waitFor();
    assert.equal(await spine.evaluate(el=>el.classList.contains("is-out")),true,"Selected spine must leave shelf at "+width+"px");
    if(width===390)await tab.locator("#shelfDialog .shelf-flight").waitFor({state:"attached"});
    else assert.equal(await tab.locator("#shelfDialog .shelf-flight").count(),0);
    assert.match(await tab.locator("#shelfBody iframe").getAttribute("src"),/book-reader\.html\?id=/);
    await tab.frameLocator("#shelfBody iframe").locator("#stage").waitFor();
    // This browser context is shared across widths: the previously saved book
    // must retain its state, not always display the initial Save action.
    const save=tab.locator("#shelfDialog .shelf-actions button").filter({hasText:/^(Save to my shelf|Remove from my shelf)$/});
    await save.waitFor({state:"visible"});
    assert.equal(await save.getAttribute("aria-pressed"),String(width!==320),"Session favourite survives viewport navigation");
    if(await save.getAttribute("aria-pressed")==="true"){
     await save.click();
     assert.equal(await save.getAttribute("aria-pressed"),"false");
    }
    await save.click();
    assert.equal(await save.getAttribute("aria-pressed"),"true");
    assert.equal(await save.textContent(),"Remove from my shelf");
    await tab.locator("#shelfExpand").click();
    assert.equal(await tab.locator("#shelfExpand").getAttribute("aria-pressed"),"true");
    await tab.locator("#shelfExpand").click();
    assert.equal(await tab.locator("#shelfExpand").getAttribute("aria-pressed"),"false");
    assert.equal(await tab.locator("#shelfDialog").evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}),true,"Open reading spread fits viewport");
    if(width===390)await tab.screenshot({path:evidence+"/immersive-book-mobile.png"});
    if(width===1280){await tab.frameLocator("#shelfBody iframe").locator("#backLibraryLink").click();}
    else await tab.getByRole("button",{name:"Close book",exact:true}).click();
    await tab.locator("#shelfDialog").waitFor({state:"hidden"});
    assert.equal(await spine.evaluate(el=>el.classList.contains("is-out")),false,"Selected spine must return before dialog closes at "+width+"px");
    assert.equal(await tab.locator("#shelfDialog .shelf-flight").count(),0);
    assert.equal(await spine.evaluate(el=>el===document.activeElement),true,"Keyboard focus must return to selected spine at "+width+"px");
    await tab.getByRole("button",{name:"My saved books",exact:true}).click();
    assert.equal(await tab.locator("#bookGrid article").count(),1,"Saved book appears on personal shelf");
    await tab.getByRole("button",{name:"All books",exact:true}).click();
    await tab.getByRole("button",{name:"Catalogue",exact:true}).click();
    await fitLibrary(width);
    assert.equal(await spine.isHidden(),true,"Catalogue must hide the spine layout");
    await tab.getByRole("link",{name:"View details for "+book.title,exact:true}).click();
    await tab.locator("#bookArea").waitFor({state:"visible"});
    assert.equal((await tab.locator("#heroTitle").textContent()).trim(),book.title);
    await fitLibrary(width);
    const read=tab.locator("#readOnlineButton");
    await read.focus();await read.press("Enter");
    await tab.locator("#stage").waitFor({state:"visible"});
    assert.equal((await tab.locator("#heroTitle").textContent()).trim(),book.title);
    await fitLibrary(width);
    if(width<=390){
     const drawer=tab.locator("#mobileSectionsButton");
     await drawer.click();assert.equal(await drawer.getAttribute("aria-expanded"),"true");
     await tab.keyboard.press("Escape");assert.equal(await drawer.getAttribute("aria-expanded"),"false");
    }
    const next=tab.locator("#nextBtn");await next.focus();await next.press("Enter");
    await tab.locator("#stage").getByText("Second section",{exact:true}).waitFor();
    assert.equal(await tab.locator("#stage").evaluate(el=>el.classList.contains("reader-page-forward")),true,"Forward page animation must be set at "+width+"px");
    if(width!==390)assert.equal(await tab.locator("#stage").evaluate(el=>getComputedStyle(el,"::after").display),"none");
    await tab.locator("#readingTheme").selectOption("night");
    assert.equal(await tab.locator("body").getAttribute("data-reading-theme"),"night");
    await tab.locator("#readingFocus").click();
    assert.equal(await tab.locator("#readingFocus").getAttribute("aria-pressed"),"true");
    await tab.locator("#readingFocus").click();
    await tab.locator("#readingTheme").selectOption("paper");
    await tab.locator("#readingBookmark").click();
    assert.match(await tab.locator("#readingBookmarkStatus").textContent(),/Sign in to save/);
    await tab.locator("#openAudiobook").click();
    await tab.locator("#audiobookStatus").filter({hasText:/No reviewed audiobook recording/}).waitFor();
    assert.equal(await tab.locator("#chapterAudio").isHidden(),true,"No media player for unpublished chapter recordings");
    assert.equal(await tab.locator("#chapterAudio").getAttribute("src"),null);
    const size=tab.locator("#readerFontButton");
    const before=await tab.locator("#stage").evaluate(el=>getComputedStyle(el).getPropertyValue("--reader-text-size"));
    await size.click();
    const after=await tab.locator("#stage").evaluate(el=>getComputedStyle(el).getPropertyValue("--reader-text-size"));
    assert.notEqual(after,before);
    assert.equal(await tab.locator("#listenVoice option[value='enhanced']").count(),1);
    assert.equal(await tab.locator("#listenVoice option[value='french']").count(),0);
    await tab.locator("#listenBtn").click();
    assert.equal(await tab.evaluate(()=>speechSynthesis.spoken),1);
    assert.equal(await tab.evaluate(()=>speechSynthesis.last.voice.voiceURI),"enhanced");
    assert.equal(await tab.evaluate(()=>speechSynthesis.last.rate),0.9);
    await tab.locator("#listenBtn").click();
    assert.equal(await tab.evaluate(()=>speechSynthesis.paused),true);
    await tab.locator("#listenBtn").click();
    assert.equal(await tab.evaluate(()=>speechSynthesis.paused),false);
    await tab.evaluate(()=>{window.oldNarration=speechSynthesis.last});
    await tab.locator("#listenVoice").selectOption("compact");
    assert.equal(await tab.evaluate(()=>speechSynthesis.last.voice.voiceURI),"compact");
    await tab.evaluate(()=>window.oldNarration.onend());
    assert.equal(await tab.evaluate(()=>speechSynthesis.spoken),2,"Stale utterance must not advance active playback");
    await tab.locator("#stopListenBtn").click();
    assert.equal(await tab.locator("#listenBtn").getAttribute("aria-pressed"),"false");
    assert.equal(await tab.evaluate(()=>window.__libraryWrites||0),0);
    const back=tab.locator("#backLibraryLink");
    assert.equal(new URL(await back.getAttribute("href"),tab.url()).pathname,"/e-library.html");
    await back.click();await tab.waitForURL(url=>url.pathname==="/e-library.html");
    await tab.locator("#bookGrid article").first().waitFor();
    if(width!==320)await tab.screenshot({path:evidence+"/public-library-"+width+".png",fullPage:false});
   }
   for(const alias of ["student-library.html","teacher-library.html","parent-library.html","my-library.html","learning/library.html","learning/e-library.html","learning/my-library.html","portal/library/index.html"]){
    await tab.goto(origin+"/"+alias,{waitUntil:"domcontentloaded"});await tab.waitForURL(url=>url.pathname==="/e-library.html");
    await tab.locator("#bookGrid article").first().waitFor();
    assert.equal(await tab.locator(".library-hero h1").evaluate(el=>getComputedStyle(el).fontFamily.includes("Georgia")),true,alias);
   }
   const roleRoutes=await tab.evaluate(async()=>{
    const {readingLibraryHref}=await import("/js/library-navigation.js");
    return ["student","parent","teacher"].map(role=>[readingLibraryHref({role}),readingLibraryHref({role},true)]);
   });
   assert.deepEqual(roleRoutes,["student","parent","teacher"].map(()=>["e-library.html","e-library.html"]));
   assert.equal(unexpectedWrites,0,"Guest issued an unexpected non-GET request");
   return "320/390/1280px; real page markup and handlers, fixture catalogue and anonymous auth; read-aloud control exercised with a speech mock (no native audio or physical phones).";
  }finally{await proxied.close();}
 });

 await page.goto(origin+"/pages/student-learning.html",{waitUntil:"domcontentloaded"});
 await page.screenshot({path:evidence+"/learning-mobile.png",fullPage:true});
}finally{await context?.close();await browser.close();}
}
if(live)await check("published opportunity API inventory",async()=>{
 const endpoint="https://speakout-platform-api.speakout-platform-api.workers.dev/v1/public/student-opportunities";
 let cursor="";const cursors=new Set(),ids=new Set(),publicSources=[];
 for(let page=0;page<10;page++){
  const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://speakoutmentalhealth.org"},body:JSON.stringify({cursor,category:""}),signal:AbortSignal.timeout(20000),redirect:"error"});
  assert.equal(response.status,200,"Public API");
  const data=await response.json();assert.ok(Array.isArray(data.listings));
  for(const row of data.listings){
   assert.ok(typeof row.id==="string"&&!ids.has(row.id),"Missing/duplicate listing ID");
   assert.ok(Number.isFinite(row.deadlineAt)&&Date.now()<row.deadlineAt,"Expired or malformed deadline");
   assert.ok(Number.isFinite(row.verifiedAt)&&row.verifiedAt>0,"Missing verification time");
   for(const key of ["sourceUrl","applicationUrl"]){const url=new URL(row[key]);assert.equal(url.protocol,"https:");assert.ok(!url.username&&!url.password);}
   ids.add(row.id);
   publicSources.push({id:row.id,title:row.title,organisation:row.organisation,sourceUrl:row.sourceUrl,deadlineAt:row.deadlineAt});
  }
  cursor=data.nextCursor||"";
  if(!cursor){report.opportunityInventory={activePublished:ids.size,target:20,complete:true,providerReverification:false,publicSources};console.log("Public opportunity inventory (already published; provider sources not reverified): "+JSON.stringify(publicSources));assert.ok(ids.size>=20,"Only "+ids.size+" active published opportunities; target 20");return report.opportunityInventory;}
  assert.ok(!cursors.has(cursor),"Repeated pagination cursor");cursors.add(cursor);
 }
 report.opportunityInventory={activePublishedAtLeast:ids.size,target:20,complete:false};throw Error("Pagination exceeded bounded 10-page audit; inventory incomplete");
});
await writeFile(evidence+"/report.json",JSON.stringify(report,null,2)+"\n");
if(results.length)throw Error("Student public acceptance failed: "+results.join(", "));
