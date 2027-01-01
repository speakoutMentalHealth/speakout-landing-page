// Private entry point. The public course player has no Firebase imports.
import {startClassroom} from './community-classroom.js?v=20270101-progression1';
import {GRADES,gradeSlug} from './community-curriculum-model.js?v=20261225-pathways1';
import {passportAPI,passportProfile} from './community-passport-model.js';
import {eligibleMarker,eligibleMarkers,studyPlanIds} from './community-signature-study-policy.js';
const $=id=>document.getElementById(id);
const status=$('member-state'),choose=$('member-choose'),grade=$('member-grade'),enter=$('member-enter'),login=$('member-login'),logout=$('member-logout');
let generation=0,dispose=null,user=null,ready=false,progression=null,activeClass=null;
const panel=$('member-progression');
const staging=['speakout-portal-staging.web.app','speakout-portal-staging.firebaseapp.com'].includes(location.hostname);
const label=id=>GRADES.find(g=>gradeSlug(g)===id)||id;
async function progressionRequest(action,payload={}){
 const owner=user; if(!owner)throw Error('Sign in required');
 const token=await owner.getIdToken();
 const endpoint=passportAPI(location.hostname);
 const response=await fetch(endpoint.replace('/v1/learning/dashboard','/v1/community-progression/'+action),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Academic progression unavailable');
 return response.json();
}
function showProgression(data,refresh){
 panel.replaceChildren();panel.hidden=!data?.enabled;
 for(const option of grade.options){option.disabled=false;option.textContent=label(option.value);}
 if(!data?.enabled)return true;
 const h=document.createElement('h2');h.textContent='My academic journey';panel.append(h);
 const summary=document.createElement('p');
 summary.textContent=data.record?(data.record.graduated?'School journey completed':label(data.record.grade)+' · Term '+data.record.term):'Your approved placement: '+label(data.placement);panel.append(summary);
 const update=document.createElement('button');update.type='button';update.className='learner-primary';update.textContent=data.record?'Check promotion and advance':'Confirm enrolment';
 update.disabled=Boolean(data.record&&(data.record.graduated||!data.readiness.passed));
 update.addEventListener('click',async()=>{const attempt=generation,uid=user?.uid;update.disabled=true;try{await progressionRequest(data.record?'advance':'enrol',data.record?{grade:data.record.grade,term:data.record.term}:{});if(generation===attempt&&user?.uid===uid)void refresh();}catch{if(generation===attempt&&user?.uid===uid){status.textContent='No change confirmed. Refresh your academic record before trying again.';}}});
 if(data.record&&!data.record.graduated){const list=document.createElement('ul');for(const item of data.readiness.missing){const li=document.createElement('li');li.textContent=item;list.append(li);}panel.append(list);}
 if(!data.record||!data.record.graduated)panel.append(update);
 const refreshButton=document.createElement('button');refreshButton.type='button';refreshButton.className='learner-secondary';refreshButton.textContent='Refresh academic record';refreshButton.addEventListener('click',()=>void refresh());panel.append(refreshButton);
 const note=document.createElement('p');note.textContent='Practice markers are for revision. Only independently verified results count toward promotion.';panel.append(note);
 for(const option of grade.options){const entry=data.classes.find(c=>c.grade===option.value);option.disabled=!entry||['locked','placement'].includes(entry.state);option.textContent=label(option.value)+(entry?.state==='locked'?' · Locked':entry?.state==='revision'?' · Revision':entry?.state==='current'?' · Current class':'');}
 if(data.record){const requested=location.hash.slice(1).split('/')[0];const allowedEntry=data.classes.find(c=>c.grade===requested&&['revision','current'].includes(c.state));grade.value=allowedEntry?requested:data.record.grade;}
 return Boolean(data.record);
}
for(const name of GRADES){const option=document.createElement('option');option.value=gradeSlug(name);option.textContent=name;grade.append(option);}
const initial=location.hash.slice(1).split('/')[0];if(GRADES.some(g=>gradeSlug(g)===initial))grade.value=initial;
const available=()=>document.visibilityState==='visible'&&navigator.onLine!==false;
function clear(message){
 ++generation;ready=false;progression=null;activeClass=null;panel.replaceChildren();panel.hidden=true;dispose?.();dispose=null;$('classroom-view').replaceChildren();
 $('classroom-wing-return').hidden=true;$('classroom-crumb').textContent='My classroom';choose.hidden=true;login.hidden=true;logout.hidden=!user;enter.disabled=false;status.textContent=message;
}
async function boot(){
 if(location.protocol!=='https:'||!passportAPI(location.hostname)){clear('Open the official SpeakOut web app to access private practice.');return;}
 try{
  const [{auth,db},sdk,backend]=await Promise.all([import('./firebase-config.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js'),import('./community-member-practice-backend.js?v=20261223-course6')]);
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
   try{const ok=await approved(uid);if(!current(attempt,uid))return;if(!ok){clear('An approved student account is required.');return;}const result=staging?await progressionRequest('status'):null;if(!current(attempt,uid))return;progression=result;ready=showProgression(progression,check);choose.hidden=!ready;status.textContent=progression?.enabled?'Your academic class is controlled by verified progression.':'Choose your class to load your account practice.';}
   catch{if(current(attempt,uid))clear('Account verification unavailable. Reopen this page when connected.');}
  };
  backend.observeAccount(()=>void check(),()=>clear('Sign-in verification unavailable.'));
  enter.addEventListener('click',async()=>{
   if(!ready||!available()||!user)return;
   const uid=user.uid,selectedGrade=grade.value,restricted=progression?.enabled===true;clear('Loading your account practice…');const attempt=generation;
   try{
    if(!await approved(uid)||!current(attempt,uid))throw Error('Account unavailable');
    const access=restricted?await progressionRequest('access',{grade:selectedGrade,term:1}):null;
    if(restricted&&(!access?.allowed||access.grade!==selectedGrade||![1,2,3].includes(access.maximumTerm)))throw Error('Class locked');
    const ids=eligibleMarkers(await backend.readAccountMarkers(uid));
    if(!current(attempt,uid)||!await approved(uid)||!current(attempt,uid))throw Error('Account unavailable');
    history.replaceState(null,'','#'+selectedGrade);
    const active=()=>current(attempt,uid);
    const fail=()=>{if(active())clear('Practice could not be confirmed. Reopen this page to check your saved record before trying again.');};
    dispose=startClassroom({initialIds:ids,maximumTerm:access?.maximumTerm??3,currentTerm:access?.currentTerm??1,canMark:eligibleMarker,planIds:studyPlanIds,active,fail,
      setMarked:async(id,marked)=>{
       if(!eligibleMarker(id)||!active()||!await approved(uid)||!active())throw Error('Account unavailable');
       const result=await backend.changeMarker(uid,id,marked);
       if(!active()||!await approved(uid)||!active())throw Error('Account unavailable');
       return result;
      }});
    activeClass=restricted?{grade:selectedGrade,maximumTerm:access.maximumTerm}:null;
    status.textContent='Account practice connected. Your private progress is cleared from this screen when you leave.';
   }catch{if(current(attempt,uid))clear('Private practice unavailable. Reopen this page when connected.');}
  });
  logout.addEventListener('click',async()=>{clear('Signing out…');logout.disabled=true;try{await backend.leaveAccount();}catch{clear('Sign-out could not be confirmed. Close this page and retry.');}finally{logout.disabled=false;}});
  document.addEventListener('visibilitychange',()=>{if(available())void check();else clear('Private practice cleared while this page is hidden.');});
  window.addEventListener('offline',()=>clear('Private practice cleared. Reconnect to resume.'));
  window.addEventListener('online',()=>void check());
  window.addEventListener('pagehide',()=>clear('Private practice cleared.'));
  window.addEventListener('pageshow',e=>{if(e.persisted)void check();});
  setInterval(async()=>{const attempt=generation,uid=user?.uid;if(!dispose||!uid||!available())return;try{if(!await approved(uid)&&current(attempt,uid))clear('Your current account is no longer approved.');else if(activeClass&&current(attempt,uid)){const prior=activeClass;const valid=await progressionRequest('access',{grade:prior.grade,term:prior.maximumTerm});if(current(attempt,uid)&&(!valid.allowed||valid.maximumTerm!==prior.maximumTerm))clear('Academic access changed. Reopen your class.');}}catch{if(current(attempt,uid))clear('Could not verify continued access.');}},60000);
 }catch{clear('Secure account service unavailable.');}
}
void boot();
