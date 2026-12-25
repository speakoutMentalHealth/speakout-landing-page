// Actual Community account UI and role controller; isolated synthetic Firebase surface.
// No real backend, credentials, tokens, or protected member records are used.
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(new URL('..',import.meta.url).pathname);
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
const destinations=new Set(['student-dashboard.html','parent-dashboard.html','teacher-dashboard.html','school-dashboard.html','admin-dashboard.html','ambassador-dashboard.html','contributor.html','volunteer-dashboard.html']);
const mockConfig=`
export const auth={currentUser:null};
export const db={};
const observers=new Set();
window.__roleFixture={
  profile:null, hold:null,
  set(uid,profile){auth.currentUser=uid?{uid}:null;this.profile=profile;for(const observer of observers) observer(auth.currentUser);},
  on(observer){observers.add(observer);observer(auth.currentUser);},
  read(){return this.hold || Promise.resolve(this.profile);}
};
`;
const authModule='export function onAuthStateChanged(auth, observer){window.__roleFixture.on(observer);return ()=>{};}';
const firestoreModule=`
export function doc(db, collection, uid){if(collection!=='users')throw new Error('Unexpected collection');return {uid};}
export async function getDocFromServer(ref){const value=await window.__roleFixture.read();if(value?.failure)throw new Error('fixture denied');return {id:ref.uid,exists:()=>!!value,metadata:{fromCache:!!value?.fromCache,hasPendingWrites:!!value?.hasPendingWrites},data:()=>value};}
`;
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost'); const path=decodeURIComponent(url.pathname.slice(1));
    if(path.includes('..')){res.writeHead(404);res.end();return;}
    if(path==='js/firebase-config.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(mockConfig);return;}
    if(path==='js/account-controls.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end('/* fixture: only Community workspace is under test */');return;}
    if(destinations.has(path)){assert.equal(url.search,'');res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end('<h1>Verified fixture destination: '+path+'</h1>');return;}
    const buf=await readFile(resolve(root,path));res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream'});res.end(buf);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const out=resolve(root,'artifacts/community-identity-browser');await mkdir(out,{recursive:true});
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.PWA_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  // No external requests except the explicitly intercepted synthetic Firebase modules.
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin)return route.continue();
    const body=url.pathname.endsWith('/firebase-auth.js')?authModule:url.pathname.endsWith('/firebase-firestore.js')?firestoreModule:null;
    if(url.origin==='https://www.gstatic.com' && body)return route.fulfill({status:200,contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body});
    return route.abort();
  });
  const page=await context.newPage();await page.goto(origin+'/community-account.html');
  await page.waitForFunction(()=>!!window.__roleFixture);
  const panel=page.locator('[data-community-workspace]'), title=page.locator('[data-workspace-title]'), action=page.locator('[data-workspace-open]');
  const expected=async(el,value)=>{await el.waitFor({state:'visible'});await page.waitForFunction(text=>document.querySelector('[data-workspace-title]')?.textContent===text,value);};
  const set=(uid,profile)=>page.evaluate(([uid,profile])=>window.__roleFixture.set(uid,profile),[uid,profile]);
  assert.equal(await panel.isVisible(),false);
  const profiles={student:'Student',parent:'Parent',teacher:'Teacher',school:'School',school_admin:'School administrator',admin:'Administrator',super_admin:'Super administrator',ambassador:'Ambassador',contributor:'Contributor',volunteer:'Volunteer'};
  for(const [role,label] of Object.entries(profiles)){
    await set('fixture-a',{uid:'fixture-a',status:'approved',role});
    await expected(title,label+' workspace');
    assert.equal(await action.textContent(),'Open '+label.toLowerCase()+' dashboard');
    assert.equal(await page.locator('[data-workspace-departments] a').count(),3);
  }
  await set('fixture-a',{uid:'fixture-a',status:'approved',role:'teacher'});
  await expected(title,'Teacher workspace');
  await page.locator('[data-workspace-departments] a[href="entrances/academy.html"]').click();
  await page.waitForURL(origin+'/entrances/academy.html');
  await page.goBack();await page.waitForFunction(()=>!!window.__roleFixture);
  await set('fixture-a',{uid:'fixture-a',status:'approved',role:'teacher'});await expected(title,'Teacher workspace');
  await action.scrollIntoViewIfNeeded();
  const buttonBox=await action.boundingBox(), shortcutsBox=await page.locator('[data-workspace-shortcuts]').boundingBox();
  assert.ok(buttonBox.y+buttonBox.height<=shortcutsBox.y,'Primary dashboard action precedes department shortcuts on mobile');
  await page.screenshot({path:resolve(out,'synthetic-teacher-mobile.png')});
  await page.setViewportSize({width:1440,height:900});await panel.scrollIntoViewIfNeeded();await page.screenshot({path:resolve(out,'synthetic-teacher-desktop.png')});
  // Change role behind the rendered card. First click must re-render, not navigate.
  await page.evaluate(()=>window.__roleFixture.profile={uid:'fixture-a',status:'approved',role:'parent'});
  await action.click();await expected(title,'Parent workspace');assert.equal(new URL(page.url()).pathname,'/community-account.html');
  await action.click();await page.waitForURL(origin+'/parent-dashboard.html');
  await page.goto(origin+'/community-account.html');await page.waitForFunction(()=>!!window.__roleFixture);
  for(const profile of [{status:'suspended',role:'admin'}, {status:'approved',role:'unknown'}, {status:'approved',role:'admin',uid:'different'}, {status:'approved',role:'admin',hasPendingWrites:true}, {status:'approved',role:'admin',fromCache:true}, {failure:true}]){
    await set('fixture-a',profile);
    await page.waitForFunction(()=>!document.querySelector('[data-workspace-retry]').hidden);
    assert.equal(await action.isVisible(),false);assert.equal(await title.textContent(),'');
  }
  await set('fixture-a',{status:'approved',role:'student'});
  await expected(title,'Student workspace');
  await page.evaluate(()=>{
    window.__roleFixture.hold=new Promise(resolve=>window.__releaseRole=resolve);
    window.__roleFixture.set('fixture-a',{status:'approved',role:'student'});
    window.__roleFixture.set(null,null);
    window.__releaseRole({status:'approved',role:'admin'});
  });
  await page.waitForTimeout(100);assert.equal(await panel.isVisible(),false);
  await context.close();console.log('Community identity browser: 10 workspaces, role-change, guarded navigation, approval/owner/cache checks and stale sign-out verified with synthetic fixtures.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
