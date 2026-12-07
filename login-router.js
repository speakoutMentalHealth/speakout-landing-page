// login-router.js
import { db } from "./firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";

export async function routeUserAfterLogin(user){
  if(!user){
    window.location.href = "login.html";
    return;
  }

  const userRef = doc(db, "users", user.uid);
  const userSnap = await getDoc(userRef);

  if(!userSnap.exists()){
    window.location.href = "pending-approval.html";
    return;
  }

  const profile = userSnap.data();
  const role = profile.role || "student";
  const status = profile.status || "pending";

  if(status !== "approved"){
    window.location.href = "pending-approval.html";
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const next = params.get("next");

  if(next){
    // Legacy return links must not send a restored authenticated session to
    // another origin, a script URL, an admin page or another login gateway.
    try {
      const target=new URL(next,window.location.href);
      const page=target.pathname.split("/").pop();
      if(target.origin===window.location.origin && /^https?:$/.test(target.protocol) &&
         !target.username && !target.password &&
         !/^(?:admin(?:-|\.)|auth\.html$|login\.html$|register\.html$)/i.test(page) &&
         /\.html$/i.test(page)){
        window.location.href=target.href;
        return;
      }
    }catch{}
  }

  if(role === "admin" || role === "super_admin"){
    window.location.href = "admin-dashboard.html";
    return;
  }

  if(role === "school" || role === "school_admin"){
    window.location.href = "school-dashboard.html";
    return;
  }

  if(role === "teacher"){
    window.location.href = "teacher-dashboard.html";
    return;
  }

  if(role === "ambassador"){
    window.location.href = "ambassador-dashboard.html";
    return;
  }

  if(role === "parent"){
    window.location.href = "parent-dashboard.html";
    return;
  }

  if(role === "volunteer"){window.location.href="volunteer-dashboard.html";return;}
  if(role === "contributor"){window.location.href="contributor.html";return;}
  window.location.href = "student-dashboard.html";
}
