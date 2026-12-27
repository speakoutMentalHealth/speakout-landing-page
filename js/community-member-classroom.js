// Private entry point. The public course player has no Firebase imports.
import {GRADES,gradeSlug} from './community-grade-directory.js';
import {passportAPI,passportProfile} from './community-passport-model.js';
const $=id=>document.getElementById(id);
const status=$('member-state'),choose=$('member-choose'),grade=$('member-grade'),enter=$('member-enter'),login=$('member-login'),logout=$('member-logout');
let generation=0,dispose=null,user=null,ready=false;
for(const name of GRADES){const option=document.createElement('option');option.value=gradeSlug(name);option.textContent=name;grade.append(option);}
const initial=location.hash.slice(1).split('/')[0];if(GRADES.some(g=>gradeSlug(g)===initial))grade.value=initial;
const available=()=>document.visibilityState==='visible'&&navigator.onLine!==false;
function clear(message){
 ++generation;ready=false;dispose?.();dispose=null;$('classroom-view').replaceChildren();
 $('classroom-wing-return').hidden=true;$('classroom-crumb').textContent='My classroom';choose.hidden=true;login.hidden=true;logout.hidden=!user;enter.disabled=false;status.textContent=message;
}
async function boot(){
 if(location.protocol!=='https:'||!passportAPI(location.hostname)){clear('Open the official SpeakOut web app to access private practice.');return;}
 try{
  const [{auth,db},sdk,session]=await Promise.all([import('./firebase-config.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js'),import('./community-member-session.js')]);
  const expected=location.hostname.startsWith('speakout-portal-staging.')?'speakout-portal-staging':'speaakout-portal';
  if(auth.app.options.projectId!==expected||db.app.options.projectId!==expected)throw Error('Incorrect environment');
  const current=(attempt,uid)=>generation===attempt&&available()&&auth.currentUser?.uid===uid;
  const approved=async uid=>{
   const snap=await sdk.getDocFromServer(sdk.doc(db,'users',uid));
   return passportProfile(snap.exists()&&snap.id===uid&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites?snap.data():null,uid)==='student';
  };
  const check=async()=>{
   clear('Checking your approved account…');const attempt=generation;user=auth.currentUser;logout.hidden=!user;
   if(!available()){status.textContent='Private practice requires an active, connected page.';return;}
   if(!user){status.textContent='Sign in with an approved student account.';login.hidden=false;return;}
   const uid=user.uid;
   try{const ok=await approved(uid);if(!current(attempt,uid))return;if(!ok){clear('An approved student account is required.');return;}ready=true;choose.hidden=false;status.textContent='Choose your class to load your account practice.';}
   catch{if(current(attempt,uid))clear('Account verification unavailable. Reopen this page when connected.');}
  };
  session.observeAccount(()=>void check(),()=>clear('Sign-in verification unavailable.'));
  enter.addEventListener('click',async()=>{
   if(!ready||!available()||!user)return;
   const uid=user.uid;clear('Loading your account practice…');const attempt=generation;
   try{
    if(!await approved(uid)||!current(attempt,uid))throw Error('Account unavailable');
    const [{startClassroom}, {eligibleMarker, eligibleMarkers, studyPlanIds}, backend] = await Promise.all([
      import('./community-classroom.js?v=20261227-focus1'),
      import('./community-signature-study-policy.js'),
      import('./community-member-practice-backend.js?v=20261223-course6')
    ]);
    if (!current(attempt, uid)) return;
    const ids=eligibleMarkers(await backend.readAccountMarkers(uid));
    if(!current(attempt,uid)||!await approved(uid)||!current(attempt,uid))throw Error('Account unavailable');
    history.replaceState(null,'','#'+grade.value);
    const active=()=>current(attempt,uid);
    const fail=()=>{if(active())clear('Practice could not be confirmed. Reopen this page to check your saved record before trying again.');};
    dispose=startClassroom({initialIds:ids,canMark:eligibleMarker,planIds:studyPlanIds,active,fail,
      setMarked:async(id,marked)=>{
       if(!eligibleMarker(id)||!active()||!await approved(uid)||!active())throw Error('Account unavailable');
       const result=await backend.changeMarker(uid,id,marked);
       if(!active()||!await approved(uid)||!active())throw Error('Account unavailable');
       return result;
      }});
    $('classroom-heading')?.focus();
    status.textContent='Account practice connected. Your private progress is cleared from this screen when you leave.';
   }catch{if(current(attempt,uid))clear('Private practice unavailable. Reopen this page when connected.');}
  });
  logout.addEventListener('click',async()=>{clear('Signing out…');logout.disabled=true;try{await session.leaveAccount();}catch{clear('Sign-out could not be confirmed. Close this page and retry.');}finally{logout.disabled=false;}});
  document.addEventListener('visibilitychange',()=>{if(available())void check();else clear('Private practice cleared while this page is hidden.');});
  window.addEventListener('offline',()=>clear('Private practice cleared. Reconnect to resume.'));
  window.addEventListener('online',()=>void check());
  window.addEventListener('pagehide',()=>clear('Private practice cleared.'));
  window.addEventListener('pageshow',e=>{if(e.persisted)void check();});
  setInterval(async()=>{const attempt=generation,uid=user?.uid;if(!dispose||!uid||!available())return;try{if(!await approved(uid)&&current(attempt,uid))clear('Your current account is no longer approved.');}catch{if(current(attempt,uid))clear('Could not verify continued access.');}},60000);
 }catch{clear('Secure account service unavailable.');}
}
void boot();
