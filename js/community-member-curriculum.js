// Private online controller. The public curriculum module never imports this file.
import {startCurriculum} from './community-curriculum.js?v=20261230-reviewed013';
import {PLAN_INDEX,LESSON_SLOT,studyPlanKey} from './community-study-progress-model.js?v=20261223-course6';
import {observeAccount,approved,readAccountMarkers,changeMarker,clearPlan,leaveAccount} from './community-member-practice-backend.js?v=20261223-course6';
const q=id=>document.getElementById(id),gate=q('member-gate'),main=q('main'),status=q('member-access-status'),start=q('member-start');
let uid=null,generation=0,started=false,signingOut=false;
function lock(message){main.hidden=true;gate.hidden=false;start.hidden=true;status.textContent=message;}
function fail(error){if(/permission-denied|unauthenticated/.test(String(error?.code||'')))lock('Account access could not be verified. Sign in with an approved account and reload.');}
observeAccount(async user=>{
 const ticket=++generation;
 if(started){lock(signingOut?'Signing out…':'Account changed. Reloading private study…');if(!signingOut)location.reload();return;}
 uid=null;start.hidden=true;
 if(!user){lock('Sign in with an approved SpeakOut account to continue.');return;}
 status.textContent='Verifying approved account…';
 try{
  const ok=await approved(user.uid);if(ticket!==generation)return;
  if(!ok){lock('This account has not been approved for private study. Use the public studio while approval is pending.');return;}
  uid=user.uid;status.textContent='Approved account verified. Choose to enable private account practice.';start.hidden=false;
 }catch{if(ticket===generation)lock('Account verification is unavailable. Check your connection or use the public studio.');}
},()=>lock('Account verification is unavailable. Use the public studio.'));
start.addEventListener('click',async()=>{
 if(!uid||start.disabled||started)return;const owner=uid,ticket=generation;start.disabled=true;status.textContent='Loading your saved weekly markers…';
 try{
  const initialIds=await readAccountMarkers(owner);if(ticket!==generation||uid!==owner)return;
  started=true;gate.hidden=true;main.hidden=false;
  startCurriculum({account:{initialIds,canMark:id=>LESSON_SLOT.has(id),planIds:planId=>PLAN_INDEX.get(planId)||[],load:()=>readAccountMarkers(owner),setMarked:(id,marked)=>changeMarker(owner,id,marked),clear:(grade,subject,term)=>clearPlan(owner,studyPlanKey(grade,subject,term)),onError:fail}});
  main.tabIndex=-1;main.focus({preventScroll:true});
 }catch(error){if(ticket===generation){fail(error);status.textContent='Account practice could not be loaded. Check your approval and connection.';}}
 finally{start.disabled=false;}
});
q('member-signout').addEventListener('click',async()=>{signingOut=true;lock('Signing out…');try{await leaveAccount();location.replace('community-curriculum.html');}catch{lock('Sign-out could not be verified. Close this page and sign out from the account gateway.');}});
window.addEventListener('pagehide',()=>{main.hidden=true;});
window.addEventListener('pageshow',event=>{if(event.persisted){main.hidden=true;location.reload();}});
