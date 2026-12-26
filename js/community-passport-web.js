import {passportAPI,passportStatus} from './community-passport-model.js';
import {createPassportController} from './community-passport-controller.js';
const $=id=>document.getElementById(id);
const status=$('passport-state'),refresh=$('passport-refresh'),guest=$('passport-guest'),other=$('passport-other-role'),records=$('passport-records');
const groups=['courses','certificates','credentials'];
const stateMessages={checking:'Verifying your current approved account…',guest:'Sign in to view your existing records.',offline:'Private records require a secure internet connection.',hidden:'Private records are cleared while this page is not visible.',unavailable:'The learning service could not be verified. Try again when connected.','unsupported-host':'Use the official SpeakOut web app to view private records.','not-approved':'Your account is not currently approved. Contact SpeakOut support.','other-role':'Open your existing approved role workspace.',busy:'The learning service is busy. Please try again later.'};
function node(tag,text,className){const el=document.createElement(tag);if(text)el.textContent=text;if(className)el.className=className;return el;}
function render(result){
 const ready=result.state==='ready';
 // The preceding user's contents are removed, not merely hidden.
 for(const group of groups) $('passport-'+group).replaceChildren();
 for(const key of ['course','certificate','credential']) $('passport-'+key+'-count').textContent='—';
 $('passport-truncated').hidden=true;
 const count=$('passport-practice-count');count.textContent='Not loaded.';
 records.hidden=true;guest.hidden=result.state!=='guest';other.hidden=result.state!=='other-role';
 refresh.hidden=!['ready','offline','unavailable','not-approved','busy'].includes(result.state);
 status.textContent=stateMessages[result.state]||'Shared records loaded.';
 if(!ready)return;
 const d=result.dashboard;
 $('passport-course-count').textContent=String(d.courses.length);$('passport-certificate-count').textContent=String(d.certificates.length);$('passport-credential-count').textContent=String(d.credentials.length);$('passport-truncated').hidden=!d.truncated;
 for(const group of groups){
  const list=$('passport-'+group);
  if(!d[group].length)list.append(node('p','No '+(group==='courses'?'course':group==='certificates'?'certificate':'provider credential')+' records returned.'));
  for(const item of d[group]){
   const row=node('article',null,'passport-entry');row.append(node('h4',item.title));
   if(group==='courses'){
    if(item.percentage!==null){const progress=node('progress',null,'passport-progress');progress.max=100;progress.value=item.percentage;progress.setAttribute('aria-label',item.title+' progress');row.append(progress,node('p',item.percentage+'% complete'));}
    else row.append(node('p','Progress unavailable'));
   }else row.append(node('p',item.issuer+' · '+passportStatus(item.status)));
   list.append(row);
  }
 }
 count.textContent=typeof result.study==='number'?result.study+' eligible weekly lessons practised.':result.study==='unavailable'?'Practice records could not be confirmed. Try again later.':'Not loaded.';
 records.hidden=false;
}
async function start(){
 if(location.protocol!=='https:'||!passportAPI(location.hostname)){render({state:'unsupported-host'});return;}
 try{
  const [{auth,db},{onAuthStateChanged},{doc,getDocFromServer}]=await Promise.all([
   import('./firebase-config.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js')
  ]);
  const expected=location.hostname.startsWith('speakout-portal-staging.')?'speakout-portal-staging':'speaakout-portal';
  if(auth.app.options.projectId!==expected||db.app.options.projectId!==expected)throw Error('Incorrect environment.');
  const controller=createPassportController({host:location.hostname,currentUser:()=>auth.currentUser,
   available:()=>document.visibilityState==='visible'&&navigator.onLine!==false,render,
   readStudy:async uid=>{
    const [backend,policy]=await Promise.all([import('./community-member-practice-backend.js?v=20261223-course6'),import('./community-signature-study-policy.js')]);
    return policy.eligibleMarkers(await backend.readAccountMarkers(uid)).length;
   },
   readProfile:async uid=>{const snap=await getDocFromServer(doc(db,'users',uid));return snap.exists()&&snap.id===uid&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites?snap.data():null;}
  });
  const reload=()=>{if(document.visibilityState==='visible')void controller.refresh();else controller.clear();};
  onAuthStateChanged(auth,reload,()=>controller.clear('unavailable'));
  $('passport-practice-load').addEventListener('click',()=>void controller.refresh({includeStudy:true}));
  refresh.addEventListener('click',reload);document.addEventListener('visibilitychange',reload);
  window.addEventListener('pagehide',()=>controller.clear());window.addEventListener('pageshow',reload);
  window.addEventListener('offline',()=>controller.clear('offline'));window.addEventListener('online',reload);
  // Departure or logout clears records immediately; account roles are rechecked on refresh.
  window.addEventListener('click',event=>{if(event.target.closest?.('[data-logout],#logoutBtn,#logoutButton,#logoutLink,.logout'))controller.clear('hidden');},true);
  setInterval(()=>{if(auth.currentUser&&document.visibilityState==='visible')reload();},60000);
 }catch{render({state:'unavailable'});}
}
void start();
