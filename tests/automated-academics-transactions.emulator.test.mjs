import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,runTransaction} from 'firebase/firestore';
import {fixture,ROOT,uid,reviewer,version,enrol,plan,state,slots} from './automated-academics-fixture.mjs';
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host||''))throw Error('A local-only Firestore emulator is required.');
const projectId='demo-speakout-rules';
test('actual local Firestore transactions preserve immutable assessment receipts, automatic promotion and client denial',async()=>{
 const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL('../firebase/firestore.rules',import.meta.url),'utf8')}});
 try{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx=>{
   const db=ctx.firestore(),get=async path=>{const result=await getDoc(doc(db,path));return result.exists()?result.data():null;};
   const transaction=work=>runTransaction(db,async tx=>{const writes=[];const read=async path=>{const snapshot=await tx.get(doc(db,path));return snapshot.exists()?snapshot.data():null;};const result=await work({get:read,getMany:paths=>Promise.all(paths.map(read)),set:(path,data)=>writes.push([path,data])});for(const [path,data] of writes)tx.set(doc(db,path),data);return result;});
   const f=await fixture('primary-1',{get,set:(path,v)=>setDoc(doc(db,path),v),transaction});
   await f.publish(f.grade,1);await f.publish(f.grade,2);await f.admit();
   for(const slot of slots(1).slice(0,-1)){const a=await f.start(f.grade,1,slot);await f.submit(f.grade,1,slot,a.attemptId);}
   const a=await f.start(f.grade,1,'term-exam');const [one,two]=await Promise.all([f.submit(f.grade,1,'term-exam',a.attemptId),f.submit(f.grade,1,'term-exam',a.attemptId)]);
   assert.ok(one.advanced&&two.advanced);assert.equal([one,two].filter(x=>x.replayed).length,1);
   assert.equal((await get(enrol)).term,2);assert.equal((await get(state(f.grade,1))).slots['term-exam'].best,100);
   assert.equal((await get(ROOT+'automationAttempts/'+uid+'/records/'+a.attemptId)).result.score,100);
   assert.equal((await get(ROOT+'progressionAudits/'+uid+'/events/primary-1--1')).action,'automated-advance');
  });
  for(const identity of [uid,reviewer,'unrelated']){
   const db=env.authenticatedContext(identity).firestore();
   await assertFails(getDoc(doc(db,plan('primary-1',1)+'/banks/term-exam')));
   await assertFails(getDoc(doc(db,state('primary-1',1))));
   await assertFails(setDoc(doc(db,ROOT+'automationAdmissions/'+uid),{uid,status:'approved'}));
   await assertFails(setDoc(doc(db,ROOT+'automationAttempts/'+uid+'/records/forged'),{score:100}));
  }
 }finally{await env.cleanup();}
});
