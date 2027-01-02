import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const origin='https://speakout-portal-staging.web.app',root=resolve(new URL('..',import.meta.url).pathname),records=new Map();
const script={contentType:'text/javascript'};
const config=`export const auth={currentUser:null,app:{options:{projectId:'speakout-portal-staging'}}},db={app:auth.app};
const callbacks=new Set();
window.fixture={profile:null,auth,watch(cb){callbacks.add(cb);cb(auth.currentUser)},set(uid,role='student',status='approved'){this.profile=uid?{uid,role,status}:null;auth.currentUser=uid?{uid,getIdToken:async()=>uid}:null;for(const c of callbacks)c(auth.currentUser);}};`;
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
   if(url.origin==='https://speakout-platform-api-staging.speakout-platform-api.workers.dev'&&url.pathname.startsWith('/v1/community-progression/')){
    const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'Authorization, Content-Type','cache-control':'no-store'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const restricted=route.request().headers().authorization==='Bearer student-c';
    const action=url.pathname.split('/').at(-1),body=route.request().postDataJSON();
    if(action==='status')return route.fulfill({headers,json:restricted?{enabled:true,placement:'primary-2',record:{grade:'primary-2',term:2,graduated:false},readiness:{passed:false,missing:['Term 2: Released term examination']},classes:['nursery-1','nursery-2','nursery-3','primary-1','primary-2','primary-3','primary-4','primary-5','primary-6','jss-1','jss-2','jss-3','ss-1','ss-2','ss-3'].map((grade,i)=>({grade,state:i<4?'revision':i===4?'current':'locked'}))}:{enabled:false}});
    if(action==='access'&&restricted){const allowed=body.grade==='primary-2';return route.fulfill({status:allowed?200:403,headers,json:allowed?{allowed:true,grade:body.grade,currentTerm:2,maximumTerm:2}:{error:'Locked'}});}
    return route.fulfill({status:400,headers,json:{error:'Unexpected progression call'}});
   }
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/js/firebase-config.js')return route.fulfill({...script,body:config});
   if(url.pathname==='/js/community-member-practice-backend.js')return route.fulfill({...script,body:backend});
   if(!/^\/(community-member-classroom\.html|js\/[a-z0-9-]+\.js|css\/pages\/[a-z0-9-]+\.css|images\/[a-z0-9/_.-]+)$/i.test(url.pathname))return route.abort();
   try{return route.fulfill({contentType:types[extname(url.pathname)]||'application/octet-stream',body:await readFile(resolve(root,url.pathname.slice(1)))});}catch{return route.fulfill({status:404});}
  });
  await page.goto(origin+'/community-member-classroom.html#primary-1');await page.locator('#member-login').waitFor({state:'visible'});return page;
 };
 const a=await newPage();assert.equal(await a.locator('#classroom-view').innerText(),'');
 await a.evaluate(()=>window.fixture.set('teacher-a','teacher'));await a.getByText('An approved student account is required.').waitFor();
 await a.evaluate(()=>window.fixture.set('student-a'));await a.locator('#member-choose').waitFor({state:'visible'});await a.locator('#member-enter').click();
 await a.getByRole('heading',{name:'Welcome to Primary 1!'}).waitFor();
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
 const restricted=await newPage();await restricted.evaluate(()=>window.fixture.set('student-c'));await restricted.locator('#member-progression').waitFor({state:'visible'});
 assert.equal(await restricted.locator('#member-grade option[value=primary-3]').isDisabled(),true);
 assert.equal(await restricted.locator('#member-grade option[value=primary-1]').isDisabled(),false);
 await restricted.locator('#member-grade').selectOption('primary-2');await restricted.locator('#member-enter').click();
 await restricted.getByRole('heading',{name:'Welcome to Primary 2!'}).waitFor();
 await restricted.getByRole('button',{name:'Choose a subject →'}).click();
 await restricted.locator('.learner-subject').filter({hasText:'Mathematics'}).first().click();
 assert.equal(await restricted.getByRole('button',{name:'Term 3 · Locked'}).isDisabled(),true);
 assert.equal(await restricted.getByRole('button',{name:'Term 2',exact:true}).getAttribute('aria-pressed'),'true');
 console.log('Synthetic private classroom: role gate, save acknowledgement, cross-device reload, account isolation and offline clearing passed.');
}finally{await browser.close();}
