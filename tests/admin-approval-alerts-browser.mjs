// Actual Admin Command Center entry point with synthetic identity and Worker responses.
// No real accounts, external network, application records or email delivery.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
const root=resolve(fileURLToPath(new URL("..",import.meta.url)));
const mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml"};
const server=createServer(async(req,res)=>{
 try{
  const path=resolve(root,"."+new URL(req.url,"http://127.0.0.1").pathname);
  if(!path.startsWith(root+"/"))throw Error();
  const data=await readFile(path);
  res.writeHead(200,{"content-type":mime[extname(path)]||"application/octet-stream","cache-control":"no-store"});res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const sample={
 checkedAt:"2026-12-29T07:00:00.000Z",pending:true,incomplete:false,capped:false,lowerBound:3,
 queues:[
  {key:"accounts",label:"Account applications",href:"admin-users.html",count:2,atLeast:false},
  {key:"volunteer-intake",label:"Volunteer review",href:"admin-volunteers.html",count:1,atLeast:false},
  {key:"books",label:"Book submissions",href:"admin-book-submissions.html",count:0,atLeast:false}
 ],
 preference:{emailAvailable:false,emailEligible:true,enabled:false,expiresAt:null,deliveryStatus:"not_sent",lastAcceptedAt:null}
};
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.COMMUNITY_CHROMIUM_BIN||undefined,args:["--no-sandbox"]});
 for(const [width,role,support] of [[320,"super_admin",false],[768,"super_admin",false],[1440,"super_admin",false],[390,"admin",false],[390,"super_admin",true]]){
  const context=await browser.newContext({viewport:{width,height:850}});
  await context.addInitScript(({sample,role,support})=>{
   globalThis.alertFixture=sample;globalThis.fixtureCalls=[];globalThis.fixtureRole=role;globalThis.fixtureSupport=support;
   if(support)localStorage.setItem("speakoutSupportSchoolId","synthetic-school");
  },{sample,role,support});
  await context.route("**/*",route=>{
   const url=new URL(route.request().url());
   const module=body=>route.fulfill({contentType:"application/javascript",body});
   if(url.origin===origin){
    if(url.pathname==="/firebase-config.js")return module('export const auth={currentUser:{uid:"central"}};globalThis.fixtureAuth=auth;export const db={};');
    if(url.pathname==="/launch-role-guard.js")return module('export function requireRoles(roles,fn){fn({uid:"central"},{role:globalThis.fixtureRole,status:"approved",supportMode:globalThis.fixtureSupport});return ()=>{}}');
    if(url.pathname==="/js/platform-api.js")return module(`
      export async function platformRequest(path,data={}) {
        globalThis.fixtureCalls.push({path,data});
        if(globalThis.fixtureError)throw Object.assign(Error("Not authorized"),{status:403});
        if(path.endsWith("/summary"))return structuredClone(globalThis.alertFixture);
        if(path.endsWith("/preference")){
          if(Object.keys(data).join(",")!=="enabled")throw Error("Invalid payload");
          globalThis.alertFixture.preference.enabled=data.enabled;
          globalThis.alertFixture.preference.expiresAt=data.enabled?"2027-03-29T07:00:00.000Z":null;
          return structuredClone(globalThis.alertFixture.preference);
        }
        throw Error("unexpected fixture route");
      }
      export const adminApi={};`);
    if(["/js/account-controls.js","/production-ready.js","/portal-ui.js"].includes(url.pathname))return module("");
    return route.continue();
   }
   if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("firebase-auth.js"))return module('export async function signOut(){};export function onAuthStateChanged(){};');
   if(url.hostname==="www.gstatic.com"&&url.pathname.endsWith("firebase-firestore.js"))return module('export const collection=()=>({}),query=()=>({}),where=()=>({}),doc=()=>({}),limit=()=>({}),startAfter=()=>({});export async function getDocs(){return {forEach(){}}};export async function getDocsFromServer(){return {docs:[],size:0,forEach(){}}};export async function getCountFromServer(){return {data:()=>({count:0})}};export async function getDoc(){return {exists:()=>false}};export async function runTransaction(){return undefined};export const serverTimestamp=()=>({});');
   return route.abort();
  });
  const page=await context.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(origin+"/admin-dashboard.html");
  await page.waitForFunction(()=>document.getElementById("statusBox").textContent.includes("Admin dashboard loaded"));
  if(role!=="super_admin"||support){
   assert.equal(await page.locator("#approval-alerts").isVisible(),false);
   assert.equal(await page.locator("#approval-alerts-nav").isVisible(),false);
   assert.equal(await page.evaluate(()=>fixtureCalls.length),0);
  }else{
   await page.locator("#approval-alerts").waitFor({state:"visible"});
   await page.waitForFunction(()=>document.getElementById("approval-alerts-total").textContent==="3");
   assert.equal(await page.locator("#approval-alerts-nav").isVisible(),true);
   assert.equal(await page.locator("#approval-alerts-items a[href='admin-users.html']").count(),1);
   assert.equal(await page.locator("#approval-alerts-items a[href='admin-volunteers.html']").count(),1);
   assert.equal(await page.locator("#approval-alerts-other").isVisible(),true);
   assert.equal(await page.locator("#approval-alerts-email-toggle").isEnabled(),false);
   const layout=await page.locator("#approval-alerts").evaluate(el=>({scroll:el.scrollWidth,width:el.clientWidth}));
   assert.ok(layout.scroll<=layout.width+1,JSON.stringify(layout));
   if(width===320){
    await page.evaluate(()=>{alertFixture.incomplete=true;alertFixture.queues[1].count=null;alertFixture.lowerBound=2});
    await page.click("#approval-alerts-refresh");
    await page.waitForFunction(()=>document.getElementById("approval-alerts-status").textContent.includes("temporarily unavailable"));
    assert.match(await page.locator("#approval-alerts-total").innerText(),/2\+/);
    assert.match(await page.locator("#approval-alerts-items").innerText(),/Unavailable/);
    await page.evaluate(()=>{alertFixture.preference.emailAvailable=true});
    await page.click("#approval-alerts-refresh");
    await page.waitForFunction(()=>!document.getElementById("approval-alerts-email-toggle").disabled);
    await page.click("#approval-alerts-email-toggle");
    await page.waitForFunction(()=>document.getElementById("approval-alerts-email-toggle").textContent==="Turn off email alerts");
    assert.deepEqual(await page.evaluate(()=>fixtureCalls.filter(c=>c.path.endsWith("/preference")).map(c=>c.data)),[{enabled:true}]);
    await page.click("#approval-alerts-email-toggle");
    await page.waitForFunction(()=>document.getElementById("approval-alerts-preference-result").textContent==="Email alerts turned off.");
    await page.evaluate(()=>{globalThis.fixtureError=true;});
    await page.click("#approval-alerts-refresh");
    await page.waitForFunction(()=>document.getElementById("approval-alerts-status").textContent.includes("no longer verified"));
    assert.equal(await page.locator("#approval-alerts-total").innerText(),"—");
    assert.equal(await page.locator("#approval-alerts-items li").count(),0);
    await page.evaluate(()=>{fixtureAuth.currentUser=null;});
    await page.click("#approval-alerts-refresh");
    assert.equal(await page.locator("#approval-alerts").isVisible(),false);
   }
  }
  assert.deepEqual(errors,[]);await context.close();
  console.log("Approval inbox verified at "+width+"px for "+role+(support?" (delegated support)":""));
 }
}finally{await browser?.close();server.close();}
