// Trusted same-repository staging job only. Temporary, explicitly synthetic students and newsroom fixtures.
// No real accounts, production data, payments, messages, clinical answers or permanent changes.
import {createSign,randomBytes} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {readDashboard,STAGING_API} from '../apps/community-mobile/src/platform.ts';
import {readAcademy} from '../apps/community-mobile/src/academy-api.ts';
import {readLibrary} from '../apps/community-mobile/src/library-api.ts';
import {readMindCheckStatus} from '../apps/community-mobile/src/mindcheck-api.ts';
import {readCommunityNews} from '../apps/community-mobile/src/participation-model.js';
import {passportAPI} from '../js/community-passport-model.js';
const PROJECT='speakout-portal-staging',HOST='https://speakout-portal-staging.web.app';
const WORKER='https://speakout-platform-api-staging.speakout-platform-api.workers.dev';
const AUTH_KEY='AIzaSyAfe0T3E__vQBxZKQHpoiABrSXOfXkh7FA';
const assert=(value,message)=>{if(!value)throw Error(message);};
assert(process.env.FIREBASE_SERVICE_ACCOUNT_FILE,'Staging credentials must come from the existing protected workflow.');
const service=JSON.parse(await readFile(process.env.FIREBASE_SERVICE_ACCOUNT_FILE,'utf8'));
assert(service.project_id===PROJECT&&STAGING_API===WORKER&&passportAPI(new URL(HOST).hostname)===WORKER+'/v1/learning/dashboard','Refusing a non-staging environment.');
const signatureStaging=process.env.SPEAKOUT_SIGNATURE_STAGING==='1';
// Fail before creating any fixtures if the exact candidate shell is not staged.
if(signatureStaging)await import('./community-staging-hosting.mjs');
const tag='community-uat-'+Date.now()+'-'+randomBytes(5).toString('hex');
const emails=['a','b'].map(x=>tag+'-'+x+'@example.test');
const password='Stage-'+randomBytes(24).toString('base64url')+'!9a';
const names={course:'Synthetic Community course '+tag,certificate:'Synthetic Community certificate '+tag,credential:'Synthetic Community credential '+tag};
const newsId='000-'+tag+'-published',draftId='000-'+tag+'-draft';
const docs=new Set(),plannedDocs=new Set(),practiceDocs=new Map(),results=[];
let browser=null,adminToken='',currentStep='staging authorization';
const firestore='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents';
const authURL=op=>'https://identitytoolkit.googleapis.com/v1/accounts:'+op+'?key='+AUTH_KEY;
const adminAuth=op=>'https://identitytoolkit.googleapis.com/v1/projects/'+PROJECT+'/accounts:'+op;
const safeId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{5,128}$/.test(id);
const fetchSafe=async(url,options={})=>fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(25000),...options});
async function jsonRequest(url,method,body,token){
 const r=await fetchSafe(url,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,headers:r.headers,data:await r.json().catch(()=>null)};
}
async function adminAccess(){
 const now=Math.floor(Date.now()/1000),encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const jwt=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:service.client_email,sub:service.client_email,aud:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit',iat:now,exp:now+3500});
 const signer=createSign('RSA-SHA256');signer.update(jwt);const assertion=jwt+'.'+signer.sign(service.private_key).toString('base64url');
 const response=await fetchSafe('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
 const data=await response.json().catch(()=>null);assert(response.ok&&typeof data?.access_token==='string','Staging authorization failed.');return data.access_token;
}
function value(v){if(typeof v==='string')return {stringValue:v};if(typeof v==='boolean')return {booleanValue:v};if(Number.isInteger(v))return {integerValue:String(v)};throw Error('Unsupported fixture field.');}
const fields=record=>Object.fromEntries(Object.entries(record).map(([k,v])=>[k,value(v)]));
async function createDoc(path,record){
 plannedDocs.add(path);
 const response=await jsonRequest(firestore+'/'+path+'?currentDocument.exists=false','PATCH',{fields:fields(record)},adminToken);
 assert(response.status===200,'Synthetic fixture creation failed (HTTP '+response.status+').');docs.add(path);
}
async function changeStatus(uid,status){
 assert(safeId(uid)&&docs.has('users/'+uid),'Refusing an unrelated profile update.');
 const response=await jsonRequest(firestore+'/users/'+uid+'?updateMask.fieldPaths=status&currentDocument.exists=true','PATCH',{fields:fields({status})},adminToken);
 assert(response.status===200,'Synthetic approval change failed.');
}
async function signup(email){
 const response=await jsonRequest(authURL('signUp'),'POST',{email,password,returnSecureToken:true});
 assert(response.status===200&&safeId(response.data?.localId)&&typeof response.data?.idToken==='string','Synthetic staging signup failed (HTTP '+response.status+').');
 const uid=response.data.localId;
 await createDoc('users/'+uid,{uid,email,firstName:'Synthetic',lastName:'Community tester',fullName:'Synthetic Community tester',role:'student',status:'approved',createdAt:new Date().toISOString(),syntheticFixture:tag});
 return {uid,token:response.data.idToken,email};
}
const tokenOf=user=>async()=>user.token;
async function denied(path,expected,body={},token){
 const response=await jsonRequest(WORKER+path,'POST',body,token);
 assert(response.status===expected,'Unexpected authorization result at '+path+' (HTTP '+response.status+').');
}
async function check(name,fn){currentStep=name;await fn();results.push(name);console.log('PASS: '+name);}
async function removeFixture(path){
 // Only exact document paths created by this run. No collection or prefix deletion.
 for(let attempt=0;attempt<3;attempt++){
  try{
   const existing=await jsonRequest(firestore+'/'+path,'GET',undefined,adminToken);
   if(existing.status===404)return true;
   if(existing.status!==200||existing.data?.fields?.syntheticFixture?.stringValue!==tag)return false;
   const version=existing.data.updateTime;
   if(typeof version!=='string'||!version)return false;
   const r=await fetchSafe(firestore+'/'+path+'?currentDocument.updateTime='+encodeURIComponent(version),{method:'DELETE',headers:{authorization:'Bearer '+adminToken}});if(r.ok||r.status===404)return true;
  }catch{}
  await new Promise(r=>setTimeout(r,1000*(attempt+1)));
 }
 return false;
}
async function removePracticeFixture(path,uid){
 // No arbitrary prefix deletion: this exact plan was created by the synthetic UI.
 // Verify the owner profile still belongs to this run, then compare the exact record
 // schema and delete conditionally at its observed version.
 const exactPlans=new Map([['communityStudyProgress/'+uid+'/plans/jss-2-digital-technologies-t1',1023],['communityStudyProgress/'+uid+'/plans/primary-1-core-t1',1]]);
 if(!safeId(uid)||!docs.has('users/'+uid)||!exactPlans.has(path))return false;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const owner=await jsonRequest(firestore+'/users/'+uid,'GET',undefined,adminToken);
   if(owner.status!==200||owner.data?.fields?.syntheticFixture?.stringValue!==tag)return false;
   const existing=await jsonRequest(firestore+'/'+path,'GET',undefined,adminToken);
   if(existing.status===404)return true;
   const f=existing.data?.fields;
   if(existing.status!==200||Object.keys(f||{}).length!==2||f.kind?.stringValue!=='unreviewed-study-markers-v1'||!/^\d+$/.test(f.mask?.integerValue||'')||Number(f.mask.integerValue)<1||Number(f.mask.integerValue)>exactPlans.get(path))return false;
   const version=existing.data.updateTime;if(typeof version!=='string'||!version)return false;
   const response=await fetchSafe(firestore+'/'+path+'?currentDocument.updateTime='+encodeURIComponent(version),{method:'DELETE',headers:{authorization:'Bearer '+adminToken}});
   if(response.ok||response.status===404)return true;
  }catch{}
  await new Promise(r=>setTimeout(r,1000*(attempt+1)));
 }
 return false;
}
async function deleteAuthByEmail(email){
 assert(emails.includes(email)&&email.startsWith(tag)&&email.endsWith('@example.test'),'Refusing an unrelated Auth cleanup.');
 for(let attempt=0;attempt<3;attempt++){
  try{
   const lookup=await jsonRequest(adminAuth('lookup'),'POST',{email:[email]},adminToken);
   if(lookup.status===404||lookup.data?.error?.message==='EMAIL_NOT_FOUND'||lookup.data?.error?.message==='USER_NOT_FOUND')return true;
   if(lookup.status!==200)throw Error('Lookup failed.');
   const users=lookup.data?.users||[];
   if(!users.length)return true;
   assert(users.length===1&&users[0].email===email&&safeId(users[0].localId),'Unexpected synthetic Auth lookup.');
   // Clean up a profile even if an earlier write was committed but its response was lost.
   const profile=await jsonRequest(firestore+'/users/'+users[0].localId,'GET',undefined,adminToken);
   if(profile.status===200){assert(profile.data?.fields?.syntheticFixture?.stringValue===tag,'Refusing an unrelated profile removal.');if(!await removeFixture('users/'+users[0].localId))throw Error('Profile cleanup failed.');}
   else if(profile.status!==404)throw Error('Profile lookup failed.');
   const gone=await jsonRequest(adminAuth('delete'),'POST',{localId:users[0].localId},adminToken);
   if(gone.status===200||gone.status===404||gone.data?.error?.message==='USER_NOT_FOUND')return true;
  }catch{}
  await new Promise(r=>setTimeout(r,1000*(attempt+1)));
 }
 return false;
}
let failed=false;
try{
 adminToken=await adminAccess();
 await check('published-only live newsroom and authenticated request denial',async()=>{
  const date=new Date().toISOString().slice(0,10);
  for(const [id,status] of [[newsId,'published'],[draftId,'draft']]){
   await createDoc('newsEvents/'+id,{title:'Synthetic staging event '+tag,description:'Temporary test fixture; not a real event.',category:'event',date,location:'Staging acceptance',status,body:'Temporary article body excluded from feed',externalUrl:'https://example.test/not-for-feed',syntheticFixture:tag});
  }
  const result=await readCommunityNews(true);
  assert(result.items.some(x=>x.id===newsId&&x.hasArticle),'Published synthetic news item was not returned by the bounded staging feed.');
  assert(!result.items.some(x=>x.id===draftId),'Draft news item was returned.');
  const raw=await fetchSafe(WORKER+'/v1/community/news',{headers:{origin:HOST}});
  assert(raw.ok&&raw.headers.get('cache-control')==='no-store'&&raw.headers.get('access-control-allow-origin')===HOST,'Live feed cache or CORS policy failed.');
  const data=await raw.json();
  assert(data.schemaVersion===1&&data.items.every(x=>['active','published'].includes(x.status)&&!Object.hasOwn(x,'body')&&!Object.hasOwn(x,'externalUrl')&&!Object.hasOwn(x,'syntheticFixture')),'Unexpected newsroom projection.');
  for(const [suffix,headers,status] of [['?uid=unrelated',{},400],['',{authorization:'Bearer invalid'},400],['',{origin:'https://example.test'},403]]){
   const r=await fetchSafe(WORKER+'/v1/community/news'+suffix,{headers});
   assert(r.status===status,'News boundary did not reject unexpected input.');
  }
 });
 // Remove public test fixtures promptly, rather than keeping them visible during authenticated browser checks.
 for(const id of [newsId,draftId]){assert(await removeFixture('newsEvents/'+id),'News fixture cleanup failed.');docs.delete('newsEvents/'+id);plannedDocs.delete('newsEvents/'+id);}
 currentStep='create protected synthetic students';
 const a=await signup(emails[0]),b=await signup(emails[1]);
 await createDoc('userProgress/'+tag+'-progress',{userId:a.uid,courseTitle:names.course,percent:37,syntheticFixture:tag});
 await createDoc('certificates/'+tag+'-certificate',{userId:a.uid,courseTitle:names.certificate,certificateIssuer:'SpeakHub',status:'active',syntheticFixture:tag});
 await createDoc('externalCredentials/'+tag+'-credential',{userId:a.uid,title:names.credential,issuer:'Synthetic provider',status:'pending_review',syntheticFixture:tag});
 await check('native Passport projections and live account isolation',async()=>{
  const d=await readDashboard(tokenOf(a),a.uid);
  assert(d.courses.some(x=>x.title===names.course&&x.percentage===37)&&d.certificates.some(x=>x.title===names.certificate)&&d.credentials.some(x=>x.title===names.credential&&x.status==='pending_review'),'Native projection did not match seeded learning records.');
  const second=await readDashboard(tokenOf(b),b.uid);
  assert(![...second.courses,...second.certificates,...second.credentials].some(x=>Object.values(names).includes(x.title)),'A different synthetic learner received another learner’s records.');
  await denied('/v1/learning/dashboard',401);
  const raw=await jsonRequest(WORKER+'/v1/learning/dashboard','POST',{},a.token);
  assert(raw.status===200&&/private.*no-store/.test(raw.headers.get('cache-control')||''),'Protected dashboard cache policy failed.');
 });
 await check('protected Academy, Library and MindCheck native adapters on live staging',async()=>{
  const query={action:'catalogue',page:0,search:'',level:'',subject:''};
  const catalogue=await readAcademy(tokenOf(a),query);assert(catalogue.total>0&&catalogue.items.length>0,'Reviewed Academy catalogue unavailable.');
  const detail=await readAcademy(tokenOf(a),{action:'lesson',lessonId:catalogue.items[0].id});assert(detail.id===catalogue.items[0].id&&detail.sections.length>0,'Academy lesson mismatch.');
  await denied('/v1/academy-workspace/native',401,query);
  const shelf=await readLibrary(tokenOf(a),{action:'shelf'});assert(Array.isArray(shelf.favorites)&&Array.isArray(shelf.history),'Personal Library shelf contract failed.');
  await denied('/v1/library/native',403,{action:'shelf'});
  const mind=await readMindCheckStatus(tokenOf(a));assert(mind.eligible===false&&mind.consentApproved===false,'Synthetic new account unexpectedly received adult access or consent.');
  await denied('/v1/mindcheck/community-status',401);
 });
 await check('hosted web role and Passport match native records; sign-out and account switch clear them',async()=>{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const origins=new Set([HOST,'https://speakout-portal-staging.firebaseapp.com',WORKER,'https://www.gstatic.com','https://identitytoolkit.googleapis.com','https://securetoken.googleapis.com','https://firestore.googleapis.com','https://firebaseinstallations.googleapis.com']);
  let productionAttempt=false;
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(!origins.has(url.origin)){if(/speakoutmentalhealth\.org|speaakout-portal|speakout-platform-api\.speakout-platform-api/.test(url.hostname))productionAttempt=true;await route.abort();return;}
   if(/speaakout-portal|AIzaSyARxKEaNvQhl4ZPKj4ZRxA0boiZJGqNOQ4/.test(url.href+(route.request().postData()||''))){productionAttempt=true;await route.abort();return;}
   await route.continue();
  });
  const page=await context.newPage();
  const signIn=async email=>page.evaluate(async({email,password})=>{
   const {auth}=await import('/js/firebase-config.js');
   if(auth.app.options.projectId!=='speakout-portal-staging')throw Error('Wrong Firebase environment.');
   const api=await import('https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js');
   await api.signOut(auth);await api.signInWithEmailAndPassword(auth,email,password);
  },{email,password});
  const signOut=()=>page.evaluate(async()=>{const {auth}=await import('/js/firebase-config.js');const {signOut}=await import('https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js');await signOut(auth);});
  await page.goto(HOST+'/community.html#account',{waitUntil:'domcontentloaded'});
  await signIn(a.email);await page.getByText('Student workspace',{exact:true}).waitFor({timeout:30000});
  await page.goto(HOST+'/community-passport.html',{waitUntil:'domcontentloaded'});
  const record=page.locator('#passport-records');await record.waitFor({state:'visible',timeout:30000});
  assert(await record.getByText(names.course,{exact:true}).count()===1&&await record.getByText('37% complete',{exact:true}).count()===1&&await record.getByText(names.certificate,{exact:true}).count()===1&&await record.getByText('Synthetic provider · Pending review',{exact:true}).count()===1,'Hosted Passport does not match the native projection.');
  const out='artifacts/community-staging';await mkdir(out,{recursive:true});
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Passport horizontal overflow.');if(width===390||width===1440)await page.screenshot({path:out+'/synthetic-passport-'+width+'.png',fullPage:true});}
  await signOut();await page.waitForFunction(()=>document.getElementById('passport-records').hidden&&document.getElementById('passport-courses').childElementCount===0);
  await signIn(b.email);await record.waitFor({state:'visible',timeout:30000});assert(!(await record.textContent()).includes(tag),'Stale first account record after switch.');
  await signIn(a.email);await record.getByText(names.course,{exact:true}).waitFor({timeout:30000});
  await changeStatus(a.uid,'pending');await page.locator('#passport-refresh').click();
  await page.getByText('Your account is not currently approved. Contact SpeakOut support.',{exact:true}).waitFor({timeout:30000});
  assert(await record.isHidden()&&await page.locator('#passport-courses').count()===1&&!(await record.textContent()).includes(names.course),'Revoked approval left records visible.');
  assert(!productionAttempt,'A production request was attempted during staging acceptance.');
  await signOut();await context.close();await browser.close();browser=null;
 });
 await check('revoked synthetic student denied by live APIs',async()=>{
  await denied('/v1/learning/dashboard',403,{},a.token);
  await denied('/v1/academy-workspace/native',403,{action:'catalogue',page:0,level:'',subject:'',search:''},a.token);
  await denied('/v1/library/native',403,{action:'shelf'},a.token);
  await denied('/v1/mindcheck/community-status',403,{},a.token);
 });
 await check('private weekly practice sync across independent devices, ownership and clearing',async()=>{
  // Account a was suspended above. Restore only this synthetic profile for the
  // cross-account denial check, never a real account.
  await changeStatus(a.uid,'approved');
  const path='communityStudyProgress/'+b.uid+'/plans/jss-2-digital-technologies-t1';practiceDocs.set(path,b.uid);
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  let productionAttempt=false;
  const origins=new Set([HOST,'https://speakout-portal-staging.firebaseapp.com','https://www.gstatic.com','https://identitytoolkit.googleapis.com','https://securetoken.googleapis.com','https://firestore.googleapis.com','https://firebaseinstallations.googleapis.com']);
  async function newDevice(){
   const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   await context.route('**/*',async route=>{
    const url=new URL(route.request().url());if(!origins.has(url.origin)){if(/speakoutmentalhealth\.org|speaakout-portal|speakout-platform-api\.speakout-platform-api/.test(url.hostname))productionAttempt=true;await route.abort();return;}
    if(/speaakout-portal|AIzaSyARxKEaNvQhl4ZPKj4ZRxA0boiZJGqNOQ4/.test(url.href+(route.request().postData()||''))){productionAttempt=true;await route.abort();return;}
    await route.continue();
   });
   const page=await context.newPage();
   await page.goto(HOST+'/community-member-curriculum.html#jss-2',{waitUntil:'domcontentloaded'});
   await page.locator('#member-gate').waitFor({state:'visible'});
   assert(await page.locator('#main').isHidden(),'Study shell visible before account approval.');
   await page.evaluate(async({email,password})=>{
    const {auth}=await import('/js/firebase-config.js');if(auth.app.options.projectId!=='speakout-portal-staging')throw Error('Wrong Firebase environment.');
    const api=await import('https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js');await api.signInWithEmailAndPassword(auth,email,password);
   },{email:b.email,password});
   await page.locator('#member-start').waitFor({state:'visible',timeout:30000});
   assert(await page.locator('#main').isHidden(),'Practice enabled without explicit learner action.');
   await page.locator('#member-start').click();await page.locator('#studio').waitFor({state:'visible',timeout:30000});
   await page.locator('#plan-subject').selectOption('Digital Technologies');
   return {page,context};
  }
  async function waitCount(page,count){await page.waitForFunction(n=>document.getElementById('session-count')?.textContent===n+' of 10 lessons marked practised',count,{timeout:30000});}
  const one=await newDevice();await waitCount(one.page,0);
  await one.page.locator('#continue-plan').click();await one.page.locator('#mark-practised').click();
  await one.page.getByText('Saved as practised to your account. Not an assessed grade.',{exact:true}).waitFor({timeout:30000});
  await one.page.locator('#return-to-list').click();await waitCount(one.page,1);
  const owner=await jsonRequest(firestore+'/'+path,'GET',undefined,b.token);
  assert(owner.status===200&&owner.data?.fields?.mask?.integerValue==='1','Owner marker was not stored on server.');
  const cross=await jsonRequest(firestore+'/'+path,'GET',undefined,a.token);
  assert(cross.status===403,'Different approved learner could read owner marker.');
  const two=await newDevice();await waitCount(two.page,1);
  assert((await two.page.locator('#continue-title').innerText()).includes('Week 2'),'Second device did not resume at next weekly objective.');
  await two.page.locator('#continue-plan').click();await two.page.locator('#mark-practised').click();
  await two.page.getByText('Saved as practised to your account. Not an assessed grade.',{exact:true}).waitFor({timeout:30000});
  await two.page.locator('#return-to-list').click();await waitCount(two.page,2);
  await one.page.locator('.practice-settings summary').click();await one.page.locator('#member-refresh-markers').click();await waitCount(one.page,2);
  await one.page.locator('#member-clear-term').click();await one.page.locator('#member-confirm-clear').click();await waitCount(one.page,0);
  const deleted=await jsonRequest(firestore+'/'+path,'GET',undefined,b.token);assert(deleted.status===404,'Clearing term did not remove server marker document.');
  await two.page.locator('.practice-settings summary').click();await two.page.locator('#member-refresh-markers').click();await waitCount(two.page,0);
  await two.page.locator('#member-signout').click();await two.page.waitForURL(HOST+'/community-curriculum.html',{timeout:30000});
  await one.context.close();await two.context.close();
  assert(!productionAttempt,'Production request attempted during private practice test.');
  await browser.close();browser=null;
 });

 if(signatureStaging)await check('hosted signature classroom and Passport share real approved-owner practice across independent sessions',async()=>{
  const path='communityStudyProgress/'+b.uid+'/plans/primary-1-core-t1';
  practiceDocs.set(path,b.uid);
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const origins=new Set([HOST,'https://speakout-portal-staging.firebaseapp.com',WORKER,'https://www.gstatic.com','https://identitytoolkit.googleapis.com','https://securetoken.googleapis.com','https://firestore.googleapis.com','https://firebaseinstallations.googleapis.com']);
  let productionAttempt=false;
  const routePath=HOST+'/community-member-classroom.html#primary-1';
  async function openClassroom(page){
   await page.goto(routePath,{waitUntil:'domcontentloaded'});
   await page.locator('#member-enter').waitFor({state:'visible',timeout:30000});
   await page.locator('#member-enter').click();
   await page.getByRole('heading',{name:'Welcome to Primary 1!'}).waitFor({timeout:30000});
  }
  async function newDevice(width,email){
   const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
   await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(!origins.has(url.origin)){if(/speakoutmentalhealth\.org|speaakout-portal|speakout-platform-api\.speakout-platform-api/.test(url.hostname))productionAttempt=true;await route.abort();return;}
    if(/speaakout-portal|AIzaSyARxKEaNvQhl4ZPKj4ZRxA0boiZJGqNOQ4/.test(url.href+(route.request().postData()||''))){productionAttempt=true;await route.abort();return;}
    await route.continue();
   });
   const page=await context.newPage();
   await page.goto(routePath,{waitUntil:'domcontentloaded'});
   await page.locator('#member-login').waitFor({state:'visible',timeout:30000});
   assert(await page.locator('#classroom-view').innerText()==='','Signed-out classroom exposed a private view.');
   await page.evaluate(async({email,password})=>{
    const {auth}=await import('/js/firebase-config.js');
    if(auth.app.options.projectId!=='speakout-portal-staging')throw Error('Wrong Firebase environment.');
    const api=await import('https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js');
    await api.signInWithEmailAndPassword(auth,email,password);
   },{email,password});
   await page.locator('#member-enter').waitFor({state:'visible',timeout:30000});
   assert(await page.locator('#classroom-view').innerText()==='','Practice loaded without explicit learner action.');
   await page.locator('#member-enter').click();
   await page.getByRole('heading',{name:'Welcome to Primary 1!'}).waitFor({timeout:30000});
   return {page,context};
  }
  const progress=async(page,n)=>assert((await page.locator('.learner-progress-label').first().innerText()).includes(n+' of 10 practised'),'Unexpected signature classroom progress.');
  const passport=async(page,count)=>{
   await page.goto(HOST+'/community-passport.html',{waitUntil:'domcontentloaded'});
   await page.locator('#passport-records').waitFor({state:'visible',timeout:30000});
   await page.locator('#passport-practice-load').click();
   await page.getByText(count+' eligible weekly lessons practised.',{exact:true}).waitFor({timeout:30000});
  };
  const one=await newDevice(390,b.email);
  await progress(one.page,0);
  await one.page.getByRole('button',{name:'Start my first lesson →'}).click();
  await one.page.getByRole('button',{name:'Finish',exact:true}).click();
  await one.page.getByRole('button',{name:'I have practised this lesson'}).click();
  await one.page.getByRole('button',{name:'Practised ✓ · Undo'}).waitFor({timeout:30000});
  const saved=await jsonRequest(firestore+'/'+path,'GET',undefined,b.token);
  const f=saved.data?.fields;
  assert(saved.status===200&&Object.keys(f||{}).length===2&&f.kind?.stringValue==='unreviewed-study-markers-v1'&&f.mask?.integerValue==='1','The signature player did not save the exact approved-owner marker.');
  assert((await jsonRequest(firestore+'/'+path,'GET',undefined,a.token)).status===403,'Cross-account marker read was not denied.');
  await one.context.close();
  const two=await newDevice(768,b.email);
  await progress(two.page,1);
  await passport(two.page,1);
  // Do not rely on retained page state: reopen the exact first lesson from the
  // bookshelf and undo the confirmed marker on the independent device.
  await openClassroom(two.page);
  await two.page.locator('.signature-book').filter({has:two.page.getByText('Mathematics',{exact:true})}).click();
  await two.page.locator('.learner-week').first().click();
  await two.page.getByRole('button',{name:'Finish',exact:true}).click();
  await two.page.getByRole('button',{name:'Practised ✓ · Undo'}).click();
  await two.page.getByRole('button',{name:'I have practised this lesson'}).waitFor({timeout:30000});
  assert((await jsonRequest(firestore+'/'+path,'GET',undefined,b.token)).status===404,'Undo did not delete the last server marker.');
  await passport(two.page,0);
  await changeStatus(b.uid,'pending');
  await two.page.locator('#passport-refresh').click();
  await two.page.getByText('Your account is not currently approved. Contact SpeakOut support.',{exact:true}).waitFor({timeout:30000});
  assert(await two.page.locator('#passport-records').isHidden(),'Revocation left private Passport records visible.');
  await two.context.close();
  assert(!productionAttempt,'Production request attempted during signature staging acceptance.');
  await browser.close();browser=null;
 });

}catch(error){
 failed=true;
 // Do not dump browser traces, raw upstream bodies, passwords, tokens or account data.
 const message=typeof error?.message==='string'?error.message.split('\n')[0].slice(0,180):'Unexpected failure.';
 console.error('FAIL: '+currentStep+' — '+message.replaceAll(password,'[redacted]'));
}finally{
 await browser?.close().catch(()=>{});
 let cleanup=true;
 if(adminToken){
  for(const [path,uid] of practiceDocs)if(!await removePracticeFixture(path,uid)){cleanup=false;console.error('Exact synthetic practice cleanup failed.');}
  for(const path of [...plannedDocs].reverse())if(!await removeFixture(path)){cleanup=false;console.error('Exact synthetic document cleanup failed: '+path);}
  for(const email of emails)if(!await deleteAuthByEmail(email)){cleanup=false;console.error('Synthetic Auth cleanup failed for run '+tag);}
 }
 await mkdir('artifacts/community-staging',{recursive:true});
 await writeFile('artifacts/community-staging/live-result.json',JSON.stringify({project:PROJECT,origin:HOST,checks:results,cleanup,passed:!failed&&cleanup},null,2));
 if(failed||!cleanup)process.exitCode=1;
 else console.log('PASS: temporary synthetic records and accounts removed; no production changes.');
}
