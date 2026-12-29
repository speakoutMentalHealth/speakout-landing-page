import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import {trafficWindow,signInReceipt,loginSummary,mindCheckSummary} from '../workers/platform-api/src/admin-traffic.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const source=readFileSync(new URL('../workers/platform-api/src/index.js',import.meta.url),'utf8');
test('traffic windows follow Lagos midnight including year boundaries',()=>{
 const now=new Date('2026-12-31T23:30:00Z');
 assert.equal(trafficWindow('day',now).start,'2026-12-31T23:00:00.000Z');
 assert.equal(trafficWindow('week',now).start,'2026-12-25T23:00:00.000Z');
 assert.equal(trafficWindow('month',now).start,'2026-12-02T23:00:00.000Z');
 assert.throws(()=>trafficWindow('year'),{status:400});
});
test('verified sign-in receipts deduplicate token refreshes without storing identifying fields',async()=>{
 const now=Date.parse('2026-10-18T23:05:00Z'),identity={uid:'private-user',authTime:now/1000,email:'private@example.org'};
 const a=await signInReceipt(identity,now,'prod'),b=await signInReceipt(identity,now+1000,'prod');
 assert.deepEqual(a,b);assert.equal(a.data.day,'2026-10-19');assert.equal(a.id.length,64);
 assert.doesNotMatch(JSON.stringify(a),/private-user|private@example/);
 assert.notEqual((await signInReceipt(identity,now,'staging')).id,a.id);
 assert.equal(await signInReceipt({...identity,authTime:now/1000-901},now),null);
 assert.equal(await signInReceipt({...identity,authTime:now/1000+61},now),null);
 assert.equal(await signInReceipt({...identity,uid:''},now),null);
});
test('accounts are unique over the whole period, while sign-ins count daily events',()=>{
 const result=loginSummary([{accountKey:'a',day:'2026-10-17'},{accountKey:'a',day:'2026-10-18'},{accountKey:'b',day:'2026-10-18'}],true);
 assert.equal(result.signIns,3);assert.equal(result.accounts,2);assert.equal(result.daily[1].signIns,2);assert.equal(result.truncated,true);
});
test('missing analytics connection never produces a misleading zero',async()=>{
 assert.deepEqual(await mindCheckSummary({},trafficWindow(),()=>assert.fail('no request expected')),{status:'not_configured',visits:null,pages:[]});
});
test('provider reads use fixed HTTPS origin and project only safe public-page counts',async()=>{
 const calls=[],secret='private-token';const request=async(url,opts)=>{calls.push(url);assert.equal(opts.headers.Authorization,'Bearer '+secret);assert.equal(opts.redirect,'manual');return {ok:true,json:async()=>url.includes('/total?')?{total:12}:{hits:[{path:'/index.html',count:12,title:'not returned'},{path:'/report.html?email=secret',count:1},{path:'/event.html',event:true,count:1}]}}};
 const data=await mindCheckSummary({GOATCOUNTER_READ_TOKEN:secret},trafficWindow(),request);
 assert.deepEqual(data.pages,[{path:'/index.html',visits:12}]);assert.equal(data.visits,12);assert.equal(calls.length,2);
 assert.ok(calls.every(url=>url.startsWith('https://mindcheck.goatcounter.com/api/v0/stats/')));assert.doesNotMatch(JSON.stringify(data),/private-token|not returned|email/);
});
test('provider outages, authorization failures and malformed counts stay unavailable',async()=>{
 for(const request of [async()=>{throw Error('private-token')},async()=>({ok:false}),async()=>({ok:true,json:async()=>({total:-1,hits:[]})})]){
  const data=await mindCheckSummary({GOATCOUNTER_READ_TOKEN:'private-token'},trafficWindow(),request);assert.equal(data.status,'unavailable');assert.equal(data.visits,null);assert.doesNotMatch(JSON.stringify(data),/private-token/);
 }
});
function harness(){
 // auth_time belongs to the sign-in, independent of receipt delivery time.
 const authTime=Math.floor(Date.now()/1000)-5;
 let reads=0,writes=0;const stored=new Map();
 const context={Date,Map,trafficWindow,signInReceipt,loginSummary,mindCheckSummary:async()=>({status:'not_configured',visits:null,pages:[]}),requireAdmin:user=>{if(!['admin','super_admin'].includes(user.role))throw Object.assign(Error('Forbidden'),{status:403})},verifiedIdentity:async()=>({uid:'u',authTime}),runTransaction:async(_env,fn)=>fn({get:async path=>stored.get(path),set:(path,data)=>{writes++;stored.set(path,data)}}),firestoreRequest:async()=>{reads++;return []},databaseUrl:()=>'',decodeFields:f=>f};
 vm.createContext(context);vm.runInContext(source.slice(source.indexOf('const trafficReportCache ='),source.indexOf('// Public-only, short-lived per-isolate cache'))+'\nglobalThis.report=adminTrafficReport;globalThis.record=recordTrafficSignIn;',context);
 return {context,reads:()=>reads,writes:()=>writes};
}
test('only organisation admins may read reports, including when a cached report exists',async()=>{
 const h=harness(),env={FIREBASE_PROJECT_ID:'test'};await h.context.report(env,{role:'admin'},{period:'week'});assert.equal(h.reads(),1);
 await h.context.report(env,{role:'super_admin'},{period:'week'});assert.equal(h.reads(),1);
 for(const role of ['student','school_admin','contributor',''])await assert.rejects(h.context.report(env,{role},{period:'week'}),{status:403});
 await assert.rejects(h.context.report(env,{role:'admin',supportMode:true},{period:'week'}),{status:403});assert.equal(h.reads(),1);
});
test('repeated verified authentication receipts write once',async()=>{
 const h=harness();await h.context.record({},{});await h.context.record({},{});assert.equal(h.writes(),1);
});
test('separate verified sign-ins for one user each write once',async()=>{
 const h=harness();
 const first=await h.context.verifiedIdentity();
 await h.context.record({},{});
 h.context.verifiedIdentity=async()=>({...first,authTime:first.authTime+1});
 await h.context.record({},{});
 await h.context.record({},{});
 assert.equal(h.writes(),2);
});
test('private report responses cannot be cached by browsers or intermediaries',()=>{
 assert.match(source,/"cache-control": "private, no-store"/);
});
test('traffic responses disable caching while public catalog caching is preserved',async()=>{
 const context={Response,Headers,URL,Set,corsHeaders:()=>({}),json:(body,status,headers)=>new Response(JSON.stringify(body),{status,headers}),route:async(_req,_env,path)=>path==='/v1/catalog/courses'?new Response('{}',{headers:{'cache-control':'public, max-age=60'}}):{visits:1},console};
 vm.createContext(context);vm.runInContext('globalThis.worker={'+source.slice(source.lastIndexOf('  async fetch(request, env, ctx) {')),context);
 const headers={'content-type':'application/json'};
 const report=await context.worker.fetch(new Request('https://api.example/v1/admin/traffic/summary',{method:'POST',headers,body:'{}'}),{});
 assert.equal(report.headers.get('cache-control'),'private, no-store');
 const catalog=await context.worker.fetch(new Request('https://api.example/v1/catalog/courses'),{});
 assert.equal(catalog.headers.get('cache-control'),'public, max-age=60');
});

