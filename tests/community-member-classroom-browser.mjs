import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const origin='https://speakout-portal-staging.web.app',root=resolve(new URL('..',import.meta.url).pathname),records=new Map();
const script={contentType:'text/javascript'};
const config=`export const auth={currentUser:null,app:{options:{projectId:'speakout-portal-staging'}}},db={app:auth.app};
const callbacks=new Set();
window.fixture={profile:null,auth,watch(cb){callbacks.add(cb);cb(auth.currentUser)},set(uid,role='student',status='approved'){this.profile=uid?{uid,role,status}:null;auth.currentUser=uid?{uid}:null;for(const c of callbacks)c(auth.currentUser);}};`;
const firestore=`export const doc=(db,c,uid)=>({uid});export async function getDocFromServer(ref){const p=window.fixture.profile;return {id:ref.uid,exists:()=>!!p,metadata:{fromCache:false,hasPendingWrites:false},data:()=>p};}`;
const backend=`import {auth} from './firebase-config.js';export const observeAccount=cb=>window.fixture.watch(cb);export const leaveAccount=async()=>window.fixture.set(null);export async function readAccountMarkers(uid){if(auth.currentUser?.uid!==uid)throw Error('owner');return window.readFixture(uid);}
export async function changeMarker(uid,id,marked){if(auth.currentUser?.uid!==uid)throw Error('owner');return window.changeFixture(uid,id,marked);}`;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
try{
 const newPage=async()=>{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});const page=await context.newPage();
  await page.exposeFunction('readFixture',uid=>[...(records.get(uid)||[])]);
  await page.exposeFunction('changeFixture',(uid,id,marked)=>{assert.equal(uid,'student-a');assert.equal(id,'weekly-p1-t1-m-w1');const ids=records.get(uid)||new Set();marked?ids.add(id):ids.delete(id);records.set(uid,ids);return {planId:'primary-1-core-t1',ids:[...ids]};});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin==='https://www.gstatic.com'&&url.pathname.endsWith('firebase-firestore.js'))return route.fulfill({...script,headers:{'access-control-allow-origin':'*'},body:firestore});
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/js/firebase-config.js')return route.fulfill({...script,body:config});
   if(url.pathname==='/js/community-member-session.js'||url.pathname==='/js/community-member-practice-backend.js')return route.fulfill({...script,body:backend});
   if(!/^\/(community-member-classroom\.html|js\/[a-z0-9-]+\.js|css\/pages\/[a-z0-9-]+\.css|images\/[a-z0-9/_.-]+)$/i.test(url.pathname))return route.abort();
   try{return route.fulfill({contentType:types[extname(url.pathname)]||'application/octet-stream',body:await readFile(resolve(root,url.pathname.slice(1)))});}catch{return route.fulfill({status:404});}
  });
  await page.goto(origin+'/community-member-classroom.html#primary-1');await page.locator('#member-login').waitFor({state:'visible'});return page;
 };
 const a=await newPage();assert.equal(await a.locator('#classroom-view').innerText(),'');
 await a.evaluate(()=>window.fixture.set('teacher-a','teacher'));await a.getByText('An approved student account is required.').waitFor();
 await a.evaluate(()=>window.fixture.set('student-a'));await a.locator('#member-choose').waitFor({state:'visible'});assert.equal(await a.evaluate(()=>performance.getEntriesByType('resource').some(entry=>entry.name.includes('/js/community-curriculum-model.js'))),false);
 await a.locator('#member-enter').click();
 await a.getByRole('heading',{name:'Welcome to Primary 1!'}).waitFor();
 assert.equal(await a.evaluate(()=>document.activeElement.id),'classroom-heading');
 assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal(await a.locator('#member-entry').isVisible(),false);
 assert.equal(await a.getByRole('link',{name:'Exit class',exact:true}).getAttribute('href'),'community-member-classroom.html');
 assert.equal(await a.locator('.sitebar,.so-campus-global,.so-campus-local,.learner-trail,.footer').filter({visible:true}).count(),0);
 await a.getByRole('button',{name:'Start my first lesson →'}).click();await a.getByRole('button',{name:'Finish',exact:true}).click();await a.getByRole('button',{name:'I have practised this lesson'}).click();
 await a.getByRole('button',{name:'Practised ✓ · Undo'}).waitFor();
 assert.equal(records.get('student-a').size,1);
 assert.equal(await a.evaluate(()=>localStorage.length),0);
 const b=await newPage();await b.evaluate(()=>window.fixture.set('student-a'));await b.locator('#member-enter').click();await b.getByRole('heading',{name:'Welcome to Primary 1!'}).waitFor();assert.match(await b.locator('.learner-progress-label').first().innerText(),/1 of 10 practised/);
 await b.evaluate(()=>window.fixture.set('student-b'));await b.locator('#member-choose').waitFor({state:'visible'});assert.equal(await b.locator('#classroom-view').innerText(),'');
 await b.locator('#member-enter').click();await b.getByRole('heading',{name:'Welcome to Primary 1!'}).waitFor();assert.match(await b.locator('.learner-progress-label').first().innerText(),/0 of 10 practised/);
 assert.equal(await b.locator('#member-entry').isVisible(),false);
 await b.evaluate(()=>window.dispatchEvent(new Event('offline')));await b.getByText('Private practice cleared. Reconnect to resume.').waitFor();assert.equal(await b.locator('#classroom-view').innerText(),'');assert.ok(await b.locator('#member-entry').isVisible());
 console.log('Synthetic private classroom: role gate, save acknowledgement, cross-device reload, account isolation and offline clearing passed.');
}finally{await browser.close();}
