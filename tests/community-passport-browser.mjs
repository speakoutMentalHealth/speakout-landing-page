// Synthetic transport; never contact the real account or records service.
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const root=resolve(new URL('..',import.meta.url).pathname),out=resolve(root,'artifacts/community-passport-browser');
await mkdir(out,{recursive:true});
const origin='https://speakout-portal-staging.web.app',api='https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/learning/dashboard';
const project='speakout-portal-staging';
const config=`
export const auth={currentUser:null,app:{options:{projectId:'${project}'}}},db={app:{options:{projectId:'${project}'}}};
const observers=new Set();
window.__passportFixture={profile:null,wait:null,auth,on(cb){observers.add(cb);cb(auth.currentUser)},set(uid,profile){this.profile=profile;auth.currentUser=uid?{uid,getIdToken:async()=>uid+'-token'}:null;for(const cb of observers)cb(auth.currentUser);},read(){return this.wait||Promise.resolve(this.profile);}};
`;
const auth="export function onAuthStateChanged(auth,callback){window.__passportFixture.on(callback);return ()=>{};}";
const firestore=`export const doc=(db,c,uid)=>({uid});export async function getDocFromServer(ref){const p=await window.__passportFixture.read();return {id:ref.uid,exists:()=>!!p,metadata:{fromCache:!!p?.fromCache,hasPendingWrites:!!p?.pendingWrites},data:()=>p};}`;
const fixture=uid=>({progress:[{userId:uid,courseTitle:'Synthetic Foundations',percent:37,privateNote:'PRIVATE-MARKER'}],certificates:[{userId:uid,courseTitle:'Synthetic achievement',certificateIssuer:'SpeakHub',status:'active',verificationCode:'PRIVATE-MARKER'}],externalCredentials:[{title:'<img src=x onerror=alert(1)>',issuer:'Synthetic provider',status:'pending_review',credentialNumber:'PRIVATE-MARKER'}],externalLearning:[],truncated:false});
const paths=new Set(['/community-passport.html','/css/pages/community-app.css','/css/pages/community-participation.css','/css/pages/community-passport.css','/images/logo.png','/js/community-passport-controller.js','/js/community-passport-model.js','/js/community-passport-web.js']);
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png'};
let apiCalls=0,hold=null;
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.PWA_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.href===api){
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'authorization,content-type'}});
   apiCalls++;assert.equal(req.method(),'POST');assert.equal(req.postData(),'{}');assert(!req.headers().cookie);
   const token=req.headers().authorization;assert.match(token,/^Bearer fixture-[ab]-token$/);
   const uid=token.slice(7,-6);if(hold)await hold.promise;
   const data=uid==='fixture-a'?fixture(uid):{progress:[],certificates:[],externalCredentials:[],truncated:false};
   return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':origin,'cache-control':'private, no-store'},body:JSON.stringify(data)}).catch(()=>{});
  }
  if(url.origin==='https://www.gstatic.com'&&/firebase-(auth|firestore)\.js$/.test(url.pathname))return route.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:url.pathname.endsWith('firebase-auth.js')?auth:firestore});
  if(url.origin===origin&&url.pathname==='/js/firebase-config.js')return route.fulfill({contentType:'text/javascript',body:config});
  if(url.origin===origin&&url.pathname==='/js/account-controls.js')return route.fulfill({contentType:'text/javascript',body:'/* synthetic account header */'});
  if(url.origin===origin&&paths.has(url.pathname)){
   const bytes=await readFile(resolve(root,url.pathname.slice(1)));
   return route.fulfill({contentType:types[extname(url.pathname)],body:bytes});
  }
  return route.abort();
 });
 const page=await context.newPage();await page.goto(origin+'/community-passport.html');await page.waitForFunction(()=>!!window.__passportFixture);
 await page.locator('#passport-guest').waitFor({state:'visible'});assert.equal(apiCalls,0);assert(await page.locator('#passport-records').isHidden());
 const set=(uid,profile)=>page.evaluate(([uid,profile])=>window.__passportFixture.set(uid,profile),[uid,profile]);
 await set('fixture-a',{uid:'fixture-a',status:'approved',role:'student'});await page.locator('#passport-records').waitFor({state:'visible'});
 assert.equal(await page.getByText('37% complete',{exact:true}).count(),1);
 assert.equal(await page.getByText('Synthetic provider · Pending review',{exact:true}).count(),1);
 assert.equal(await page.locator('#passport-records img').count(),0);assert.equal(await page.getByText('<img src=x onerror=alert(1)>',{exact:true}).count(),1);assert(!(await page.locator('body').textContent()).includes('PRIVATE-MARKER'));
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+width);if(width===390||width===1440)await page.screenshot({path:resolve(out,'passport-synthetic-'+width+'.png'),fullPage:true});}
 await page.evaluate(()=>window.dispatchEvent(new Event('offline')));assert(await page.locator('#passport-records').isHidden());assert.equal(await page.locator('#passport-courses article').count(),0);
 await set('fixture-b',{uid:'fixture-b',status:'approved',role:'student'});await page.locator('#passport-records').waitFor({state:'visible'});assert.equal(await page.locator('#passport-course-count').textContent(),'0');assert.equal(await page.getByText('Synthetic Foundations',{exact:true}).count(),0);
 for(const profile of [{status:'pending',role:'student',approved:true},{status:'approved',role:'student',uid:'other'},{status:'approved',role:'student',fromCache:true},{status:'approved',role:'teacher'}]){
  const before=apiCalls;await set('fixture-a',profile);await page.waitForFunction(()=>document.getElementById('passport-state').textContent!=='Verifying your current approved account…');assert(await page.locator('#passport-records').isHidden());assert.equal(apiCalls,before);
 }
 // An actual delayed network response cannot reintroduce records after logout.
 let release;hold={promise:new Promise(r=>release=r)};
 const before=apiCalls;await set('fixture-a',{status:'approved',role:'student'});
 for(let i=0;i<100&&apiCalls===before;i++)await page.waitForTimeout(20);
 assert.equal(apiCalls,before+1);await set(null,null);await page.locator('#passport-guest').waitFor({state:'visible'});release();hold=null;await page.waitForTimeout(100);assert(await page.locator('#passport-records').isHidden());assert.equal(await page.locator('#passport-courses article').count(),0);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:resolve(out,'passport-guest-mobile.png'),fullPage:true});
 await context.close();console.log('PASS: Passport responsive design, guest/approved/denied/other-role, safe text, offline clearing, account switch and late response cancellation.');
}finally{await browser?.close();}
