import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {CORE_PLANS,CORE_GRADES,corePlanFor,coreCount,coreMarked,decodeCoreMask,markCoreLesson,loadCorePractice,updateCorePractice,STUDY_MARKER_KIND,type CoreMarkerPort} from '../src/core-study-model.ts';
const plan=corePlanFor('Primary 1',1),id=plan.planId,first=plan.lessons[0].id,second=plan.lessons[1].id;
const record=(mask:number)=>({kind:STUDY_MARKER_KIND,mask});

test('generated lessons match canonical source bytes and exact 45 web core plan identities',()=>{
 execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/generate-core-study.mjs',import.meta.url)),'--check']);
 assert.equal(CORE_GRADES.length,15);assert.equal(CORE_PLANS.length,45);
 assert.equal(new Set(CORE_PLANS.flatMap(p=>p.lessons.map(l=>l.id))).size,900);
 const codes:Record<string,string>={Nursery:'n',Primary:'p',JSS:'j',SS:'s'};
 for(const p of CORE_PLANS){
  const [band,grade]=p.grade.split(' '),code=codes[band]+grade;
  assert.equal(p.planId,p.grade.toLowerCase().replaceAll(' ','-')+'-core-t'+p.term);
  assert.equal(p.lessons.length,20);
  for(let i=0;i<20;i++){
   const l=p.lessons[i];
   assert.equal(l.id,'weekly-'+code+'-t'+p.term+'-'+(i%2?'l':'m')+'-w'+(Math.floor(i/2)+1));
   for(const field of ['title','explanation','example','practice','answer'] as const)assert.ok(l[field].trim().length>0);
   const mask=markCoreLesson(p.planId,0,l.id,true);
   assert.equal(mask,2**i);assert.equal(coreCount(p.planId,mask),1);
   assert.equal(markCoreLesson(p.planId,mask,l.id,false),0);
  }
 }
});
test('rejects unknown, noncore, malformed, sensitive or out-of-range data',()=>{
 assert.throws(()=>corePlanFor('Primary 1',4));
 assert.throws(()=>decodeCoreMask('primary-1-one-nigerian-language-t1',record(1)));
 for(const invalid of [null,{},record(-1),record(2**20),record(1.1),record(NaN),{...record(1),answer:'private'},{kind:'different',mask:1}])assert.throws(()=>decodeCoreMask(id,invalid));
 assert.throws(()=>markCoreLesson(id,0,'weekly-p2-t1-m-w1',true));
 assert.throws(()=>markCoreLesson(id,0,'course-primary-1-basic-science-t1-w1',true));
 assert.equal(decodeCoreMask(id,undefined),0);
});
function transport(){
 let state:unknown,active=true,approved=true,reads=0,writes=0,verifications=0;
 const port:CoreMarkerPort={active:()=>active,async verify(){verifications++;if(!approved)throw Error('revoked');},
 async read(){reads++;return state;},async transact(_planId,compute){writes++;const mask=compute(state);state=mask===0?undefined:record(mask);return mask;}};
 return {port,set:(v:unknown)=>{state=v;},state:()=>state,close:()=>{active=false;},revoke:()=>{approved=false;},counts:()=>({reads,writes,verifications})};
}
test('two devices preserve other marker bits and undo deletes the final marker',async()=>{
 const store=transport();
 assert.equal(await loadCorePractice(store.port,id),0);
 assert.equal(await updateCorePractice(store.port,id,first,true),1);
 // The second device had read 0 before the first saved. Transaction recomputes from the latest state.
 assert.equal(await updateCorePractice(store.port,id,second,true),3);
 assert.deepEqual(store.state(),record(3));
 assert.equal(await updateCorePractice(store.port,id,first,true),3);
 assert.equal(await loadCorePractice(store.port,id),3);
 assert.equal(coreMarked(id,3,first),true);assert.equal(coreMarked(id,3,second),true);
 assert.equal(await updateCorePractice(store.port,id,first,false),2);
 assert.equal(await updateCorePractice(store.port,id,second,false),0);
 assert.equal(store.state(),undefined);
});
test('denied or closed accounts perform no protected reads or writes',async()=>{
 const s=transport();s.revoke();
 await assert.rejects(loadCorePractice(s.port,id),/revoked/);
 await assert.rejects(updateCorePractice(s.port,id,first,true),/revoked/);
 assert.equal(s.counts().reads,0);assert.equal(s.counts().writes,0);
 const closed=transport();closed.close();
 await assert.rejects(updateCorePractice(closed.port,id,first,true),/session/);
 assert.equal(closed.counts().writes,0);
});
test('rejects malformed stored records before change, invalid lesson before I/O',async()=>{
 const s=transport();s.set({...record(1),privateNote:'no'});
 await assert.rejects(loadCorePractice(s.port,id),/Invalid/);
 await assert.rejects(updateCorePractice(s.port,id,first,true),/Invalid/);
 assert.deepEqual(s.state(),{...record(1),privateNote:'no'});
 const t=transport();await assert.rejects(updateCorePractice(t.port,id,'wrong',true),/Unsupported/);
 assert.deepEqual(t.counts(),{reads:0,writes:0,verifications:0});
});
test('session change during or after I/O never returns private data',async()=>{
 const s=transport();const normalRead=s.port.read;s.port.read=async p=>{const data=await normalRead(p);s.close();return data;};
 await assert.rejects(loadCorePractice(s.port,id),/session/);
 const t=transport();const normalTransact=t.port.transact;t.port.transact=async(p,compute)=>{t.close();return normalTransact(p,compute);};
 await assert.rejects(updateCorePractice(t.port,id,first,true),/session/);assert.equal(t.state(),undefined);
 const u=transport();const write=u.port.transact;u.port.transact=async(p,compute)=>{const v=await write(p,compute);u.revoke();return v;};
 // A commit may have succeeded before revocation; never present its result. The next authorized read must confirm.
 await assert.rejects(updateCorePractice(u.port,id,first,true),/revoked/);
 assert.deepEqual(u.state(),record(1));
});
