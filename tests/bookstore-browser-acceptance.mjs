import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

// All browser requests are intercepted. No real Firebase, Paystack, or R2 calls.
const origin="https://speakout-portal-staging.web.app";
const production="https://speaakout-portal.web.app";
const reference="sotest-"+"a".repeat(32),bookId="qa-book",buyer="buyer-a";
const title="Browser acceptance book",author="Test author";
const listing={title,author,status:"published",testCheckoutEnabled:true,currency:"NGN",priceMinor:150000};
const chapters=[{id:"one",title:"Chapter one"},{id:"two",title:"Chapter two"}];
const manuscript="Synthetic private chapter";
const pdf="%PDF-1.7\nSynthetic browser download fixture\n%%EOF";
const files=new Map([
 ["/bookstore-pilot.html","text/html"],["/js/bookstore-pilot.js","text/javascript"],["/js/library-return.js","text/javascript"],
 ["/js/platform-api.js","text/javascript"],["/css/pages/bookstore-pilot.css","text/css"],["/css/pages/premium-library.css","text/css"]
]);
const authModule=`
export const auth={currentUser:null};
export const app={options:{projectId:"speakout-portal-staging"}},db={};
export const listeners=[];
window.__setAccount=uid=>{
 auth.currentUser=uid?{uid,getIdToken:async()=>uid}:null;
 for(const listener of listeners)listener(auth.currentUser);
};
`;
const firestoreModule=`
import {auth} from "https://speakout-portal-staging.web.app/firebase-config.js";
export const collection=(_db,...path)=>({path});
export const doc=collection;
export const query=ref=>ref;
export const where=()=>null,limit=()=>null;
const snap=(id,data)=>({id,exists:()=>!!data,data:()=>data});
async function read(ref,list){
 const res=await fetch("/__fixture__/firestore",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(auth.currentUser?.uid||"")},body:JSON.stringify({path:ref.path,list})});
 if(!res.ok)throw Error("Permission denied");
 return res.json();
}
export async function getDocsFromServer(ref){const rows=await read(ref,true);return {docs:rows.map(r=>snap(r.id,r.data))};}
export async function getDocFromServer(ref){return snap(ref.path.at(-1),await read(ref,false));}
`;
const browser=await chromium.launch({headless:true});
await mkdir("artifacts/bookstore-browser",{recursive:true});
try{
 for(const width of [390,1280]){
  let paid=false,refunded=false,initializeCalls=0,verifyCalls=0,downloadCalls=0;
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:"reduce",acceptDownloads:true});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const entitlement=()=>({userId:buyer,bookId,mode:"test",status:"active",title,chapters});
  const hasAccess=uid=>uid===buyer&&paid&&!refunded;
  await context.route("**/*",async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   const json=(data,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(data)});
   const js=body=>route.fulfill({status:200,contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body});
   if(url.origin===origin||url.origin===production){
    if(files.has(path)){
     const body=await readFile(fileURLToPath(new URL(".."+path,import.meta.url)));
     return route.fulfill({status:200,contentType:files.get(path),body});
    }
    if(path==="/firebase-config.js")return js(authModule);
    if(path==="/js/firebase-config.js")return js('export {auth,app,db} from "../firebase-config.js";');
    if(path==="/js/platform-config.js")return js('export const PLATFORM_API_BASE=location.origin;');
    if(path==="/js/account-controls.js")return js("");
    if(path==="/logo.png")return route.fulfill({status:204,body:""});
    const uid=(req.headers().authorization||"").replace(/^Bearer /,"");
    if(path==="/__fixture__/firestore"){
     const {path:p,list}=req.postDataJSON();
     if(list&&p[0]==="bookstoreListings")return json([{id:bookId,data:listing}]);
     if(list&&p[0]==="bookstoreEntitlements"&&p[1]===uid)return json(hasAccess(uid)?[{id:bookId,data:entitlement()}]:[]);
     if(!hasAccess(uid))return json({error:"Denied"},403);
     if(p.join("/")===("bookstoreEntitlements/"+uid+"/books/"+bookId))return json(entitlement());
     if(p[0]==="bookstoreContent"&&p[1]===bookId&&p[2]==="chapters")return json({status:"released",body:manuscript+" "+p[3]});
     if(p.join("/")===("bookstoreContent/"+bookId+"/downloads/text"))return json({status:"released",mode:"test",downloadAllowed:true,body:"Approved test text"});
     return json(null);
    }
    if(path.startsWith("/v1/bookstore/test/")){
     const action=path.split("/").at(-1),data=req.postDataJSON();
     if(uid!==buyer)return json({error:"Denied"},403);
     if(action==="initialize"){initializeCalls++;assert.equal(data.bookId,bookId);return json({status:"awaiting_payment",bookId,reference,checkoutUrl:"https://checkout.paystack.com/synthetic"});}
     if(action==="verify"){verifyCalls++;assert.equal(data.reference,reference);return json({status:refunded?"refunded":paid?"paid":"not_confirmed",reference,bookId});}
     if(action==="download-edition"){downloadCalls++;assert.equal(data.bookId,bookId);if(!hasAccess(uid)||data.format!=="pdf")return json({error:"Denied"},403);return route.fulfill({status:200,contentType:"application/pdf",body:pdf});}
    }
   }
   if(url.origin==="https://www.gstatic.com"){
    if(path.endsWith("/firebase-auth.js"))return js(`import {listeners} from "${origin}/firebase-config.js";export function onAuthStateChanged(auth,fn){listeners.push(fn);queueMicrotask(()=>fn(auth.currentUser));}`);
    if(path.endsWith("/firebase-firestore.js"))return js(firestoreModule);
   }
   return route.abort();
  });
  await page.goto(origin+"/bookstore-pilot.html");
  await page.locator("#pilot").waitFor({state:"visible"});
  const locked=page.locator("#catalog").getByRole("button",{name:/Open locked book/});
  await locked.waitFor();assert.equal(await locked.isDisabled(),false);
  await locked.click();
  await page.locator("#signin-book").waitFor({state:"visible"});
  assert.equal(new URL(await page.locator("#signin-book a").getAttribute("href"),origin).searchParams.get("libraryReturn"),"/bookstore-pilot.html?id="+bookId);
  assert.equal(initializeCalls,0,"Guest must not initialize a checkout");
  assert.equal(await page.locator("#reader").isHidden(),true);
  await page.locator("#signin-book-close").click();
  await page.evaluate(uid=>window.__setAccount(uid),buyer);
  await locked.waitFor();await locked.click();
  await page.locator("#purchase-book").waitFor({state:"visible"});
  assert.equal(await page.locator("#reader").isHidden(),true);
  await page.locator("#purchase-confirm").click();
  await page.locator("#continue-checkout").waitFor({state:"visible"});
  assert.equal(await page.locator("#continue-checkout").getAttribute("href"),"https://checkout.paystack.com/synthetic");
  assert.equal(initializeCalls,1);
  await page.locator("#verify").click();
  await page.getByText(/Payment has not been confirmed/).waitFor();
  assert.equal(await page.locator("#reader").isHidden(),true);
  paid=true;
  if(width===1280){
   // Simulate the checkout return URL and delayed sign-in, not a real payment.
   await page.goto(origin+"/bookstore-pilot.html?reference="+reference);
   await page.locator("#pilot").waitFor({state:"visible"});
   await page.evaluate(uid=>window.__setAccount(uid),buyer);
  }else await page.locator("#verify").click();
  await page.locator("#chapter-body").filter({hasText:manuscript+" one"}).waitFor();
  assert.match(await page.locator("#reader-title").textContent(),/Unlocked/);
  assert.equal(new URL(page.url()).searchParams.has("reference"),false);
  const unlocked=page.locator("#catalog").getByRole("button",{name:/Open unlocked book/});
  await unlocked.waitFor();
  assert.equal(await page.locator("#catalog .pilot-recover").isHidden(),true);
  await page.locator("#next").click();
  await page.locator("#chapter-body").filter({hasText:manuscript+" two"}).waitFor();
  const save=page.waitForEvent("download");await page.locator("#download-pdf").click();const download=await save;
  assert.equal(download.suggestedFilename(),"speakout-"+bookId+".pdf");
  assert.equal(await readFile(await download.path(),"utf8"),pdf);
  const txt=page.waitForEvent("download");await page.locator("#download-book").click();const textFile=await txt;
  assert.equal(await readFile(await textFile.path(),"utf8"),"Approved test text");
  await page.locator("#download-epub").click();
  await page.getByText("This edition is not available or download access could not be confirmed.").waitFor();
  assert.equal(downloadCalls,2);
  await page.locator("#close-reader").click();await page.locator("#reader").waitFor({state:"hidden"});
  await unlocked.click();await page.locator("#chapter-body").filter({hasText:manuscript+" one"}).waitFor();
  assert.equal(initializeCalls,1,"Reopening an owned book must not initialize another payment");
  await page.screenshot({path:"artifacts/bookstore-browser/paid-reader-"+width+".png",fullPage:true});
  await page.evaluate(()=>window.__setAccount("another-user"));
  await locked.waitFor();assert.equal(await page.locator("#reader").isHidden(),true);
  assert.equal(await page.locator("#chapter-body").textContent(),"");
  assert.equal(await page.locator("#reference").inputValue(),"");
  await page.evaluate(uid=>window.__setAccount(uid),buyer);
  await unlocked.waitFor();await unlocked.click();await page.locator("#chapter-body").filter({hasText:manuscript+" one"}).waitFor();
  refunded=true;
  await page.locator("#reference").fill(reference);await page.locator("#verify").click();
  await page.getByText(/fully refunded/).waitFor();await locked.waitFor();
  assert.equal(await page.locator("#reader").isHidden(),true);
  assert.equal(verifyCalls,3);
  assert.deepEqual(errors,[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Mobile horizontal overflow");
  await context.close();
  console.log("PASS synthetic paid-book browser journey at "+width+"px");
 }
 // Host gate with the same staging project fixture must still deny the production host.
 const context=await browser.newContext();const page=await context.newPage();
 await context.route("**/*",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(files.has(path))return route.fulfill({status:200,contentType:files.get(path),body:await readFile(fileURLToPath(new URL(".."+path,import.meta.url)))});
  if(path==="/firebase-config.js")return route.fulfill({contentType:"text/javascript",body:authModule});
  if(path==="/js/firebase-config.js")return route.fulfill({contentType:"text/javascript",body:'export {auth,app,db} from "../firebase-config.js";'});
  if(path==="/js/platform-config.js"||path==="/js/account-controls.js")return route.fulfill({contentType:"text/javascript",body:path.includes("config")?'export const PLATFORM_API_BASE="";':""});
  if(path.endsWith("/firebase-auth.js"))return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:"export function onAuthStateChanged(){}"});
  if(path.endsWith("/firebase-firestore.js"))return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:"export const collection=()=>{},doc=()=>{},query=()=>{},where=()=>{},limit=()=>{},getDocsFromServer=()=>{},getDocFromServer=()=>{};"});
  return route.abort();
 });
 await page.goto(production+"/bookstore-pilot.html");
 await page.getByText(/available only on the staging site/).waitFor();
 assert.equal(await page.locator("#pilot").isHidden(),true);
 await context.close();
 console.log("PASS production host remains blocked");
}finally{await browser.close();}
