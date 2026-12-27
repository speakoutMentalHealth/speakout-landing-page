// Actual gateway and entry modules, isolated synthetic Firebase account only.
import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.env.COMMUNITY_UI_BASE_URL||"http://127.0.0.1:8176";
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:["--no-sandbox"]}:{})});
const config=`
const user=()=>sessionStorage.getItem("fixture-user")?{uid:"synthetic-entry-user",email:"fixture@example.test",providerData:[]}:null;
export const app={options:{projectId:"synthetic-test-only"}},auth={currentUser:user()},db={};
const callbacks=new Set();
export function watch(cb){callbacks.add(cb);queueMicrotask(()=>cb(auth.currentUser));return ()=>callbacks.delete(cb);}
export function login(){sessionStorage.setItem("fixture-user","1");auth.currentUser=user();for(const cb of callbacks)cb(auth.currentUser);return {user:auth.currentUser};}
export function logout(){sessionStorage.removeItem("fixture-user");auth.currentUser=null;for(const cb of callbacks)cb(null);}
`;
const authMock=`
export function onAuthStateChanged(auth,cb){return import(BASE+"/js/firebase-config.js").then(m=>m.watch(cb)),()=>{};}
export async function signInWithEmailAndPassword(){return (await import(BASE+"/js/firebase-config.js")).login();}
export async function signOut(){(await import(BASE+"/js/firebase-config.js")).logout();}
export async function setPersistence(){}
export const browserSessionPersistence={},browserLocalPersistence={};
export class GoogleAuthProvider{setCustomParameters(){}}
export async function createUserWithEmailAndPassword(){throw Error("No actual account creation in fixture");}
export async function signInWithPopup(){return (await import(BASE+"/js/firebase-config.js")).login();}
export async function deleteUser(){}
export async function sendPasswordResetEmail(){}
`.replaceAll("BASE",JSON.stringify(base));
const storeMock=`
export const doc=(db,collection,uid)=>({uid});
export function getDocFromServer(ref){const status=sessionStorage.getItem("fixture-status")||"approved";return Promise.resolve({id:ref.uid,exists:()=>true,metadata:{fromCache:false,hasPendingWrites:false},data:()=>({role:"student",status})});}
export const getDoc=getDocFromServer;
export const serverTimestamp=()=>0;export async function runTransaction(){throw Error("Not used in fixture");}
`;
async function context(width){
 const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:"block"});
 await ctx.route("**/*",route=>{
  const u=new URL(route.request().url());
  if(u.origin==="https://www.gstatic.com"&&u.pathname.endsWith("/firebase-auth.js"))return route.fulfill({contentType:"text/javascript",body:authMock,headers:{"access-control-allow-origin":"*"}});
  if(u.origin==="https://www.gstatic.com"&&u.pathname.endsWith("/firebase-firestore.js"))return route.fulfill({contentType:"text/javascript",body:storeMock,headers:{"access-control-allow-origin":"*"}});
  if(!route.request().url().startsWith(base+"/"))return route.abort();
  if(u.pathname==="/js/firebase-config.js")return route.fulfill({contentType:"text/javascript",body:config});
  if(u.pathname==="/js/platform-api.js")return route.fulfill({contentType:"text/javascript",body:"export const onboardingApi={};"});
  return route.continue();
 });
 return ctx;
}
try{
 for(const width of [320,390,820,1440]){
  const ctx=await context(width),page=await ctx.newPage();
  await page.goto(base+"/community-curriculum.html");
  assert.ok(await page.getByRole("heading",{name:"Welcome to your school."}).isVisible());
  assert.equal(await page.locator(".school-wing-grid a").count(),4);
  await page.getByRole("link",{name:"Primary",exact:true}).click();
  await page.waitForURL("**/auth.html?communityEntry=primary#login");
  await page.getByRole("heading",{name:"Enter Primary."}).waitFor();
  assert.equal(await page.locator("#community-entry-back").getAttribute("href"),base+"/community-curriculum.html");
  await page.getByRole("link",{name:"Create an account",exact:true}).filter({visible:true}).first().click();
  await page.getByRole("heading",{name:"Create your SpeakOut account"}).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("communityEntry"),"primary");
  await page.getByRole("tab",{name:"Sign In",exact:true}).click();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.locator("#loginEmail").fill("fixture@example.test");await page.locator("#loginPassword").fill("synthetic-test-only");
  await page.locator("#loginForm button[type=submit]").click();
  await page.waitForURL("**/community-school-primary.html");
  await page.locator('[data-community-entry="primary-1"][data-entry-session="approved"]').waitFor();
  await page.getByRole("link",{name:"Primary 1",exact:true}).click();
  await page.waitForURL("**/community-classroom.html#primary-1");
  await page.goto(base+"/community-curriculum.html");
  await page.locator('[data-community-entry="senior"][data-entry-session="approved"]').waitFor();
  await page.getByRole("link",{name:"Senior Secondary",exact:true}).click();
  await page.waitForURL("**/community-school-senior.html");
  await page.goto(base+"/library-welcome.html");
  await page.locator('.welcome-button[data-entry-session="approved"]').waitFor();
  assert.equal(await page.locator(".welcome-button.primary").getAttribute("href"),"e-library.html");
  await page.goto(base+"/community-skills.html");
  await page.locator('[data-community-entry="skills-budget"][data-entry-session="approved"]').waitFor();
  assert.match(await page.locator('[data-community-entry="skills-budget"]').getAttribute("href"),/^learning-resources\//);
  // Simulate the session ending. Without an approved identity, the door goes back to auth.
  await page.evaluate(async()=>{(await import("/js/firebase-config.js")).logout();});
  await page.locator('[data-community-entry="skills-budget"][data-entry-session="gateway"]').waitFor();
  await page.goto(base+"/community-curriculum.html");
  await page.getByRole("link",{name:"Nursery",exact:true}).click();
  await page.waitForURL("**/auth.html?communityEntry=nursery#login");
  await page.evaluate(()=>sessionStorage.setItem("fixture-status","pending"));
  await page.locator("#loginEmail").fill("fixture@example.test");await page.locator("#loginPassword").fill("synthetic-test-only");
  await page.locator("#loginForm button[type=submit]").click();
  await page.getByText("Your account is pending approval.",{exact:true}).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("communityEntry"),"nursery");
  await ctx.close();
  console.log("PASS preview, precise return, join/sign-in switching, shared session, logout, pending gate at "+width);
 }
 // The static anchor remains gated even when JS and Firebase cannot load.
 const ctx=await browser.newContext({javaScriptEnabled:false});const page=await ctx.newPage();
 await page.goto(base+"/community-curriculum.html");
 await page.getByRole("link",{name:"Junior Secondary",exact:true}).click();
 await page.waitForURL("**/auth.html?communityEntry=junior#login");await ctx.close();
}finally{await browser.close();}
