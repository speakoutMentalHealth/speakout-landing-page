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
export async function getDoc(path){if(path.startsWith('liveMembers/'))return snap(m().members[path.split('/').at(-1)]);if(path.endsWith('/private/meeting'))return snap(m().meeting);if(path.includes('/registrations/'))return snap(m().registration);return snap(m().events&&Object.hasOwn(m().events,path)?m().events[path]:m().event);}
export const getDocFromServer=getDoc;
export async function setDoc(path,d){if(path.startsWith('liveMembers/'))m().members[path.split('/').at(-1)]=d;else if(path.includes('/registrations/'))m().registration=d;}
export async function deleteDoc(path){if(path.startsWith('liveMembers/'))delete m().members[path.split('/').at(-1)];else m().registration=null;}
export function serverTimestamp(){return new Timestamp(Date.now())}
export function writeBatch(){const operations=[];return {set:(p,d)=>operations.push([p,d]),commit:async()=>{for(const [p,d] of operations){if(p.endsWith('/private/meeting'))m().meeting=d;else m().event=d;}}}}
export const query=(...a)=>a,orderBy=x=>({order:x}),documentId=()=>'',limit=x=>({limit:x}),startAfter=x=>({after:x.id});
export async function getDocs(args){const [path,...opts]=args;const all=path==='liveMembers'?m().members:(m().rosters?.[path]||{});const after=opts.find(x=>x.after)?.after;const count=opts.find(x=>x.limit)?.limit||100;const keys=Object.keys(all).sort().filter(k=>!after||k>after).slice(0,count);const docs=keys.map(id=>({id,data:()=>all[id]}));return {docs,size:docs.length};}
export const getDocsFromServer=getDocs;
export async function updateDoc(){}export async function runTransaction(){}
`;
const configMock=`export const auth={get currentUser(){return globalThis.__liveMock.currentUser},set currentUser(v){globalThis.__liveMock.currentUser=v}};export const db={};`;
const guardMock=`export function requireRoles(roles,cb){queueMicrotask(()=>cb(globalThis.__liveMock.currentUser,{status:'approved',role:'super_admin'}));}`;
async function setupMock(page,admin=false){
 await page.addInitScript(({title,admin})=>{
  Date.now=()=>new Date('2026-12-31T18:00:00Z').getTime();
  const signedUser={uid:'synthetic-attendee',email:'test@example.test',displayName:'Synthetic attendee',emailVerified:true};
  const ts=iso=>({toMillis:()=>new Date(iso).getTime(),toDate:()=>new Date(iso)});
  globalThis.__liveMock={callbacks:[],signedUser,currentUser:admin?{uid:'synthetic-admin',emailVerified:true}:null,registration:null,members:{},rosters:{},events:null,meeting:admin?null:{meetUrl:'https://meet.google.com/abc-defg-hij'},event:admin?null:{title,host:'Synthetic host',track:'Wellbeing',state:'open',startAt:ts('2027-01-01T18:00:00Z'),endAt:ts('2027-01-01T19:00:00Z'),watchUrl:'',replayUrl:''}};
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
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN,args:['--no-sandbox']}: {})});await mkdir('artifacts/community-participation-browser',{recursive:true});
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
 await attendee.locator('#membership-form').waitFor({state:'visible'});
 assert.equal(await attendee.evaluate(()=>Object.keys(globalThis.__liveMock.members).length),0);
 // Existing event flow does not subscribe a participant, even after request.
 await attendee.locator('#adult').check();await attendee.locator('#cert-consent').check();await attendee.locator('#registration-source').selectOption('friend');
 await attendee.locator('#submit').click();await attendee.locator('#registered').waitFor({state:'visible'});
 assert.equal(await attendee.evaluate(()=>globalThis.__liveMock.registration.certificateConsent),true);
 assert.equal(await attendee.evaluate(()=>globalThis.__liveMock.registration.source),'friend');
 assert.equal(await attendee.evaluate(()=>Object.keys(globalThis.__liveMock.members).length),0);
 assert.match(await attendee.locator('#registered-message').innerText(),/Request received/);assert.equal(await attendee.locator('#meet').isHidden(),true);
 // Voluntary consent is separate from event registration.
 await attendee.locator('#membership-adult').check();await attendee.locator('#membership-email').check();
 await attendee.locator('#membership-save').click();await attendee.locator('#membership-leave').waitFor({state:'visible'});
 assert.equal(await attendee.evaluate(()=>globalThis.__liveMock.members['synthetic-attendee'].emailOptIn),true);
 assert.equal(await attendee.evaluate(()=>globalThis.__liveMock.members['synthetic-attendee'].whatsapp),'');
 // Simulate host approval from a server read; never share a meet link for a pending request.
 await attendee.evaluate(()=>{globalThis.__liveMock.registration.status='confirmed';globalThis.__liveMock.callbacks.forEach(cb=>cb(globalThis.__liveMock.currentUser));});
 await attendee.locator('#meet').waitFor({state:'visible'});assert.equal(await attendee.locator('#meet').getAttribute('href'),'https://meet.google.com/abc-defg-hij');
 assert.ok(!(await attendee.locator('#share-whatsapp').getAttribute('href')).includes('meet.google.com'));
 await attendee.screenshot({path:'artifacts/community-participation-browser/live-synthetic-confirmed.png',fullPage:true});
 // Simulate a new event record with the same verified account. The quick action
 // explicitly agrees to this event alone and never automatically books a seat.
 await attendee.evaluate(()=>{globalThis.__liveMock.registration=null;globalThis.__liveMock.callbacks.forEach(cb=>cb(globalThis.__liveMock.currentUser));});
 await attendee.locator('#quick-seat-box').waitFor({state:'visible'});assert.equal(await attendee.evaluate(()=>globalThis.__liveMock.registration),null);
 await attendee.locator('#quick-seat').click();await attendee.locator('#registered').waitFor({state:'visible'});
 assert.equal(await attendee.evaluate(()=>globalThis.__liveMock.registration.certificateConsent),false);
 assert.equal(await attendee.evaluate(()=>globalThis.__liveMock.registration.adult),true);
 attendee.once('dialog',dialog=>dialog.accept());
 await attendee.locator('#membership-leave').click();
 await attendee.waitForFunction(()=>document.querySelector('#membership-status').textContent.includes('left the invitation membership'));
 assert.equal(await attendee.evaluate(()=>Object.keys(globalThis.__liveMock.members).length),0);
 assert.equal(await attendee.evaluate(()=>globalThis.__liveMock.registration.status),'requested');
 assert.equal(await attendee.locator('#quick-seat-box').isHidden(),true);
 await attendee.evaluate(()=>{globalThis.__liveMock.currentUser=null;globalThis.__liveMock.callbacks.forEach(cb=>cb(null));});
 await attendee.locator('#membership-auth').waitFor({state:'visible'});assert.equal(await attendee.locator('#membership-form').isHidden(),true);assert.equal(await attendee.locator('#membership-account').innerText(),'');
 assert.equal(await attendee.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await attendee.close();console.log('PASS synthetic attendee request, private join only after confirmation, no auto-subscription, voluntary membership, quick request and revoke.');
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
 // Same selected host view, synthetic-only aggregate counts and current-consent drafts.
 await host.evaluate(()=>{
  const m=globalThis.__liveMock;
  m.rosters['liveEvents/2027-01-01/registrations']={a:{name:'Synthetic A',status:'attended',source:'friend'},b:{name:'Synthetic B',status:'confirmed',source:'social'},c:{name:'Synthetic C',status:'requested'}};
  m.members.a={name:'Synthetic A',emailOptIn:true,email:'a@example.test',whatsappOptIn:false,whatsapp:''};
 });
 await host.locator('#growth-load').click();await host.locator('#growth-metrics').waitFor({state:'visible'});
 assert.match(await host.locator('#growth-metrics').innerText(),/3\s+Current seat records/);
 assert.match(await host.locator('#growth-metrics').innerText(),/1\s+Verified attendance/);
 assert.match(await host.locator('#growth-metrics').innerText(),/1\s+Referred by friend/);
 assert.equal((await host.locator('#growth-metrics').innerText()).includes('Synthetic A'),false);
 assert.equal((await host.locator('#growth-metrics').innerText()).includes('a@example.test'),false);
 assert.match(await host.locator('#growth-note').innerText(),/No previous comparable/);
 await host.locator('#membership-load').click();await host.locator('#membership-roster').waitFor({state:'visible'});
 assert.match(await host.locator('#membership-rows').innerText(),/a@example.test/);
 await host.getByRole('button',{name:'Prepare invite draft'}).click();await host.locator('#membership-draft-field').waitFor({state:'visible'});
 assert.match(await host.locator('#membership-draft').inputValue(),/a@example.test/);
 assert.ok(!(await host.locator('#membership-draft').inputValue()).includes('meet.google.com'));
 // A member leaving after the list was loaded must block the stale draft.
 await host.evaluate(()=>{delete globalThis.__liveMock.members.a});
 await host.getByRole('button',{name:'Prepare invite draft'}).click();
 await host.waitForFunction(()=>document.querySelector('#membership-admin-status').textContent.includes('no longer active'));
 assert.equal(await host.locator('#membership-draft-field').isHidden(),true);
 assert.equal(await host.locator('#membership-roster').isHidden(),true);
 assert.equal(await host.locator('#membership-draft').inputValue(),'');
 await host.screenshot({path:'artifacts/community-participation-browser/live-host-studio.png',fullPage:true});
 await host.setViewportSize({width:390,height:900});assert.equal(await host.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await host.close();console.log('PASS synthetic host setup, publish, private aggregate report, invitation consent recheck, mobile width.');
}finally{await browser?.close();server.close();}
