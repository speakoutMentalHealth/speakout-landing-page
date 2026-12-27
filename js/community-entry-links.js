// Static links always lead to the existing auth gateway. A confirmed approved
// session opens the exact destination, without another sign-in prompt.
import { communityEntry, communitySignIn, offlineSchoolEntry } from "./community-entry-policy.js";
const links = [...document.querySelectorAll("a[data-community-entry]")].filter(link=>communityEntry(link.dataset.communityEntry));
let approved=false;
function render(value){
  approved=Boolean(value);
  for(const link of links){
    const id=link.dataset.communityEntry;
    // The previously authorized, downloaded public classroom is still usable
    // offline. This is not authentication and never unlocks member data.
    const offline=navigator.onLine===false&&offlineSchoolEntry(id);
    link.setAttribute("href",approved||offline?communityEntry(id).path:communitySignIn(id));
    link.dataset.entrySession=approved?"approved":offline?"offline-public":"gateway";
  }
  const notice=document.querySelector("[data-entry-offline]");
  if(notice)notice.hidden=navigator.onLine!==false;
}
if(links.length){
  render(false);
  window.addEventListener("offline",()=>render(false));
  window.addEventListener("online",()=>render(false));
  window.addEventListener("pagehide",()=>render(false));
  import("./community-entry-session.js").then(module=>module.observeApprovedSession(render)).catch(()=>{});
}
