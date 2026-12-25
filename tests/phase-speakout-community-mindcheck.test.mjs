import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {communityMindCheckStatus} from '../workers/platform-api/src/mindcheck-community-status.js';
import {MINDCHECK_JOURNEYS,MINDCHECK_ADULT_JOURNEYS,MINDCHECK_SUPPORT_JOURNEYS,mindCheckURL,parseMindCheckStatus} from '../apps/community-mobile/src/mindcheck-model.ts';
import {requestMindCheckStatus,isMindCheckStage,parseMindCheckStatus as webParse} from '../js/mindcheck-community-web.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const uid='synthetic_adult_1',now=1000000;
const profile={status:'approved',uid};
const user={uid,profile};
const grant={subject:uid,status:'active',ageBand:'adult',reviewerId:'synthetic_reviewer',verificationMethod:'verified_existing_record',verifiedAt:now-100,expiresAt:now+100,privateNote:'never return'};
const consent={subject:uid,version:'platform-help-v1',privateNote:'never return'};
function setup({grantValue=grant,consentValue=consent,profileValue=profile,error=null}={}){
 const paths=[];
 const get=async p=>{paths.push(p);if(error)throw error;return p==='mindcheckAdultAccess/'+uid?grantValue:p==='mindcheckAIConsents/'+uid?consentValue:p==='users/'+uid?profileValue:null;};
 const call=async(options={})=>{const r=await communityMindCheckStatus({enabled:true,user,data:{},now,get,...options});return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};};
 return {call,paths};
}
test('public/native journey parity; only fixed origin and age-entry preferences, no identity',()=>{
 const html=read('mindcheck-community.html'),links=[...html.matchAll(/data-mindcheck-journey="([^"]+)" href="([^"]+)" rel="noreferrer"/g)];
 assert.equal(links.length,10);assert.equal(new Set(links.map(l=>l[1])).size,10);
 for(const [,id,url] of links){assert.equal(url,mindCheckURL(id));assert(html.includes(MINDCHECK_JOURNEYS[id].title));}
 for(const id of MINDCHECK_ADULT_JOURNEYS){const url=new URL(mindCheckURL(id));assert.equal(url.origin,'https://mindcheck.speakoutmentalhealth.org');assert.equal(url.pathname,'/age-entry.html');assert.deepEqual([...url.searchParams],[['entry',id]]);}
 for(const id of MINDCHECK_SUPPORT_JOURNEYS)assert(!new URL(mindCheckURL(id)).search);
 for(const id of ['https://ev.il','__proto__','constructor','../guide','guide?token=x','guide&uid=other',undefined,null,{}])assert.equal(mindCheckURL(id),null);
 assert.match(html,/<script type="module" src="js\/account-controls\.js"><\/script>/);assert.match(html,/<header[^>]*data-no-sign-in-metrics/);assert.match(read("js/account-controls.js"),/!header\.hasAttribute\?\.\("data-no-sign-in-metrics"\)/);
 assert.doesNotMatch(html,/<(?:form|input|iframe|textarea)\b/i);assert.match(html,/Community does not collect your date of birth, mood, diary, screening answers or report contents/);
});
test('read-only status is minimal, private, owner-bound, and stage-fenced',async()=>{
 const {call,paths}=setup();const result=await call();assert.deepEqual(result,{status:200,body:{schemaVersion:1,eligible:true,consentApproved:true},cache:'private, no-store'});
 assert.deepEqual(paths.sort(),['mindcheckAdultAccess/'+uid,'mindcheckAIConsents/'+uid,'users/'+uid].sort());
 paths.length=0;assert.equal((await call({enabled:false})).status,404);assert.equal(paths.length,0);
 assert.equal((await call({user:null})).status,401);
 assert.equal((await call({user:{uid,profile:{status:'pending'}}})).status,403);
 for(const data of [{uid:'other'},{__supportSchoolId:'other'},{action:'grant'},{consent:true},{age:19},[],null])assert.equal((await call({data})).status,400);
 assert.equal(paths.length,0);
});
test('expired, revoked, youth, mismatched, unreviewed and future grants fail closed',async()=>{
 for(const g of [null,{...grant,status:'revoked'},{...grant,expiresAt:now},{...grant,ageBand:'youth'},{...grant,subject:'other'},{...grant,reviewerId:''},{...grant,verifiedAt:now+1}]){
  const {body,status}=await setup({grantValue:g}).call();assert.equal(status,200);assert.deepEqual(body,{schemaVersion:1,eligible:false,consentApproved:false});
 }
 for(const c of [null,{...consent,subject:'other'},{...consent,version:'old'}]){
  const {body}=await setup({consentValue:c}).call();assert.deepEqual(body,{schemaVersion:1,eligible:true,consentApproved:false});
 }
 assert.equal((await setup({profileValue:{...profile,status:'revoked'}}).call()).status,403);
 assert.equal((await setup({profileValue:{...profile,uid:'other'}}).call()).status,403);
});
test('upstream failure is honest, generic and never treated as no approval',async()=>{
 const result=await setup({error:new Error('private detail')}).call();assert.equal(result.status,503);assert(!JSON.stringify(result.body).includes('private detail'));assert(!('eligible' in result.body));
 assert.equal((await setup({error:Object.assign(Error('private error'),{firestoreStatus:'RESOURCE_EXHAUSTED'})}).call()).status,429);
});
test('web and native strict parsers agree; status is not an entitlement token',()=>{
 const fixture={schemaVersion:1,eligible:true,consentApproved:true,token:'never returned'};
 assert.deepEqual(webParse(fixture),parseMindCheckStatus(fixture));assert(!('token' in webParse(fixture)));
 for(const raw of [null,{},[],{schemaVersion:2,eligible:true,consentApproved:true},{schemaVersion:1,eligible:'true',consentApproved:true},{schemaVersion:1,eligible:false,consentApproved:true}]){assert.throws(()=>webParse(raw));assert.throws(()=>parseMindCheckStatus(raw));}
 assert(isMindCheckStage('speakout-portal-staging.web.app'));assert(isMindCheckStage('speakout-portal-staging.firebaseapp.com'));assert(!isMindCheckStage('speakoutmentalhealth.org'));assert(!isMindCheckStage('evil.example'));
});
test('web status reads only the fixed staging route with no body identity or support context',async()=>{
 let count=0;
 const fake=async(url,init)=>{count++;assert.equal(url,'https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/mindcheck/community-status');assert.equal(init.method,'POST');assert.equal(init.headers.Authorization,'Bearer synthetic');assert.equal(init.body,'{}');assert.equal(init.cache,'no-store');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');return new Response(JSON.stringify({schemaVersion:1,eligible:true,consentApproved:false}));};
 assert.deepEqual(await requestMindCheckStatus({uid:'other-ignored',getIdToken:async()=> 'synthetic'},fake),{eligible:true,consentApproved:false});assert.equal(count,1);
 await assert.rejects(requestMindCheckStatus(null,fake));await assert.rejects(requestMindCheckStatus({getIdToken:async()=> 'bad\ntoken'},fake));assert.equal(count,1);
});
test('Worker isolates status before support context; app clears native session before fixed handoff; PWA does not cache hub, external service or status',()=>{
 const worker=read('workers/platform-api/src/index.js'),app=read('apps/community-mobile/App.tsx'),sw=read('community-sw.js'),page=read('community-departments.html'),web=read('js/mindcheck-community-web.js');
 const route=worker.slice(worker.indexOf('if(path==="/v1/mindcheck/community-status")'),worker.indexOf('if(path==="/v1/library/native")'));
 assert.match(route,/FIREBASE_PROJECT_ID!=="speakout-portal-staging"/);assert.match(route,/await authenticatedUser\(request,env\)/);assert.match(route,/communityMindCheckStatus/);assert.doesNotMatch(route,/applySuperAdminSchoolContext|token|transaction/);
 assert.match(worker,/if\(path==="\/v1\/mindcheck\/community-status"\)Object.assign\(headers,\{"cache-control":"private, no-store"\}\)/);
 const handoff=app.slice(app.indexOf('const openMindCheckWeb='),app.indexOf('const load = useCallback'));
 assert(handoff.indexOf('mindCheckURL(id)')<handoff.indexOf('await logout('));assert(handoff.indexOf('await logout(')<handoff.indexOf('await Linking.openURL(url)'));assert.doesNotMatch(handoff,/getIdToken|postMessage|WebView/);
 assert(!sw.includes('mindcheck-community.html'));assert(!sw.includes('/v1/mindcheck/community-status'));assert(!sw.includes('mindcheck.speakoutmentalhealth.org'));
 assert.match(page,/href="mindcheck-community.html"/);assert.match(web,/if\(!isMindCheckStage\(location.hostname\)\)return/);
 assert.match(web,/document.addEventListener\('visibilitychange'/);assert.match(web,/window.addEventListener\('pagehide'/);
});
