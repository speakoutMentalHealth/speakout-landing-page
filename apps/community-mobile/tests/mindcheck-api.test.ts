import test from 'node:test';
import assert from 'node:assert/strict';
import {readMindCheckStatus,MINDCHECK_STATUS_PATH} from '../src/mindcheck-api.ts';
import {parseMindCheckStatus,mindCheckURL} from '../src/mindcheck-model.ts';
import {parseDepartmentLink} from '../src/community.ts';
const fixture={schemaVersion:1,eligible:true,consentApproved:false};
test('native read-only eligibility uses staging fixed route, never caller identity, consent or token minting',async()=>{
 const result=await readMindCheckStatus(async()=> 'synthetic',async(url,init)=>{
  assert.equal(url,'https://speakout-platform-api-staging.speakout-platform-api.workers.dev'+MINDCHECK_STATUS_PATH);
  assert.equal(init?.method,'POST');assert.equal(init?.body,'{}');
  assert.deepEqual(init?.headers,{Authorization:'Bearer synthetic','Content-Type':'application/json'});
  assert.equal(init?.redirect,'error');assert.equal(init?.cache,'no-store');assert.equal(init?.credentials,'omit');return new Response(JSON.stringify(fixture));});
 assert.deepEqual(result,{eligible:true,consentApproved:false});
});
test('missing token, denied approval, unavailable service and malformed response are errors, not ineligibility',async()=>{
 let called=false;for(const token of ['', 'bad\ntoken'])await assert.rejects(readMindCheckStatus(async()=>token,async()=>{called=true;return new Response();}));assert.equal(called,false);
 for(const status of [401,403,404,429,503])await assert.rejects(readMindCheckStatus(async()=> 'synthetic',async()=>new Response('private upstream details',{status})),error=>error instanceof Error&&!error.message.includes('private upstream'));
 await assert.rejects(readMindCheckStatus(async()=> 'synthetic',async()=>new Response(JSON.stringify({...fixture,consentApproved:'yes'}))));
 await assert.rejects(readMindCheckStatus(async()=> 'synthetic',async()=>{throw Error('offline');}));
 assert.throws(()=>parseMindCheckStatus({schemaVersion:1,eligible:false,consentApproved:true}));
});
test('native destination rejects arbitrary URLs and protected deep links cannot inject adult age or tokens',()=>{
 assert.equal(mindCheckURL('guide'),'https://mindcheck.speakoutmentalhealth.org/age-entry.html?entry=guide');
 assert.equal(mindCheckURL('guide?adult=true'),null);assert.equal(mindCheckURL('__proto__'),null);
 assert.deepEqual(parseDepartmentLink('speakout-community-dev://department/wellbeing'),{tab:'explore',department:'wellbeing'});
 assert.equal(parseDepartmentLink('speakout-community-dev://department/wellbeing?adult=1'),null);
 assert.equal(parseDepartmentLink('speakout-community-dev://department/wellbeing/activity/guide'),null);
});
