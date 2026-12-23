import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectDashboard,passportAPI,passportProfile,passportStatus} from '../js/community-passport-model.js';
import {createPassportController} from '../js/community-passport-controller.js';
import {projectDashboard as nativeProjection} from '../apps/community-mobile/src/platform.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const fixture=uid=>({progress:[{userId:uid,courseTitle:'Synthetic course',percent:37,privateNote:'private'}],certificates:[{userId:uid,courseTitle:'Synthetic certificate',issuer:'SpeakHub',status:'active',verificationCode:'private'}],externalCredentials:[{title:'Synthetic provider credential',issuer:'Provider',status:'pending_review',credentialNumber:'private'}],externalLearning:[],truncated:false});
test('passport browser and native projection are identical, account-owned and do not surface sensitive fields',()=>{
 assert.equal(read('js/community-passport-model.js'),read('apps/community-mobile/src/passport-model.js'));
 const data=fixture('uid-a');assert.deepEqual(projectDashboard(data,'uid-a'),nativeProjection(data,'uid-a'));
 const d=projectDashboard(data,'uid-a');assert.equal(d.courses[0].percentage,37);assert.equal(d.credentials[0].status,'pending_review');assert.equal(passportStatus(d.credentials[0].status),'Pending review');
 assert(!JSON.stringify(d).includes('private'));assert.throws(()=>projectDashboard(data,'uid-b'),/unexpected account/);
 assert.throws(()=>projectDashboard({...data,externalCredentials:[{userId:'uid-b'}]},'uid-a'),/unexpected account/);
 for(const h of ['localhost','evil.test','speakoutmentalhealth.org.evil.test','speakout-portal-staging.web.app.evil.test'])assert.equal(passportAPI(h),null);
 assert.match(passportAPI('speakout-portal-staging.web.app'),/api-staging\./);assert.match(passportAPI('speakoutmentalhealth.org'),/api\.speakout/);
 assert.equal(passportProfile({status:'pending',approved:true,role:'student'},'uid-a'),'not-approved');assert.equal(passportProfile({status:'approved',role:'teacher'},'uid-a'),'other-role');
 assert.equal(passportProfile({uid:'uid-b',status:'approved',role:'student'},'uid-a'),'unavailable');
});
test('controller reads only exact protected route after fresh profile, and refuses unauthorized/unsupported sessions',async()=>{
 let user={uid:'uid-a',getIdToken:async()=> 'synthetic-token'},profile={uid:'uid-a',status:'approved',role:'student'},available=true,calls=0,reads=0,last;
 const controller=createPassportController({host:'speakout-portal-staging.web.app',currentUser:()=>user,readProfile:async()=>{reads++;return profile;},available:()=>available,render:r=>last=r,request:async(url,init)=>{
  calls++;assert.equal(url,passportAPI('speakout-portal-staging.web.app'));assert.equal(init.method,'POST');assert.equal(init.body,'{}');assert.equal(init.headers.Authorization,'Bearer synthetic-token');assert.equal(init.credentials,'omit');assert.equal(init.cache,'no-store');assert.equal(init.redirect,'error');return Response.json(fixture('uid-a'));
 }});
 await controller.refresh();assert.equal(last.state,'ready');assert.equal(reads,2);assert.equal(calls,1);
 profile={status:'pending',approved:true,role:'student'};await controller.refresh();assert.deepEqual(last,{state:'not-approved'});assert.equal(calls,1);
 profile={status:'approved',role:'teacher'};await controller.refresh();assert.deepEqual(last,{state:'other-role'});assert.equal(calls,1);
 available=false;await controller.refresh();assert.deepEqual(last,{state:'offline'});available=true;user=null;await controller.refresh();assert.deepEqual(last,{state:'guest'});
});
test('clears prior records and refuses stale responses after sign-out, role change and background',async()=>{
 let user={uid:'uid-a',getIdToken:async()=> 'synthetic-token'},profile={status:'approved',role:'student'},available=true,results=[],finish,started;
 const requestStarted=()=>new Promise(r=>{started=r;});
 const controller=createPassportController({host:'speakout-portal-staging.web.app',currentUser:()=>user,readProfile:async()=>profile,available:()=>available,render:r=>results.push(r),request:()=>{started();return new Promise(r=>{finish=r;});}});
 let begin=requestStarted(),old=controller.refresh();await begin;user=null;await controller.refresh();finish(Response.json(fixture('uid-a')));await old;
 assert.deepEqual(results.at(-1),{state:'guest'});assert(!results.some(r=>r.state==='ready'));
 user={uid:'uid-a',getIdToken:async()=> 'synthetic-token'};begin=requestStarted();old=controller.refresh();await begin;profile={status:'suspended',role:'student'};finish(Response.json(fixture('uid-a')));await old;assert.deepEqual(results.at(-1),{state:'not-approved'});
 profile={status:'approved',role:'student'};begin=requestStarted();old=controller.refresh();await begin;available=false;controller.clear('hidden');finish(Response.json(fixture('uid-a')));await old;assert.deepEqual(results.at(-1),{state:'hidden'});
});
test('page retains original protected destinations and opts out of public offline cache',()=>{
 const page=read('community-passport.html'),home=read('community.html'),web=read('js/community-passport-web.js'),worker=read('workers/platform-api/src/index.js'),sw=read('community-sw.js');
 assert.match(home,/href="community-passport\.html"/);assert.match(home,/href="credential-passport\.html"/);assert.match(page,/id="passport-records" hidden/);assert.match(page,/data-no-sign-in-metrics/);
 for(const path of ['my-courses.html','certificates.html','credential-passport.html'])assert(page.includes('href="'+path+'"'));
 assert.doesNotMatch(sw,/community-passport\.html|community-passport-(model|web|controller)\.js/);assert.doesNotMatch(web,/innerHTML|localStorage|sessionStorage|indexedDB/);
 assert.match(web,/getDocFromServer/);assert.match(web,/document\.visibilityState/);assert.match(worker,/path==="\/v1\/learning\/dashboard"\)Object.assign\(headers,\{"cache-control":"private, no-store"\}/);
 const smoke=read('apps/community-mobile/scripts/android-pilot-smoke.sh');assert.match(smoke,/emulator-\*/);assert.match(smoke,/for table in iptables ip6tables/);assert.match(smoke,/-C OUTPUT -m owner --uid-owner/);assert.match(smoke,/The catalogue could not be loaded\./);assert.match(smoke,/The public feed could not be loaded\./);
});
