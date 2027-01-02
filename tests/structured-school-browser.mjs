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
   if(action==="school-status")return route.fulfill({headers,json:{mode:"structured-school",application:records.get(id)||null,academic:null,officialProgressionAvailable:false}});
   if(action==="admission-request"){assert.equal(body.grade,"primary-1");assert.deepEqual(Object.keys(body).sort(),["grade","requestId"]);const application={grade:body.grade,mode:"independent",status:"requested"};records.set(id,application);return route.fulfill({headers,json:{application}});}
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
 await page.getByRole("button",{name:"Submit placement request"}).click();
 await page.getByText("Placement request received. It has not enrolled you or unlocked assessment credit.",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Advance when verified"}).count(),0);
 await page.getByRole("button",{name:"Withdraw request"}).click();await page.getByText("Request withdrawn.",{exact:true}).waitFor();
 await page.evaluate(()=>window.fixture.set("student-other"));
 await page.getByRole("button",{name:"Submit placement request"}).waitFor();
 assert.equal(await page.getByText("No current placement request.",{exact:true}).count(),1);
 await page.evaluate(()=>window.dispatchEvent(new Event("offline")));
 await page.getByText("Private records cleared. Reconnect to resume.",{exact:true}).waitFor();
 assert.equal(await page.locator("#ss-workspace").innerText(),"");
 assert.equal(await page.evaluate(()=>localStorage.length),0);
 console.log("PASS: single structured academic route and separate library, responsive layout, placement request, cancellation, account isolation and offline clearing at "+width+"px");
 await ctx.close();
 }
 assert.ok(calls.some(c=>c.action==="admission-request"));
}finally{await browser.close();}
