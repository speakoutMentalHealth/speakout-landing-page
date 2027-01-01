import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {liveAutomationRoute,runLiveAutomationCycle,approveLiveSeat,unsubscribeLive} from '../workers/platform-api/src/live-automation.js';
import {liveAutomationConfig,sendLiveEmail,sendLiveWhatsApp} from '../workers/platform-api/src/live-automation-mailers.js';
globalThis.crypto ||= webcrypto;
const env={FIREBASE_PROJECT_ID:'speaakout-portal',LIVE_AUTOMATION_ENABLED:'true',LIVE_EMAIL_SEND_ENABLED:'true',LIVE_EMAIL_PROVIDER_APPROVED:'true',LIVE_AUTH_LOOKUP_APPROVED:'true',LIVE_APPROVED_NOTICE_VERSION:'live-automatic-notices-v1',LIVE_APPROVED_TEMPLATE_VERSION:'live-templates-v1',LIVE_EMAIL_FROM:'live@speakoutmentalhealth.org',LIVE_EMAIL_DAILY_CAP:'20',LIVE_EMAIL_MONTHLY_CAP:'100',LIVE_EMAIL_UNIT_COST_MICRO_USD:'160',LIVE_EMAIL_MONTHLY_BUDGET_MICRO_USD:'16000',LIVE_EMAIL_PROVIDER:'ses',LIVE_SES_REGION:'us-east-1',LIVE_SES_ACCESS_KEY_ID:'SYNTHETIC_KEY',LIVE_SES_SECRET_ACCESS_KEY:'mock-secret-never-used',LIVE_SES_CONFIGURATION_SET:'mock',LIVE_SES_PRODUCTION_ACCESS_APPROVED:'true',LIVE_EMAIL_MARKETING_APPROVED:'true',LIVE_UNSUBSCRIBE_SIGNING_KEY:'synthetic-test-only-opaque-secret-abcdef'};
const eventId='2027-01-06',start=Date.parse('2027-01-06T18:00:00Z'),hour=3600000,day=24*hour,uid='synthetic-unit',email='test@example.invalid',member={adult:true,email,emailOptIn:true,consentVersion:'live-invitations-v1',updatedAt:'2027-01-01T00:00:00Z'},user={uid,email,emailVerified:true},admin={...user,uid:'synthetic-admin',profile:{role:'super_admin',status:'approved'}};
const eventPath='liveEvents/'+eventId,regPath=eventPath+'/registrations/'+uid,jobPath=k=>'liveAutomationJobs/'+(k==='welcome'?'membership':eventId)+'_'+k+'_'+uid;
function fixture(overrides={}){
 let t=start-2*day,chain=Promise.resolve();const store=new Map(),sent=[],identity=new Map([[uid,user]]),config={...env,...overrides};
 const get=async p=>store.has(p)?structuredClone({...store.get(p),id:p.split('/').pop()}):null;
 const transaction=op=>{const run=chain.then(async()=>{const writes=[];const result=await op({get,getMany:ps=>Promise.all(ps.map(get)),set:(p,v)=>writes.push(()=>store.set(p,structuredClone(v))),patch:(p,v)=>writes.push(()=>store.set(p,{...store.get(p),...v})),delete:p=>writes.push(()=>store.delete(p))});writes.forEach(fn=>fn());return result;});chain=run.catch(()=>{});return run;};
 const due=async(prefix,time,n)=>[...store.entries()].filter(([p,v])=>p.startsWith(prefix+'/')&&v.dueAt<=time).sort((a,b)=>a[1].dueAt-b[1].dueAt).slice(0,n).map(([p,v])=>({...v,id:p.split('/').pop()}));
 const list=async(prefix,cursor,n)=>{const rows=[...store.entries()].filter(([p])=>p.startsWith(prefix+'/')).sort(([a],[b])=>a.localeCompare(b)),index=Number(cursor||0),page=rows.slice(index,index+n);return {documents:page.map(([p,v])=>({...v,id:p.split('/').pop()})),nextCursor:index+n<rows.length?String(index+n):''};};
 const deps={env:config,get,readMany:ps=>Promise.all(ps.map(get)),transaction,dueCampaigns:(time,n)=>due('liveAutomationCampaigns',time,n),dueJobs:(time,n)=>due('liveAutomationJobs',time,n),listPreferences:(c,n)=>list('liveAutomationPreferences',c,n),requestedRegistrations:(e,c,n)=>list('liveEvents/'+e+'/registrations',c,n),lookupAuth:async u=>identity.get(u),send:async m=>{sent.push(m);return {state:'accepted',id:'mock-provider-reference'};},now:()=>t};
 const route=(action,who=user,data={})=>liveAutomationRoute({env:config,action,user:who,data:{eventId,consent:true,version:'live-automatic-notices-v1',...data},get,transaction,now:()=>t});
 const optMember=async()=>{store.set('liveMembers/'+uid,member);return route('opt-future');};
 const open=()=>{store.set(eventPath,{title:'Synthetic everyday wellbeing',state:'open',startAt:new Date(start).toISOString(),endAt:new Date(start+hour).toISOString()});store.set(eventPath+'/private/meeting',{meetUrl:'https://meet.google.com/abc-defg-hij'});};
 const reg=()=>store.set(regPath,{adult:true,email,certificateConsent:true,status:'requested',createdAt:new Date(t).toISOString()});
 const enable=async()=>{open();return route('admin-arm',admin,{confirm:true});};
 return {store,sent,identity,deps,route,optMember,open,reg,enable,setTime:v=>t=v,cycle:()=>runLiveAutomationCycle(deps)};
}
test('all flags off: zero reads or sends; WhatsApp inactive',async()=>{
 const f=fixture({LIVE_AUTOMATION_ENABLED:'false'});let reads=0;f.deps.dueCampaigns=async()=>{reads++;throw Error()};assert.deepEqual(await f.cycle(),{enabled:false});assert.equal(reads,0);assert.equal((await sendLiveWhatsApp({},{})).state,'blocked');
});
test('historic roster or manual membership never enrolls automatically',async()=>{
 const f=fixture();await f.enable();f.reg();f.store.set('liveMembers/'+uid,member);await f.cycle();await f.cycle();assert.equal(f.sent.length,0);assert.equal((await f.deps.get(jobPath('invite'))),null);
});
test('fresh opt-in welcome and event invitation once; no Meet URL',async()=>{
 const f=fixture();await f.optMember();await f.optMember();await f.enable();for(let i=0;i<4;i++)await f.cycle();assert.equal(f.sent.length,2);assert.deepEqual(f.sent.map(m=>m.kind).sort(),['invite','welcome']);assert(f.sent.every(m=>!m.text.includes('meet.google.com')&&m.category==='marketing'&&m.unsubscribeURL.includes('/unsubscribe?t=')));
});
test('future withdrawal before sending and opt-out on opaque link',async()=>{
 const f=fixture();await f.optMember();await f.cycle();assert.equal(f.sent.length,1);const token=f.sent[0].text.split('#').at(-1);assert.equal((await unsubscribeLive({env,token,transaction:f.deps.transaction})).ok,true);await f.enable();for(let i=0;i<3;i++)await f.cycle();assert.equal(f.sent.length,1);
});
test('eligible event lifecycle: confirmation, 24h, 1h, thank-you and issued certificate',async()=>{
 const f=fixture();await f.enable();f.reg();await f.route('opt-event');await f.cycle();assert.equal(f.sent.length,0);
 f.store.get(regPath).status='confirmed';f.setTime(start-day);await f.cycle();await f.cycle();assert.deepEqual(f.sent.map(m=>m.kind).sort(),['confirmation','reminder24']);
 f.setTime(start-hour);await f.cycle();assert.equal(f.sent.at(-1).kind,'reminder1');
 f.setTime(start+hour+1);f.store.get(eventPath).state='completed';f.store.get(regPath).status='attended';await f.cycle();assert.equal(f.sent.at(-1).kind,'thank');
 const code='a'.repeat(32);f.store.get(regPath).certificateCode=code;f.store.set('liveCertificateClaims/'+code,{uid,eventId});f.store.set('liveCertificateChecks/'+code,{active:true,eventId});f.setTime(start+7*hour+2);await f.cycle();assert.equal(f.sent.at(-1).kind,'certificate');
 assert.equal(f.sent.length,5);assert(f.sent.every(m=>m.category==='transactional'));
});
test('withdrawal, changed email, cancellation and late reminder all fail closed',async()=>{
 for(const mode of ['withdraw','identity','cancel','late']){
  const f=fixture();await f.enable();f.reg();f.store.get(regPath).status='confirmed';await f.route('opt-event');
  if(mode==='withdraw')await f.route('revoke-event');if(mode==='identity')f.identity.set(uid,{...user,email:'changed@example.invalid'});if(mode==='cancel')f.store.get(eventPath).state='cancelled';if(mode==='late')f.setTime(start+hour);
  for(let i=0;i<3;i++)await f.cycle();assert.equal(f.sent.length,0,mode);
 }
});
test('budget cap, ambiguous provider outcomes never resend',async()=>{
 const f=fixture({LIVE_EMAIL_DAILY_CAP:'1'});await f.optMember();await f.enable();f.deps.send=async m=>{f.sent.push(m);return {state:'unknown'};};for(let i=0;i<4;i++)await f.cycle();assert.equal(f.sent.length,1);assert.equal((await f.deps.get(jobPath('welcome'))).state,'unknown');
});
test('definitive 429 retries only inside window',async()=>{
 const f=fixture();await f.optMember();f.deps.send=async m=>{f.sent.push(m);return {state:'retryable'};};await f.cycle();f.setTime(start-2*day+16*60000);await f.cycle();f.setTime(start-2*day+32*60000);await f.cycle();assert.equal(f.sent.length,3);assert.equal((await f.deps.get(jobPath('welcome'))).state,'rejected');
});
test('host policy authorization and prepublished concurrent capacity',async()=>{
 const f=fixture();await assert.rejects(f.route('admin-arm',user,{confirm:true}),/administrator/);await f.route('admin-arm',admin,{confirm:true,autoApproval:true,capacity:1});f.setTime(start-2*day+1);f.open();f.reg();const second={uid:'synthetic-two',email:'two@example.invalid',emailVerified:true};f.store.set(eventPath+'/registrations/'+second.uid,{adult:true,email:second.email,status:'requested',createdAt:new Date(f.deps.now()).toISOString()});
 const result=await Promise.all([user,second].map(identity=>approveLiveSeat({transaction:f.deps.transaction,eventId,uid:identity.uid,identity,now:f.deps.now})));assert.equal(result.filter(Boolean).length,1);
 const g=fixture();g.open();await assert.rejects(g.route('admin-arm',admin,{confirm:true,autoApproval:true,capacity:1}),/before/);
});
test('provider ports are disabled unless required configuration and separate marketing approval valid',async()=>{
 const f=fixture();let calls=0;const off=await sendLiveEmail({...env,LIVE_EMAIL_SEND_ENABLED:'false'},{},{fetcher:async()=>{calls++;}});assert.equal(off.state,'blocked');assert.equal(calls,0);
 await f.optMember();await f.cycle();const m=f.sent[0],r=await sendLiveEmail(env,m,{fetcher:async(url,request)=>{calls++;assert.equal(url,'https://email.us-east-1.amazonaws.com/v2/email/outbound-emails');assert(request.headers.authorization.startsWith('AWS4-HMAC-SHA256'));assert.equal(JSON.parse(request.body).Content.Simple.Headers.length,2);return {ok:true,status:200,json:async()=>({MessageId:'mock-only'})};}});assert.equal(r.state,'accepted');assert.equal(calls,1);
 const brevo={...env,LIVE_EMAIL_PROVIDER:'brevo',LIVE_BREVO_API_KEY:'synthetic',LIVE_BREVO_FREE_ALLOWANCE_APPROVED:'true',LIVE_EMAIL_UNIT_COST_MICRO_USD:'0',LIVE_EMAIL_MONTHLY_BUDGET_MICRO_USD:'0'};
 assert.equal(liveAutomationConfig(brevo).marketing,false);assert.equal((await sendLiveEmail(brevo,m,{fetcher:async()=>{calls++;}})).state,'blocked');assert.equal(calls,1);
});
