import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,getDocs,collection,query,limit,setDoc,updateDoc,deleteDoc,serverTimestamp,Timestamp,writeBatch} from 'firebase/firestore';
let env;
const id='2027-01-06',base='liveEvents/'+id;
const ctx=(uid,verified=true)=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:verified}).firestore();
const reg=(uid,other={})=>({name:'Event attendee',email:uid+'@example.test',adult:true,certificateConsent:true,status:'requested',createdAt:serverTimestamp(),...other});
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-speakout-rules',firestore:{rules:readFileSync(new URL('../firebase/firestore.rules',import.meta.url),'utf8')}});
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await setDoc(doc(db,'users/liveadmin'),{role:'super_admin',status:'approved'});await setDoc(doc(db,'users/suspended'),{role:'parent',status:'suspended'});});
});
after(async()=>{await env?.cleanup();});
test('published event can be read, private registrations and verified attendance protected',async()=>{
 const publicDb=env.unauthenticatedContext().firestore(),admin=ctx('liveadmin'),a=ctx('attendee'),b=ctx('other'),unverified=ctx('unverified',false);
 const future=Date.now()+3600000; const conf={title:'Example event',track:'Education',host:'Host',state:'open',startAt:Timestamp.fromMillis(future),endAt:Timestamp.fromMillis(future+3600000),watchUrl:'',replayUrl:'',updatedAt:serverTimestamp()};
 await assertFails(setDoc(doc(a,base),conf));
 await assertSucceeds(setDoc(doc(admin,base),conf));
 await assertSucceeds(setDoc(doc(admin,base+'/private/meeting'),{meetUrl:'https://meet.google.com/abc-defg-hij'}));
 await assertSucceeds(getDoc(doc(publicDb,base)));await assertFails(getDocs(collection(publicDb,'liveEvents')));
 await assertFails(getDoc(doc(publicDb,base+'/private/meeting')));
 await assertFails(setDoc(doc(publicDb,base+'/registrations/guest'),reg('guest')));
 await assertFails(setDoc(doc(unverified,base+'/registrations/unverified'),reg('unverified')));
 await assertFails(setDoc(doc(ctx('suspended'),base+'/registrations/suspended'),reg('suspended')));
 await assertFails(setDoc(doc(a,base+'/registrations/other'),reg('attendee')));
 await assertFails(setDoc(doc(a,base+'/registrations/attendee'),reg('attendee',{status:'attended'})));
 await assertFails(setDoc(doc(a,base+'/registrations/attendee'),reg('attendee',{email:'fake@example.test'})));
 await assertFails(setDoc(doc(a,base+'/registrations/attendee'),reg('attendee',{source:'unvalidated'})));
 await assertSucceeds(setDoc(doc(a,base+'/registrations/attendee'),reg('attendee',{source:'friend'})));
 await assertFails(updateDoc(doc(admin,base+'/registrations/attendee'),{source:'social'}));
 await assertFails(getDoc(doc(a,base+'/private/meeting')));
 await assertSucceeds(getDoc(doc(a,base+'/registrations/attendee')));
 await assertFails(getDoc(doc(b,base+'/registrations/attendee')));
 await assertFails(getDocs(query(collection(a,base+'/registrations'),limit(100))));
 await assertSucceeds(getDocs(query(collection(admin,base+'/registrations'),limit(100))));
 await assertFails(getDocs(collection(admin,base+'/registrations')));
 await assertFails(updateDoc(doc(a,base+'/registrations/attendee'),{status:'confirmed'}));
 await assertFails(updateDoc(doc(admin,base+'/registrations/attendee'),{status:'attended'}));
 await assertSucceeds(updateDoc(doc(admin,base+'/registrations/attendee'),{status:'confirmed'}));
 await assertSucceeds(getDoc(doc(a,base+'/private/meeting')));
 await assertFails(getDoc(doc(b,base+'/private/meeting')));
 await assertSucceeds(deleteDoc(doc(a,base+'/registrations/attendee')));
 await assertFails(getDoc(doc(a,base+'/private/meeting')));
 await assertSucceeds(updateDoc(doc(admin,base),{state:'closed',updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(a,base+'/registrations/attendee'),reg('attendee')));
 const code='a'.repeat(32),cert={eventId:id,name:'Event attendee',title:'Example event',issuedAt:serverTimestamp(),active:true};
 await assertFails(setDoc(doc(a,'liveCertificateChecks/'+code),cert));
 await assertFails(setDoc(doc(admin,'liveCertificateChecks/'+code),cert));
 // Seed historical actual attendance for certificate verification test.
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore(),past=Date.now()-7200000;
  await setDoc(doc(db,base),{...conf,state:'completed',startAt:Timestamp.fromMillis(past),endAt:Timestamp.fromMillis(past+3600000)});
  await setDoc(doc(db,base+'/registrations/attendee'),reg('attendee',{status:'attended'}));
 });
 const batch=writeBatch(admin);
 batch.update(doc(admin,base+'/registrations/attendee'),{certificateCode:code});
 batch.set(doc(admin,'liveCertificateClaims/'+code),{eventId:id,uid:'attendee'});
 batch.set(doc(admin,'liveCertificateChecks/'+code),cert);
 await assertSucceeds(batch.commit());
 await assertFails(getDoc(doc(publicDb,'liveCertificateClaims/'+code)));
 await assertSucceeds(getDoc(doc(publicDb,'liveCertificateChecks/'+code)));
 await assertFails(getDocs(collection(publicDb,'liveCertificateChecks')));
 await assertFails(updateDoc(doc(a,'liveCertificateChecks/'+code),{active:false}));
 await assertSucceeds(updateDoc(doc(admin,'liveCertificateChecks/'+code),{active:false}));
});

