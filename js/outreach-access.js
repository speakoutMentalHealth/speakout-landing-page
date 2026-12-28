import {app} from './firebase-config.js'
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-app.js'
import {initializeAuth,browserPopupRedirectResolver,inMemoryPersistence,GoogleAuthProvider,signInWithPopup,signOut} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js'
const target='https://mindcheck-outreach.speakout-platform-api.workers.dev'
const btn=document.querySelector('#approve'),status=document.querySelector('#status')
const from=window.opener
if(!from||window.top!==window||location.origin!=='https://speakoutmentalhealth.org'||app.options.projectId!=='speaakout-portal'){
 status.textContent='Start from Administrator sign-in in the organisation workspace.'
}else{
 const auth=initializeAuth(initializeApp(app.options,'outreach-session'),{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver})
 const provider=new GoogleAuthProvider()
 provider.setCustomParameters({prompt:'select_account',login_hint:'speaaakout@gmail.com'})
 status.textContent='Only the designated administrator can authorise partners.'
 btn.disabled=false
 btn.onclick=async()=>{
  btn.disabled=true
  try{
   const result=await signInWithPopup(auth,provider)
   if(result.user.emailVerified!==true || result.user.email?.toLowerCase()!=='speaaakout@gmail.com' || result.providerId!=='google.com' || from.closed){
    status.textContent='This Google account is not the designated SpeakOut administrator.'
    return
   }
   const token=await result.user.getIdToken()
   from.postMessage({type:'speakout-outreach-auth',token},target)
   status.textContent='Return to Outreach to check your access.'
   window.close()
  }catch{status.textContent='Sign-in did not finish. Please choose your verified account and allow the sign-in window.'}
  finally{await signOut(auth).catch(()=>{});btn.disabled=false}
 }
}
