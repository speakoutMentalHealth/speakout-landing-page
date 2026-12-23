// Isolated acceptance: both domains and auth/API dependencies are intercepted. No real data or network.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(new URL('..',import.meta.url).pathname);
const out=resolve(root,'artifacts/community-mindcheck-browser');await mkdir(out,{recursive:true});
const stage='https://speakout-portal-staging.web.app',prod='https://speakoutmentalhealth.org';
const api='https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/mindcheck/community-status';
const sdk='https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js';
const fixtureConfig=`
 const listeners=new Set();
 export const auth={currentUser:{uid:'synthetic-user',getIdToken:async()=>'synthetic-token',getIdTokenResult:async()=>({authTime:new Date().toISOString(),token:'synthetic-token'})},authStateReady:async()=>{},listeners};
 window.__syntheticAccount=(uid)=>{auth.currentUser=uid?{uid,getIdToken:async()=>'synthetic-token',getIdTokenResult:async()=>({authTime:new Date().toISOString(),token:'synthetic-token'})}:null;listeners.forEach(fn=>fn(auth.currentUser));};
`;
const fixtureSDK=`export function onAuthStateChanged(auth,callback){auth.listeners.add(callback);queueMicrotask(()=>callback(auth.currentUser));return ()=>auth.listeners.delete(callback);} export async function signOut(){window.__syntheticAccount(null);}`;
const pagePaths=new Set(['/mindcheck-community.html','/css/pages/community-app.css','/css/pages/community-mindcheck.css','/js/mindcheck-community-web.js','/js/account-controls.js','/css/account-controls.css','/images/logo.png','/images/community-mindcheck.webp']);
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp'};
let requests=0,delayed=false,metricImports=0;
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],executablePath:process.env.PWA_CHROMIUM_PATH||undefined});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.href===api){
   const headers={'Access-Control-Allow-Origin':stage,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'private,no-store','Content-Type':'application/json'};
   if(request.method()==='OPTIONS'){await route.fulfill({status:204,headers,body:''});return;}
   requests++;assert.equal(request.method(),'POST');assert.equal(request.headers()['authorization'],'Bearer synthetic-token');assert.equal(request.postData(),'{}');
   if(delayed)await new Promise(r=>setTimeout(r,500));
   await route.fulfill({status:200,headers,body:JSON.stringify({schemaVersion:1,eligible:true,consentApproved:true})}).catch(error=>{if(!delayed)throw error;});return;
  }
  if(url.href===sdk){await route.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:fixtureSDK});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/firebase-config.js'){await route.fulfill({contentType:'application/javascript',body:'export * from "./js/firebase-config.js";'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/firebase-config.js'){await route.fulfill({contentType:'application/javascript',body:fixtureConfig});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/account-session.js'){await route.fulfill({contentType:'application/javascript',body:`export const loginUrl='/auth.html';export async function logoutSession(){window.__syntheticAccount(null);}`});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/learner-appearance.js'){await route.fulfill({contentType:'application/javascript',body:'export function enhanceAppearance(){}'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/sign-in-metrics.js'){metricImports++;await route.fulfill({contentType:'application/javascript',body:'export function recordSignIn(){}'});return;}
  if([stage,prod].includes(url.origin)&&pagePaths.has(url.pathname)){
   await route.fulfill({contentType:types[extname(url.pathname)]||'application/octet-stream',body:await readFile(resolve(root,url.pathname.slice(1)))});return;
  }
  await route.abort();
 });
 const page=await context.newPage();
 await page.goto(prod+'/mindcheck-community.html',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'Your space, your pace.'}).waitFor();
 assert.equal(await page.locator('#mc-pilot').isVisible(),false);assert.equal(requests,0);
 assert.equal(await page.locator('[data-mindcheck-journey]').count(),10);
 await page.getByRole('button',{name:'Logout',exact:true}).waitFor();
 assert.equal(metricImports,0);
 await page.evaluate(()=>window.__syntheticAccount(null));
 await page.getByRole('link',{name:'Login',exact:true}).waitFor();
 await page.evaluate(()=>window.__syntheticAccount('synthetic-user'));
 await page.getByRole('button',{name:'Logout',exact:true}).waitFor();
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});const dimensions=await page.evaluate(()=>({page:document.documentElement.scrollWidth,viewport:innerWidth}));assert(dimensions.page<=dimensions.viewport+1,JSON.stringify(dimensions));
  if(width===390||width===1440)await page.screenshot({path:resolve(out,'mindcheck-hub-'+width+'.png'),fullPage:true});
 }
 await page.goto(stage+'/mindcheck-community.html',{waitUntil:'domcontentloaded'});
 await page.locator('#mc-pilot').waitFor({state:'visible'});assert.equal(requests,0);
 await page.locator('#mc-check-status').click();await page.waitForFunction(()=>document.getElementById('mc-pilot-result').textContent.includes('Reviewed adult pilot approval'));
 assert.equal(requests,1);assert.equal(await page.locator('#mc-pilot-result').isVisible(),true);
 await page.locator('#mc-clear-status').click();assert.equal(await page.locator('#mc-pilot-result').isVisible(),false);
 delayed=true;await page.locator('#mc-check-status').click();await page.waitForFunction(()=>document.getElementById('mc-check-status').disabled);
 await page.evaluate(()=>window.__syntheticAccount(null));await page.waitForTimeout(750);
 assert.equal(await page.locator('#mc-pilot-result').isVisible(),false);
 assert.equal(await page.locator('#mc-check-status').isEnabled(),true);
 delayed=false;
 await page.locator('#mc-check-status').click();await page.locator('#mc-signin').waitFor({state:'visible'});
 await page.evaluate(()=>window.__syntheticAccount('synthetic-second'));assert.equal(await page.locator('#mc-pilot-result').isVisible(),false);
 await page.locator('#mc-check-status').click();await page.waitForFunction(()=>document.getElementById('mc-pilot-result').textContent.includes('Reviewed adult pilot approval'));
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));assert.equal(await page.locator('#mc-pilot-result').isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});assert.equal(metricImports,0);
 await context.close();
 console.log('MindCheck web hub: responsive navigation, explicit staging status, account-switch and pagehide privacy passed.');
}finally{await browser.close();}
