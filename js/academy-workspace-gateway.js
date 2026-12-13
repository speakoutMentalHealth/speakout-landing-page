import {auth} from "./firebase-config.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import {PLATFORM_API_BASE} from "./platform-config.js";
import {isAcademyWorkspaceRoute,academyWorkspaceSignIn} from "./academy-workspace-policy.js";
const path=location.pathname,status=document.getElementById("academy-access-status");
let generation=0;
const tell=message=>{status.textContent=message;};
document.getElementById("academy-sign-in").href=academyWorkspaceSignIn(path+location.search);
document.getElementById("academy-join").href=academyWorkspaceSignIn(path+location.search,true);
if(!isAcademyWorkspaceRoute(path)){
 tell("This learning workspace is unavailable.");
}else{
 onAuthStateChanged(auth,async user=>{
  const attempt=++generation;
  if(!user){tell("Sign in with an approved learning account to continue.");return;}
  if(!PLATFORM_API_BASE){tell("The secure learning workspace is unavailable on this host. Use the official SpeakOut website.");return;}
  try{
   const token=await user.getIdToken();
   const response=await fetch(PLATFORM_API_BASE+"/v1/academy-workspace/page",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({path}),cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(20000)});
   if(attempt!==generation||auth.currentUser?.uid!==user.uid)return;
   if(response.status===401||response.status===403){tell("Access is restricted to approved learning accounts. If your registration is pending, wait for approval or contact SpeakOut.");return;}
   if(!response.ok){tell("We could not verify access. Please try again later.");return;}
   const data=await response.json();
   if(attempt!==generation||auth.currentUser?.uid!==user.uid)return;
   if(data.path!==path||typeof data.html!=="string"||!/^<!doctype html>/i.test(data.html)||data.html.length>500000){tell("The secure workspace response was invalid.");return;}
   // Only an allowlisted repository-owned template from the authenticated official Worker.
   const uid=user.uid;
   document.open();document.write(data.html);document.close();
   const lock=()=>{document.documentElement.style.visibility="hidden";};
   window.addEventListener("pagehide",lock);
   window.addEventListener("pageshow",event=>{if(event.persisted){lock();location.reload();}});
   onAuthStateChanged(auth,current=>{if(current?.uid!==uid){lock();location.reload();}},()=>{lock();location.reload();});
  }catch{if(attempt===generation)tell("We could not verify access. Please check your connection and try again.");}
 },()=>tell("Account verification is unavailable. The workspace remains locked."));
}
