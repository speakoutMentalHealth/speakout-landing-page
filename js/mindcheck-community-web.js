/** Public navigation remains functional without scripts; private status only on staging. */
const STAGING_HOSTS=['speakout-portal-staging.web.app','speakout-portal-staging.firebaseapp.com'];
const STATUS_URL='https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/mindcheck/community-status';
export function isMindCheckStage(host){return STAGING_HOSTS.includes(host);}
export function parseMindCheckStatus(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.schemaVersion!==1||typeof raw.eligible!=='boolean'||typeof raw.consentApproved!=='boolean'||(!raw.eligible&&raw.consentApproved))throw Error('Unexpected MindCheck status.');
 return {eligible:raw.eligible,consentApproved:raw.consentApproved};
}
export async function requestMindCheckStatus(user,request=fetch,signal){
 if(!user)throw Error('Sign in with your SpeakOut account.');
 const token=await user.getIdToken();
 if(!token||/[\r\n]/.test(token))throw Error('Sign in again.');
 const response=await request(STATUS_URL,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',cache:'no-store',credentials:'omit',redirect:'error',signal});
 if(!response.ok)throw Error(response.status===401?'Sign in again.':response.status===403?'An approved SpeakOut account is required.':response.status===404?'The staging status service is not available.':'MindCheck status could not be verified. Try again later.');
 return parseMindCheckStatus(await response.json());
}
async function setup(){
 if(!isMindCheckStage(location.hostname))return;
 const panel=document.getElementById('mc-pilot'),status=document.getElementById('mc-pilot-result'),check=document.getElementById('mc-check-status'),clear=document.getElementById('mc-clear-status'),signIn=document.getElementById('mc-signin');
 if(!panel||!status||!check||!clear||!signIn)return;
 panel.hidden=false;
 let generation=0,controller=null,timer=null,unsubscribe=null,auth=null;
 function reset(){
  generation++;controller?.abort();controller=null;
  if(timer!==null)clearTimeout(timer);timer=null;
  status.textContent='';status.hidden=true;clear.hidden=true;signIn.hidden=true;
  check.disabled=false;check.textContent='Check my pilot status';
 }
 function render(message,canSignIn=false){status.textContent=message;status.hidden=false;clear.hidden=false;signIn.hidden=!canSignIn;}
 async function read(){
  reset();const attempt=++generation,requestController=new AbortController();controller=requestController;
  check.disabled=true;check.textContent='Checking…';
  const abortTimer=setTimeout(()=>requestController.abort(),15000);
  try{
   // Read status only after explicit action; reuse the shared browser account session.
   if(!auth){
    const [config,firebase]=await Promise.all([import('../firebase-config.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js')]);
    if(attempt!==generation||document.visibilityState!=='visible')return;
    const candidate=config.auth;await candidate.authStateReady();
    if(attempt!==generation||document.visibilityState!=='visible')return;
    auth=candidate;let knownUid=auth.currentUser?.uid||null;
    unsubscribe=firebase.onAuthStateChanged(auth,user=>{const uid=user?.uid||null;if(uid!==knownUid){knownUid=uid;reset();}},()=>reset());
   }
   if(attempt!==generation||document.visibilityState!=='visible')return;
   const user=auth.currentUser;
   if(!user){render('Sign in with your approved SpeakOut account to check the staging pilot.',true);return;}
   const value=await requestMindCheckStatus(user,fetch,requestController.signal);
   if(attempt!==generation||document.visibilityState!=='visible'||auth.currentUser?.uid!==user.uid)return;
   render(value.eligible?(value.consentApproved?'Reviewed adult pilot approval and a prior AI-use consent record found. MindCheck still checks current access.':'Reviewed adult pilot approval found. Review the AI-use notice in MindCheck.'):'No active reviewed adult pilot approval found. Contact SpeakOut for a review if appropriate.');
   timer=setTimeout(()=>{if(attempt===generation){reset();render('Status expired. Check again when needed.');}},60000);
  }catch(error){if(attempt===generation&&document.visibilityState==='visible')render(error instanceof Error&&/^(Sign in again\.|An approved SpeakOut account is required\.|The staging status service is not available\.|MindCheck status could not be verified\. Try again later\.)$/.test(error.message)?error.message:'MindCheck status could not be verified. Check your connection and try again.');}
  finally{clearTimeout(abortTimer);if(attempt===generation){controller=null;check.disabled=false;check.textContent='Check my pilot status';}}
 }
 check.addEventListener('click',()=>void read());clear.addEventListener('click',reset);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')reset();});
 window.addEventListener('pagehide',()=>{reset();unsubscribe?.();unsubscribe=null;auth=null;});
 window.addEventListener('pageshow',reset);window.addEventListener('offline',reset);
 for(const link of document.querySelectorAll('a[href]'))link.addEventListener('click',reset);
}
if(typeof document!=='undefined'&&typeof location!=='undefined')void setup();