test('provider failures expose fixed reasons without raw bodies or secret exception messages',async()=>{
 for(const [status,reason] of [[400,'provider_bad_request'],[401,'provider_unauthorized'],[403,'provider_forbidden'],[429,'provider_rate_limited'],[302,'provider_redirect'],[503,'provider_http']]){
  const result=await mindCheckSummary({GOATCOUNTER_READ_TOKEN:'never-return-this'},trafficWindow(),async()=>({ok:false,status,json:()=>{throw Error('body must not be read')}}));assert.equal(result.reason,reason);assert.equal(result.providerStatus,status);assert.doesNotMatch(JSON.stringify(result),/never-return-this|body must/);
 }
 const blocked=await mindCheckSummary({GOATCOUNTER_READ_TOKEN:'secret'},trafficWindow(),async()=>new Response('private provider error',{status:403,headers:{'content-type':'text/html'}}));assert.equal(blocked.reason,'provider_blocked');assert.doesNotMatch(JSON.stringify(blocked),/private provider error/);
 for(const [name,reason] of [['TimeoutError','provider_timeout'],['AbortError','provider_timeout'],['TypeError','provider_network']]){const result=await mindCheckSummary({GOATCOUNTER_READ_TOKEN:'secret'},trafficWindow(),async()=>{throw Object.assign(Error('never-return-this'),{name})});assert.equal(result.reason,reason);assert.doesNotMatch(JSON.stringify(result),/never-return-this/)}
});
test('valid total survives a pages failure and valid pages survive a total failure',async()=>{
 const env={GOATCOUNTER_READ_TOKEN:'secret'},window=trafficWindow();
 const partial=await mindCheckSummary(env,window,async url=>url.includes('/total?')?Response.json({total:12}):new Response('',{status:403,headers:{'content-type':'application/json'}}));assert.equal(partial.status,'partial');assert.equal(partial.visits,12);assert.equal(partial.pagesStatus,'unavailable');assert.equal(partial.reason,'provider_forbidden');
 const pages=await mindCheckSummary(env,window,async url=>url.includes('/total?')?new Response('',{status:503}):Response.json({hits:[{path:'/index.html',count:4}],total:4}));assert.equal(pages.visits,null);assert.equal(pages.status,'unavailable');assert.equal(pages.pagesStatus,'ready');assert.deepEqual(pages.pages,[{path:'/index.html',visits:4}]);
});
test('empty nil hit lists require an explicit zero while malformed provider data never invents zero',async()=>{
 for(const [body,expected] of [[{hits:null,total:0},'ready'],[{hits:[],total:0},'ready'],[{hits:null,total:4},'partial'],[{hits:null},'partial'],[{},'partial'],[{hits:'bad'},'partial']]){
  const result=await mindCheckSummary({GOATCOUNTER_READ_TOKEN:'secret'},trafficWindow(),async url=>Response.json(url.includes('/total?')?{total:0}:body));assert.equal(result.status,expected);assert.equal(result.visits,0);
 }
 const malformed=await mindCheckSummary({GOATCOUNTER_READ_TOKEN:'secret'},trafficWindow(),async()=>({ok:true,json:async()=>{throw Error('private-body')}}));assert.equal(malformed.visits,null);assert.equal(malformed.reason,'provider_response');assert.doesNotMatch(JSON.stringify(malformed),/private-body/);
});
