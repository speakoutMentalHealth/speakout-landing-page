import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEARNING_DASHBOARD_PATH, STAGING_API, pilotProfileStatus, projectDashboard, readDashboard, PlatformError } from '../src/platform.ts';
const fixture = () => ({
  progress: [{ userId:'synthetic-a',courseTitle:'Foundations',percent:57,privateNote:'not for display'}],
  certificates: [{ userId:'synthetic-a',courseTitle:'Learning certificate',certificateIssuer:'SpeakHub',verificationCode:'not for display'}],
  externalCredentials: [{ title:'Provider course',issuer:'Provider',status:'pending_review',credentialNumber:'not for display'}],
  externalLearning: [], truncated:false
});

test('canonical approved status and student-only pilot; never legacy self-approval',()=>{
  assert.equal(pilotProfileStatus({status:'approved',role:'student'}),'approved');
  assert.equal(pilotProfileStatus({status:'pending',approved:true,role:'student'}),'pending');
  assert.equal(pilotProfileStatus({status:'suspended',role:'student'}),'pending');
  assert.equal(pilotProfileStatus({status:'approved',role:'admin'}),'unsupported-role');
  assert.equal(pilotProfileStatus(null),'unavailable');
});

test('dashboard reads verified worker shape, strips private fields and preserves review status',()=>{
  const result=projectDashboard(fixture(),'synthetic-a');
  assert.deepEqual(result.courses,[{title:'Foundations',percentage:57}]);
  assert.deepEqual(result.credentials,[{title:'Provider course',issuer:'Provider',status:'pending_review'}]);
  assert.equal(result.certificates[0].title,'Learning certificate');
  assert.ok(!JSON.stringify(result).includes('not for display'));
});

test('reject account mismatch and malformed response instead of showing an empty account',()=>{
  assert.throws(()=>projectDashboard(fixture(),'synthetic-b'),/unexpected account/);
  assert.throws(()=>projectDashboard({...fixture(),progress:[{percent:50}]},'synthetic-a'),/unexpected account/);
  assert.throws(()=>projectDashboard({progress:[]},'synthetic-a'),/incomplete records/);
  assert.throws(()=>projectDashboard(null,'synthetic-a'),/unexpected response/);
  const result=projectDashboard({...fixture(),progress:[{userId:'synthetic-a',percent:150}],truncated:true},'synthetic-a');
  assert.equal(result.courses[0].percentage,null);
  assert.equal(result.truncated,true);
});

test('read-only staging transport uses existing token-authenticated route and no caller-selected identity or support context',async ()=>{
  let requestCount=0;
  const mock:typeof fetch=async(input,init)=>{
    requestCount++;
    assert.equal(input,STAGING_API+LEARNING_DASHBOARD_PATH);
    assert.equal(init?.method,'POST');
    assert.deepEqual(init?.headers,{Authorization:'Bearer synthetic-token','Content-Type':'application/json'});
    assert.equal(init?.body,'{}');
    assert.equal(init?.credentials,'omit');
    assert.equal(init?.redirect,'error');
    return new Response(JSON.stringify(fixture()),{status:200});
  };
  assert.equal((await readDashboard(async()=> 'synthetic-token','synthetic-a',mock)).courses[0].percentage,57);
  assert.equal(requestCount,1);
});

test('missing or unsafe token fails before a request is sent',async ()=>{
  const mock:typeof fetch=async()=>{throw new Error('must not be invoked');};
  for (const token of ['', 'bad\r\nvalue']) await assert.rejects(readDashboard(async()=>token,'synthetic-a',mock),error=>error instanceof PlatformError && error.status===401);
  await assert.rejects(readDashboard(async()=> 'token','',mock),error=>error instanceof PlatformError&&error.status===401);
});

test('401, 403, 429, server, offline and malformed responses are honest and do not leak provider errors', async()=>{
  for(const status of [401,403,429,503]) {
    await assert.rejects(readDashboard(async()=> 'synthetic-token','synthetic-a',async()=>new Response(JSON.stringify({error:'sensitive upstream detail'}),{status})),e=>e instanceof PlatformError && e.status===status && !e.message.includes('sensitive'));
  }
  await assert.rejects(readDashboard(async()=> 'synthetic-token','synthetic-a',async()=>{throw new Error('offline');}),/Could not connect/);
  await assert.rejects(readDashboard(async()=> 'synthetic-token','synthetic-a',async()=>new Response('not json',{status:200})),/unexpected records/);
});
