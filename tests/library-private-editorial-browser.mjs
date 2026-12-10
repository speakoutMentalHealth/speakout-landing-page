import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const origin="http://127.0.0.1:41791";
const sdk="https://www.gstatic.com/firebasejs/12.14.0/";
const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
const worker=await read("workers/platform-api/src/index.js");
const reviewPath="/v1/admin/book-submissions/review";
const docs=new Map(),writes=[],requests=[],unexpected=[];
function cut(a,b){
  const i=worker.indexOf(a),j=worker.indexOf(b,i+a.length);
  assert.ok(i>=0&&j>i,"Reconcile fixture with Worker");
  return worker.slice(i,j);
}
const helpers=[cut("const clean =","\n"),cut("const normalized = value => clean(value).toLowerCase();","\n"),
  cut("function safeId(","\n\n"),cut("function requireAdmin(","\n\n")].join("\n");
const review=new Function("runTransaction",helpers+"\nreturn async(env,path,data,user)=>{\n"+
  cut('if (path === "'+reviewPath+'")','if (path === "/v1/admin/external-learning/list")')+"\n};")(
  async(_env,fn)=>{
    const pending=[];
    const result=await fn({get:k=>structuredClone(docs.get(k)),set:(k,v)=>pending.push([k,structuredClone(v)])});
    for(const [k,v] of pending){docs.set(k,v);writes.push(k);}
    return result;
  });
