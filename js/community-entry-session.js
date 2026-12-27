// Verify the existing Firebase session and current approval; never infer
// identity from local/session storage or from a previous account's profile.
import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { doc, getDocFromServer } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { isApprovedProfile } from "./profile-approval.js";

export function observeApprovedSession(render) {
  let generation=0, disposed=false;
  const refresh=async user=>{
    const attempt=++generation;
    render(false);
    if(!user || navigator.onLine===false || disposed) return;
    try {
      const snap=await getDocFromServer(doc(db,"users",user.uid));
      if(!disposed && attempt===generation && auth.currentUser?.uid===user.uid &&
          snap.exists() && snap.id===user.uid && !snap.metadata.fromCache && !snap.metadata.hasPendingWrites &&
          isApprovedProfile(snap.data())) render(true);
    } catch { /* Stay on the secure sign-in route; previews still work. */ }
  };
  const stop=onAuthStateChanged(auth,refresh,()=>{generation++;render(false);});
  const clear=()=>{generation++;render(false);};
  const resume=()=>refresh(auth.currentUser);
  window.addEventListener("offline",clear);
  window.addEventListener("online",resume);
  window.addEventListener("pagehide",clear);
  window.addEventListener("pageshow",resume);
  return ()=>{disposed=true;clear();stop();window.removeEventListener("offline",clear);window.removeEventListener("online",resume);window.removeEventListener("pagehide",clear);window.removeEventListener("pageshow",resume);};
}
