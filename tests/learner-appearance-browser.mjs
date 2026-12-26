
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";

const base=process.env.LEARNER_APPEARANCE_LIVE==="1"?"https://speakoutmentalhealth.org":"http://127.0.0.1:5000";
const live=base.startsWith("https:");
if(live){
 const assets=["css/learner-portal.css","css/pages/course-details.css","css/pages/certificate-center.css","css/pages/learning-portfolio.css","css/pages/external-learning-submit.css","css/pages/my-learning.css","css/pages/role-dashboard.css","course-details.html","certificate-center.html","learning-portfolio.html","external-learning-submit.html","my-learning.html","student-profile.html","student-dashboard.html","my-courses.html","certificates.html","teacher-dashboard.html","parent-dashboard.html"];
 for(const file of assets){const response=await fetch(base+"/"+file+"?appearance-verification="+Date.now(),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});assert.equal(response.status,200,file);assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(file),"Deployed asset differs from tested checkout: "+file);}
 console.log("Verified exact official-domain assets: "+assets.length);
}
const output="artifacts/learner-appearance";
await mkdir(output,{recursive:true});
const internal={id:"theme-internal",title:"Synthetic digital foundations",category:"digital",courseType:"internal",status:"active",free:true,certificateEligible:true,certificate:{available:true,issuer:"SpeakHub Academy"},description:"Synthetic appearance test; no real school or learner records.",outcomes:["Understand computer basics"],audience:["secondary","university","teachers"],modules:[
 ["Computer Foundations","Hardware, software, operating systems and basic navigation."],
 ["Files and Folders","Creating, naming, organizing, copying and backing up files."],
 ["Internet and Search","Browsers, search skills, downloads and evaluating sources."],
 ["Passwords and Authentication","Strong passwords, password managers and MFA."],
 ["Phishing and Social Engineering","Suspicious messages, links, urgency and verification."],
 ["Privacy and Digital Footprint","Permissions, oversharing, scams and data protection."]
].map(([title,description])=>({title,description,lessons:[{title:"Synthetic lesson",content:"Synthetic test fixture word ".repeat(240)}]}))};
const firestoreStub=`export const doc=(db,...path)=>path;
export const collection=(...x)=>x; export const getDocs=async()=>({docs:[]}); export const query=(...x)=>x; export const where=(...x)=>x;
export const getDoc=async path=>{const item=path[0]==="users"?{uid:"appearance-fixture",status:"approved",role:"student"}:path[0]==="courses"&&path[1]==="theme-internal"?${JSON.stringify(internal)}:null;return {id:path.at(-1),exists:()=>!!item,data:()=>item}};`;
const js=(route,body)=>route.fulfill({contentType:"application/javascript",body});
const browser=await chromium.launch({headless:true});
const results=[];
async function contrast(page,selectors){
  return page.evaluate(selectors=>{
    const rgb=value=>{const values=value.match(/[\d.]+/g)?.map(Number);return values&&values.length>=3?[...values.slice(0,3),values[3]??1]:null};
    const blend=(front,back)=>front.slice(0,3).map((v,i)=>v*front[3]+back[i]*(1-front[3]));
    const luminance=rgb=>rgb.slice(0,3).map(value=>{const s=value/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    function background(element){
      let paints=[];
      for(let current=element;current;current=current.parentElement){
        const style=getComputedStyle(current),color=rgb(style.backgroundColor);
        if(style.backgroundImage!=="none")return null;
        if(color&&color[3]>0)paints.push(color);
        if(color&&color[3]===1){let resolved=color.slice(0,3);for(const layer of paints.slice(0,-1).reverse())resolved=blend(layer,resolved);return resolved;}
      }
      return null;
    }
    return selectors.flatMap(selector=>{
      const nodes=[...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility==="visible"&&e.textContent.trim());
      return nodes.map(element=>{
        const style=getComputedStyle(element),raw=rgb(style.color),bg=background(element);
        if(!raw||!bg)return {selector,text:element.textContent.trim().slice(0,60),unresolved:true};
        const fg=blend(raw,bg),a=luminance(fg),b=luminance(bg);
        return {selector,text:element.textContent.trim().slice(0,60),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),foreground:style.color,background:bg};
      });
    });
  },selectors);
}
async function inspect(page,label,selectors,{allowGradient=false}={}){
  const rows=await contrast(page,selectors);
  assert.ok(rows.length>0,label+" had no visible test targets");
  const failed=rows.filter(r=>r.unresolved?!allowGradient:r.ratio<4.5);
  assert.deepEqual(failed,[],label+" contrast failures");
  const measured=rows.filter(r=>!r.unresolved);
  assert.ok(measured.length>0,label+" measured no solid backgrounds");
  results.push({label,measured:measured.length,minimum:Number(Math.min(...measured.map(r=>r.ratio)).toFixed(2)),gradientSkipped:rows.length-measured.length});
}
async function routeContext(context){
  await context.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("firebase-firestore.js"))return js(route,firestoreStub);
    if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("firebase-auth.js"))return js(route,'export const onAuthStateChanged=(auth,fn)=>{queueMicrotask(()=>fn({uid:"appearance-fixture"}));return ()=>{}};');
    if(url.origin!==base)return route.abort();
    if(url.pathname==="/firebase-config.js")return js(route,"export const auth={};export const db={};");
    if(url.pathname==="/js/platform-api.js")return js(route,'export const externalLearningApi={status:async()=>({record:{status:"started"}}),start:async()=>({})};');
    if(url.pathname==="/js/account-controls.js")return js(route,'import {enhanceAppearance} from "./learner-appearance.js";enhanceAppearance();');
    // Other role/feature controllers are suppressed only inside this local visual
    // test. Their real authorization and business operations are covered by existing UAT.
    if(url.pathname==="/auth-guard.js"||(url.pathname.startsWith("/js/learner/")&&!url.pathname.endsWith("/course-details.js")))return js(route,"export {};");
    return route.continue();
  });
}
async function appearance(page,theme){
  await page.waitForFunction(()=>document.documentElement.dataset.learnerAppearance);
  const control=page.getByRole("combobox",{name:"Appearance",exact:true});
  await control.selectOption(theme);
  await page.waitForFunction(theme=>document.documentElement.dataset.learnerAppearance===theme,theme);
}
async function showFixture(page,path){
  await page.evaluate(path=>{
    const show=id=>{const e=document.getElementById(id);if(e){e.hidden=false;e.classList.remove("hidden","initially-hidden");e.style.display="block";}};
    if(path==="certificate-center.html"){
      const result=document.getElementById("resultCard");result.classList.add("show");
      document.getElementById("resultRecipient").textContent="Synthetic learner";
      document.getElementById("resultCourse").textContent="Synthetic course";
      document.getElementById("statusBox").className="status-box success";document.getElementById("statusBox").textContent="Synthetic verified result";
      show("externalCredentialNote");document.getElementById("externalCredentialNote").textContent="External credential verification information";
    }
    if(path==="external-learning-submit.html"){show("contentArea");show("reviewBox");document.getElementById("reviewFeedback").textContent="Synthetic review";}
    if(path==="my-learning.html"){
      show("learningContent");document.getElementById("learningCards").innerHTML='<article class="learning-card"><h3>Sample course</h3><p>Sample educational description</p></article>';
    }
    if(path==="certificates.html")document.getElementById("rows").innerHTML='<tr><td>Example credential</td><td>Example course</td><td>Pending</td></tr>';
  },path);
}
try{
 for(const [width,height] of [[390,844],[768,1024],[1440,1000]]){
  for(const theme of ["light","dark"]){
   const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width,height},colorScheme:theme});
   await routeContext(ctx);
   const page=await ctx.newPage();
   for(const id of ["theme-internal","ibm-data-fundamentals"]){
    await page.goto(base+"/course-details.html?id="+id,{waitUntil:"domcontentloaded"});
    await page.locator("#courseArea").waitFor({state:"visible",timeout:20000});
    await appearance(page,theme);
    const external=id==="ibm-data-fundamentals";
    assert.equal(await page.locator("#moduleList .module").count(),external?0:6);
    if(external){
      assert.equal(await page.locator(".external-pathway-step").count(),3);
      assert.ok(await page.locator("#certificateBox").innerText().then(s=>s.includes("IBM SkillsBuild")));
      assert.ok(await page.locator(".external-pathway-step").evaluateAll(steps=>steps.every(step=>{const a=step.querySelector("strong").getBoundingClientRect(),b=step.querySelector("span").getBoundingClientRect();return a.bottom<=b.top;})));
    }
    await inspect(page,`course-${id}-${theme}-${width}`,["#courseArea .panel h2","#description","#certificateBox","#certificateBox strong","#certificateBox small","#actions a","#pills .pill",...(external?["#externalNotice > strong","#externalNotice p",".external-pathway-step strong",".external-pathway-step span","#externalTrackingStatus"]:["#moduleList .module strong","#moduleList .module div"])]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,"Page overflows horizontally");
    if(width===390){
      await page.locator(external?"#externalNotice":"#moduleList").scrollIntoViewIfNeeded();
      await page.screenshot({path:`${output}/${id}-${theme}-mobile.png`});
      await page.locator("#certificateBox").scrollIntoViewIfNeeded();
      await page.screenshot({path:`${output}/${id}-${theme}-credential-mobile.png`});
    }
   }
   const pages={
    "certificate-center.html":[".cert-card h2",".check-list li",".portal-box h3",".portal-box p",".how-card h4",".how-card p",".status-box.success",".result-body .meta-item strong","#externalCredentialNote"],
    "learning-portfolio.html":[".portfolio-metric strong",".portfolio-metric span",".portfolio-panel h2:not(.cv-box h2)",".identity-avatar"],
    "external-learning-submit.html":[".panel h2",".field label",".check li",".notice.warn",".review-box p"],
    "my-learning.html":[".learning-card h3",".learning-card p",".learning-shortcuts a",".learning-tabs button"],
    "student-profile.html":[".panel h2",".field label","label"],
    "student-dashboard.html":[".student-discovery strong",".student-discovery small",".student-quick-links a"],
    "my-courses.html":[".card.metric strong",".panel label",".panel h2"],
    "certificates.html":[".card.metric strong","th","td"],
    "teacher-dashboard.html":[".stat strong",".card h3",".field label"],
    "parent-dashboard.html":[".stat strong",".card h3",".field label"]
   };
   // The same real feature styles and markup are examined without using production accounts.
   for(const [path,selectors] of Object.entries(pages)){
    await page.goto(base+"/"+path,{waitUntil:"domcontentloaded"});
    await appearance(page,theme);
    await showFixture(page,path);
    await inspect(page,`${path}-${theme}-${width}`,selectors,{allowGradient:true});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,path+" overflow");
   }
   await ctx.close();
  }
 }
 // Verify persisted appearance and OS-following mode on actual course page.
 const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:390,height:844},colorScheme:"dark"});
 await routeContext(ctx);const page=await ctx.newPage();
 await page.goto(base+"/course-details.html?id=theme-internal");await page.locator("#courseArea").waitFor({state:"visible"});
 await page.getByRole("combobox",{name:"Appearance",exact:true}).selectOption("system");
 await page.waitForFunction(()=>document.documentElement.dataset.learnerAppearance==="dark");
 await page.emulateMedia({colorScheme:"light"});
 await page.waitForFunction(()=>document.documentElement.dataset.learnerAppearance==="light");
 await appearance(page,"dark");await page.reload();await page.locator("#courseArea").waitFor({state:"visible"});
 await page.waitForFunction(()=>document.documentElement.dataset.learnerAppearance==="dark");
 await ctx.close();
 console.log(JSON.stringify({ok:true,results},null,2));
} finally {await browser.close();}