const auth=`const uid=location.pathname==="/submit-book.html"?"synthetic-author":"synthetic-reviewer";
export const auth={currentUser:{uid,email:uid+"@example.test",getIdToken:async()=>uid}}, db={};`;
const mockDb=`
export const doc=(_db,c,id)=>c+"/"+id, collection=(_db,c)=>c, serverTimestamp=()=>({seconds:100});
export const getDoc=()=>{throw Error("Unexpected point read");};
export async function setDoc(path,value){
  const r=await fetch("/__fixture/submission",{method:"POST",body:JSON.stringify({path,value})});
  if(!r.ok)throw Error("Rejected fixture submission");
}
export function onSnapshot(path,accept,fail){
  let active=true;
  fetch("/__fixture/"+path).then(async r=>{
    if(!r.ok)throw Error("Rejected fixture collection");
    const rows=await r.json();
    if(active)accept({forEach:fn=>rows.forEach(x=>fn({id:x.id,data:()=>x.value}))});
  }).catch(error=>{if(active)fail(error);});
  return ()=>{active=false;};
}`;
const modules=new Map([
  [sdk+"firebase-auth.js","export const onAuthStateChanged=(auth,fn)=>queueMicrotask(()=>fn(auth.currentUser)), signOut=async()=>{};"],
  [sdk+"firebase-firestore.js",mockDb],
  [origin+"/firebase-config.js",auth],[origin+"/js/firebase-config.js",auth],
  [origin+"/js/platform-config.js","export const PLATFORM_API_BASE=location.origin;"],
  [origin+"/launch-role-guard.js",'import {auth} from "./firebase-config.js"; export const requireRoles=(roles,cb)=>{if(auth.currentUser.uid==="synthetic-reviewer"&&roles.includes("admin"))cb();};'],
  [origin+"/portal-ui.js",""],[origin+"/production-ready.js",""],[origin+"/js/account-controls.js",""]
]);
for(const p of ["js/platform-api.js","js/library-content.js"])modules.set(origin+"/"+p,await read(p));
const pages=new Map();
for(const p of ["submit-book.html","admin-book-submissions.html"])pages.set("/"+p,await read(p));
const browser=await chromium.launch();
try{
  const context=await browser.newContext({serviceWorkers:"block"});
  await context.route(/.+/,async route=>{
    const req=route.request(),u=new URL(req.url());
    const json=(value,status=200)=>route.fulfill({json:value,status});
    if(modules.has(u.href))return route.fulfill({body:modules.get(u.href),contentType:"text/javascript",
      headers:{"access-control-allow-origin":origin}});
    if(["stylesheet","image","font"].includes(req.resourceType()))return route.abort();
    if(u.origin!==origin){unexpected.push(u.href);return route.abort();}
    if(pages.has(u.pathname))return route.fulfill({body:pages.get(u.pathname),contentType:"text/html"});
    if(u.pathname==="/__fixture/submission"&&req.method()==="POST"){
      const {path,value}=req.postDataJSON();
      if(!/^bookSubmissions\/synthetic-author_\d+$/.test(path)||docs.has(path))return json({},400);
      docs.set(path,value);return json({ok:true});
    }
    if(u.pathname==="/__fixture/bookSubmissions"&&req.method()==="GET"){
      if(req.headers().referer!==origin+"/admin-book-submissions.html")return json({},403);
      return json([...docs].filter(([k])=>k.startsWith("bookSubmissions/")).map(([k,value])=>({id:k.split("/")[1],value})));
    }
    if(u.pathname===reviewPath&&req.method()==="POST"){
      if(req.headers().authorization!=="Bearer synthetic-reviewer")return json({},401);
      const body=req.postDataJSON();requests.push(body);
      try{return await json(await review({},reviewPath,body,{uid:"synthetic-reviewer",profile:{role:"admin"}}));}
      catch(error){return json({error:error.message},error.status||500);}
    }
    unexpected.push(u.href);return route.abort();
  });
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/submit-book.html");
  await page.waitForFunction(()=>document.querySelector("#statusBox").textContent.includes("Signed in"),null,{timeout:8000});
  const title="Synthetic editorial browser fixture";
  for(const [key,value] of Object.entries({title,authorName:"Synthetic author",contactEmail:"author@example.test",
    shortDescription:"Synthetic summary",description:"Synthetic description"}))await page.locator("#"+key).fill(value);
  await page.locator("#category").selectOption("general");
  const authorRights=page.locator("#freeDistributionAttestation");
  assert.equal(await authorRights.evaluate(el=>el.validity.valueMissing),true);
  await page.locator("#submitButton").click();assert.equal(docs.size,0);
  await authorRights.check();
  await page.locator("#submitButton").click();
  await page.waitForFunction(()=>document.querySelector("#resultBox").textContent.includes("pending private review"),null,{timeout:8000});
  const [key]=docs.keys();
  assert.equal(docs.size,1);assert.equal(docs.get(key).status,"pending");
  assert.equal(docs.get(key).freeDistributionAttestation,true);
  await page.goto(origin+"/admin-book-submissions.html");
  const card=page.locator(".submission-card").filter({hasText:title});
  const approve=card.getByRole("button",{name:"Approve privately"});
  const rights=card.locator("[data-rights-confirmed]"), editorial=card.locator("[data-editorial-confirmed]");
  await approve.press("Enter");assert.equal(await rights.evaluate(el=>el===document.activeElement),true);
  await rights.press("Space");assert.equal(await rights.isChecked(),true);
  await approve.press("Enter");assert.equal(await editorial.evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(requests,[]);
  await editorial.press("Space");assert.equal(await editorial.isChecked(),true);await approve.press("Enter");
  await page.waitForFunction(()=>document.querySelector("#statusBox").textContent.includes("was not published"),null,{timeout:8000});
  assert.deepEqual(requests,[{submissionId:key.split("/")[1],decision:"approved",note:"",
    rightsConfirmed:true,editorialConfirmed:true}]);
  assert.deepEqual(writes,[key]);assert.equal(docs.size,1);
  assert.equal(docs.get(key).publicationStatus,"not_published");
  await page.reload();
  await card.getByText("Approved (not published)",{exact:true}).waitFor();
  assert.equal(await approve.isDisabled(),true);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log("PASS actual submission/admin pages and review handler: approved privately; no public record written.");
  console.log("Fixture only: no live accounts, release, withdrawal, or production deployment exercised.");
}finally{await browser.close();}
