import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),server=createServer(async(req,res)=>{
 try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!path.startsWith(root+sep))throw Error('invalid');const blob=await readFile(path);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'})[extname(path)]||'application/octet-stream');res.end(blob);}catch{res.statusCode=404;res.end('not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const title='If You Had Just 24 Hours to Live, What Would You Do Differently?';
let browser;
// These browser stubs exercise UI branches only; Firebase emulator tests remain authoritative for isolation.
const authMock=`
export class GoogleAuthProvider{}
export function onAuthStateChanged(auth,cb){globalThis.__liveMock.callbacks.push(cb);queueMicrotask(()=>cb(auth.currentUser));}
export async function signInWithPopup(auth){auth.currentUser=globalThis.__liveMock.signedUser;globalThis.__liveMock.callbacks.forEach(cb=>cb(auth.currentUser));return {user:auth.currentUser};}
`;
const firestoreMock=`
export class Timestamp{constructor(ms){this.ms=ms;}toMillis(){return this.ms;}toDate(){return new Date(this.ms)}static fromDate(d){return new Timestamp(d.getTime())}static fromMillis(ms){return new Timestamp(ms)}}
export function doc(db,...parts){return parts.join('/')}
export function collection(db,...parts){return parts.join('/')}
const m=()=>globalThis.__liveMock;
const snap=(d)=>({exists:()=>!!d,data:()=>d});
export async function getDoc(path){if(path.endsWith('/private/meeting'))return snap(m().meeting);if(path.includes('/registrations/'))return snap(m().registration);return snap(m().event);}
export async function setDoc(path,d){if(path.includes('/registrations/'))m().registration=d;}
export async function deleteDoc(){m().registration=null;}
export function serverTimestamp(){return new Timestamp(Date.now())}
export function writeBatch(){const operations=[];return {set:(p,d)=>operations.push([p,d]),commit:async()=>{for(const [p,d] of operations){if(p.endsWith('/private/meeting'))m().meeting=d;else m().event=d;}}}}
export const query=(...a)=>a,orderBy=x=>x,documentId=()=>'',limit=x=>x,startAfter=x=>x;
export async function getDocs(){return {docs:[],size:0}}
export async function updateDoc(){}export async function runTransaction(){}
`;
const configMock=`export const auth={get currentUser(){return globalThis.__liveMock.currentUser},set currentUser(v){globalThis.__liveMock.currentUser=v}};export const db={};`;
const guardMock=`export function requireRoles(roles,cb){queueMicrotask(()=>cb(globalThis.__liveMock.currentUser,{status:'approved',role:'super_admin'}));}`;
async function setupMock(page,admin=false){
 await page.addInitScript(({title,admin})=>{
  Date.now=()=>new Date('2026-12-31T18:00:00Z').getTime();
  const signedUser={uid:'synthetic-attendee',email:'test@example.test',displayName:'Synthetic attendee',emailVerified:true};
  const ts=iso=>({toMillis:()=>new Date(iso).getTime(),toDate:()=>new Date(iso)});
  globalThis.__liveMock={callbacks:[],signedUser,currentUser:admin?{uid:'synthetic-admin',emailVerified:true}:null,registration:null,meeting:admin?null:{meetUrl:'https://meet.google.com/abc-defg-hij'},event:admin?null:{title,host:'Synthetic host',track:'Wellbeing',state:'open',startAt:ts('2027-01-01T18:00:00Z'),endAt:ts('2027-01-01T19:00:00Z'),watchUrl:'',replayUrl:''}};
 },{title,admin});
 await page.route('**/*',route=>{
  const url=route.request().url();
  const modules={
   [base+'/js/firebase-config.js']:configMock,
   [base+'/launch-role-guard.js']:guardMock,
   'https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js':authMock,
   'https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js':firestoreMock,
   [base+'/js/account-controls.js']:''
  };
  if(Object.hasOwn(modules,url))return route.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:modules[url]});
  return url.startsWith(base+'/')?route.continue():route.abort();
 });
}
try{
 browser=await chromium.launch({headless:true});await mkdir('artifacts/community-participation-browser',{recursive:true});
 for(const width of [360,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});
  await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  await page.goto(base+'/speakout-live.html');await page.waitForSelector('#cards article');
  assert.equal(await page.locator('#cards article').count(),8);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.locator('#event-title').innerText(),title);
  assert.equal(await page.locator('#event-cta').getAttribute('href'),'#registration');
  await page.locator('.hero-visual img').evaluate(img=>img.decode());
  await page.screenshot({path:'artifacts/community-participation-browser/live-'+width+'.png',fullPage:true});
  await page.locator('#track').selectOption('Wellbeing');await page.locator('#month').selectOption('01');assert.equal(await page.locator('#cards article').count(),5);
  await page.locator('#cards button').nth(1).click();await page.waitForFunction(()=>document.querySelector('#event-title').textContent==='Why Do We Keep Postponing the Things That Make Us Happy?');
  assert.match(await page.locator('#share-whatsapp').getAttribute('href'),/2027-01-09/);
  const download=page.waitForEvent('download');await page.locator('#calendar').click();assert.equal((await download).suggestedFilename(),'speakout-live-2027-01-09.ics');
  assert.equal(await page.locator('#register').isHidden(),true);assert.equal(await page.locator('#meet').isHidden(),true);
  await page.locator('#query').fill('impossible-match-123');assert.equal(await page.locator('#cards article').count(),0);
  await page.locator('#clear').click();assert.equal(await page.locator('#cards article').count(),8);
  await page.goto(base+'/speakout-live.html?event=2027-01-01#event');assert.equal(await page.locator('#event-title').innerText(),title);
  await page.goto(base+'/admin-live.html');assert.equal(await page.locator('#workspace').isHidden(),true);
  await page.close();console.log('PASS '+width+'px public catalogue, image, deep links, filters, ICS and fail-closed admin.');
 }
 const attendee=await browser.newPage({viewport:{width:390,height:900}});
 await setupMock(attendee);await attendee.goto(base+'/speakout-live.html?event=2027-01-01#registration');
 await attendee.locator('#register').waitFor({state:'visible'});assert.match(await attendee.locator('#event-state').innerText(),/Registration open/);
 assert.match(await attendee.locator('#member-sign-in').getAttribute('href'),/communityEntry=live&liveEvent=2027-01-01/);
 await attendee.locator('#google').click();await attendee.locator('#signed-fields').waitFor({state:'visible'});
 await attendee.locator('#adult').check();await attendee.locator('#submit').click();await attendee.locator('#registered').waitFor({state:'visible'});
 assert.match(await attendee.locator('#registered-message').innerText(),/Request received/);assert.equal(await attendee.locator('#meet').isHidden(),true);
 // Simulate host approval from a server read; never share a meet link for a pending request.
 await attendee.evaluate(()=>{globalThis.__liveMock.registration.status='confirmed';globalThis.__liveMock.callbacks.forEach(cb=>cb(globalThis.__liveMock.currentUser));});
 await attendee.locator('#meet').waitFor({state:'visible'});assert.equal(await attendee.locator('#meet').getAttribute('href'),'https://meet.google.com/abc-defg-hij');
 assert.ok(!(await attendee.locator('#share-whatsapp').getAttribute('href')).includes('meet.google.com'));
 await attendee.screenshot({path:'artifacts/community-participation-browser/live-synthetic-confirmed.png',fullPage:true});await attendee.close();console.log('PASS synthetic attendee request, private join revealed only after confirmed state, public-safe share.');
 const host=await browser.newPage({viewport:{width:1280,height:900}});await setupMock(host,true);await host.goto(base+'/admin-live.html');
 await host.locator('#workspace').waitFor({state:'visible'});await host.locator('#save').waitFor({state:'visible'});
 await host.waitForFunction(()=>!document.querySelector('#save').disabled);
 assert.equal(await host.locator('#open-registration').isDisabled(),true);
 assert.match(await host.locator('#create-meet').getAttribute('href'),/calendar.google.com\/calendar\/render\?/);
 assert.match(await host.locator('#public-url').inputValue(),/speakout-live.html\?event=2027-01-01#event/);
 await host.locator('#meet').fill('https://meet.google.com/abc-defg-hij');await host.locator('#ready').check();assert.equal(await host.locator('#open-registration').isEnabled(),true);
 await host.locator('#open-registration').click();await host.waitForFunction(()=>document.querySelector('#session-state').textContent==='Registration open');
 assert.equal(await host.locator('#state').inputValue(),'open');assert.equal(await host.evaluate(()=>globalThis.__liveMock.event.state),'open');
 assert.ok(!(await host.locator('#public-url').inputValue()).includes('meet.google.com'));
 assert.equal(await host.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await host.screenshot({path:'artifacts/community-participation-browser/live-host-studio.png',fullPage:true});await host.close();console.log('PASS synthetic host setup, readiness, publish, public link and state.');
}finally{await browser?.close();server.close();}