test('invitation membership requires separate explicit owner consent; private contacts and withdrawal protected',async()=>{
 const pub=env.unauthenticatedContext().firestore(),owner=ctx('member'),other=ctx('other'),admin=ctx('liveadmin'),unverified=ctx('unverified',false);
 const ref=(db,uid='member')=>doc(db,'liveMembers',uid);
 const member=(uid,patch={})=>({name:'Synthetic member',email:uid+'@example.test',emailOptIn:true,whatsappOptIn:false,whatsapp:'',adult:true,consentVersion:'live-invitations-v1',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),...patch});
 await assertFails(getDoc(ref(pub)));await assertFails(getDoc(ref(other)));await assertFails(getDocs(query(collection(other,'liveMembers'),limit(100))));
 await assertFails(setDoc(ref(pub),member('member')));
 await assertFails(setDoc(ref(admin),member('member')));
 await assertFails(setDoc(ref(unverified,'unverified'),member('unverified')));
 await assertFails(setDoc(ref(ctx('suspended'),'suspended'),member('suspended')));
 await assertFails(setDoc(ref(owner,'other'),member('member')));
 for(const patch of [{adult:false},{email:'fake@example.test'},{emailOptIn:false},{whatsapp:'+2341234567890'},{whatsappOptIn:true,whatsapp:'not-a-number'},{consentVersion:'forged'},{metadata:'extra'},{createdAt:Timestamp.fromMillis(1)}]){
  await assertFails(setDoc(ref(owner),member('member',patch)));
 }
 await assertSucceeds(setDoc(ref(owner),member('member')));
 const saved=(await assertSucceeds(getDoc(ref(owner)))).data();
 assert.equal(saved.emailOptIn,true);
 await assertSucceeds(getDoc(ref(admin)));
 await assertFails(getDoc(ref(ctx('liveadmin',false))));
 await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'users/schooladmin'),{role:'school_admin',status:'approved'});});
 await assertFails(getDoc(ref(ctx('schooladmin'))));
 await assertFails(getDocs(query(collection(ctx('schooladmin'),'liveMembers'),limit(100))));
 await assertFails(getDocs(collection(admin,'liveMembers')));await assertFails(getDocs(query(collection(admin,'liveMembers'),limit(101))));
 await assertSucceeds(getDocs(query(collection(admin,'liveMembers'),limit(100))));
 await assertFails(updateDoc(ref(admin),{whatsappOptIn:true,whatsapp:'+2341234567890',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(owner),{emailOptIn:false,email:'',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(owner),{createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(ref(owner),{email:'',emailOptIn:false,whatsappOptIn:true,whatsapp:'+2341234567890',updatedAt:serverTimestamp()}));
 await assertFails(deleteDoc(ref(other)));await assertSucceeds(deleteDoc(ref(owner)));
 assert.equal((await assertSucceeds(getDoc(ref(admin)))).exists(),false);
 // Attendance is neither a consent source nor a condition for membership. The
 // original attendee's historical registration doesn't imply opt-in.
 assert.equal((await assertSucceeds(getDoc(ref(admin,'attendee')))).exists(),false);
 assert.equal((await assertSucceeds(getDoc(doc(admin,base+'/registrations/attendee')))).data().status,'attended');
 // Revocation must remain available even after a profile has become suspended.
 await env.withSecurityRulesDisabled(async c=>{ await setDoc(ref(c.firestore(),'suspended'),member('suspended')); });
 await assertSucceeds(deleteDoc(ref(ctx('suspended'),'suspended')));
 await assertSucceeds(setDoc(ref(owner),member('member')));
 await assertSucceeds(deleteDoc(ref(admin)));
 assert.equal((await assertSucceeds(getDoc(ref(owner)))).exists(),false);
});

test('automatic lifecycle private collections cannot be read or authored by clients, including super admin',async()=>{
 const admin=ctx('liveadmin'),member=ctx('member'),guest=env.unauthenticatedContext().firestore();
 const collections=['liveAutomationPreferences','liveAutomationEventConsents','liveAutomationJobs','liveAutomationCampaigns','liveAutomationTokens','liveAutomationSuppressions','liveAutomationMetrics','liveAutomationBudgets'];
 for(const name of collections){
  await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),name+'/synthetic'),{state:'private'}));
  for(const db of [admin,member,guest]){
   await assertFails(getDoc(doc(db,name+'/synthetic')));
   await assertFails(setDoc(doc(db,name+'/other'),{state:'forged'}));
   await assertFails(updateDoc(doc(db,name+'/synthetic'),{state:'forged'}));
   await assertFails(deleteDoc(doc(db,name+'/synthetic')));
  }
 }
});
test('armed capacity policy blocks direct confirmation until trusted server disables it',async()=>{
 const admin=ctx('liveadmin'),future=Date.now()+3600000;
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await setDoc(doc(db,base),{title:'Synthetic session',track:'Education',host:'Host',state:'open',startAt:Timestamp.fromMillis(future),endAt:Timestamp.fromMillis(future+3600000),watchUrl:'',replayUrl:'',updatedAt:serverTimestamp()});await setDoc(doc(db,base+'/registrations/synthetic-seat'),reg('synthetic-seat'));await setDoc(doc(db,'liveAutomationCampaigns/'+id),{enabled:true,autoApproval:true});});
 await assertFails(updateDoc(doc(admin,base+'/registrations/synthetic-seat'),{status:'confirmed'}));
 await env.withSecurityRulesDisabled(async c=>updateDoc(doc(c.firestore(),'liveAutomationCampaigns/'+id),{enabled:false,autoApproval:false}));
 await assertSucceeds(updateDoc(doc(admin,base+'/registrations/synthetic-seat'),{status:'confirmed'}));
});
