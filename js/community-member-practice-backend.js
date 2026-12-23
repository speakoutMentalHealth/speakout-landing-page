// Online-only, approved-owner personal study sync. No public page imports this module.
import {auth,db} from './firebase-config.js';
import {onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js';
import {collection,doc,getDocFromServer,getDocsFromServer,query,limit,runTransaction} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js';
import {isApprovedProfile} from './profile-approval.js';
import {clearAccountHints} from './account-session.js?v=20261223-course6';
import {PLAN_INDEX,LESSON_SLOT,validMask,setMarker,idsForMask,idsForMasks} from './community-study-progress-model.js?v=20261223-course6';
const KIND='unreviewed-study-markers-v1';
export const observeAccount=(listener,onError)=>onAuthStateChanged(auth,listener,onError);
export const leaveAccount=()=>{clearAccountHints();return signOut(auth);};
const assertOwner=uid=>{if(auth.currentUser?.uid!==uid)throw Object.assign(Error('Account changed'),{code:'permission-denied'});};
export async function approved(uid){
 assertOwner(uid);
 const snap=await getDocFromServer(doc(db,'users',uid));assertOwner(uid);
 return snap.exists()&&isApprovedProfile(snap.data());
}
const path=uid=>collection(db,'communityStudyProgress',uid,'plans');
function readMask(planId,snapshot){
 if(!snapshot.exists())return 0;
 const data=snapshot.data();
 if(data.kind!==KIND||Object.keys(data).length!==2||!validMask(planId,data.mask))throw Error('Invalid study progress record');
 return data.mask;
}
export async function readAccountMarkers(uid){
 assertOwner(uid);
 if(!await approved(uid))throw Object.assign(Error('Account not approved'),{code:'permission-denied'});
 const snaps=await getDocsFromServer(query(path(uid),limit(PLAN_INDEX.size)));
 assertOwner(uid);
 return idsForMasks(snaps.docs.filter(d=>PLAN_INDEX.has(d.id)).map(d=>[d.id,readMask(d.id,d)]));
}
export async function changeMarker(uid,id,marked){
 assertOwner(uid);
 const slot=LESSON_SLOT.get(id);if(!slot)throw Error('Not a linked weekly lesson');
 const {planId}=slot,ref=doc(path(uid),planId);
 const mask=await runTransaction(db,async tx=>{
  assertOwner(uid);const snap=await tx.get(ref);assertOwner(uid);
  const newMask=setMarker(readMask(planId,snap),planId,slot.slot,marked);
  if(newMask===0){if(snap.exists())tx.delete(ref);}
  else tx.set(ref,{kind:KIND,mask:newMask});
  return newMask;
 });
 assertOwner(uid);
 return {planId,ids:idsForMask(planId,mask)};
}
export async function clearPlan(uid,planId){
 assertOwner(uid);
 if(!PLAN_INDEX.has(planId))throw Error('Invalid study plan');
 const ref=doc(path(uid),planId);
 await runTransaction(db,async tx=>{assertOwner(uid);const snap=await tx.get(ref);assertOwner(uid);if(snap.exists())tx.delete(ref);});
 assertOwner(uid);
 return {planId,ids:[]};
}
