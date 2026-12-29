// Approval queue UI: only operational totals and links, never actual submissions.
// Worker independently verifies current central super-admin role for every request.
const ALLOWED_ROUTES=new Set([
 "admin-users.html","admin-schools.html","admin-contributors.html","admin-payments.html",
 "admin-book-submissions.html","admin-content-review.html","admin-external-certificates.html",
 "admin-credentials.html","admin-volunteers.html","admin-student-volunteering.html",
 "programme-weekly-reports.html","admin-forum-review.html","admin-on-the-move.html",
 "admin-tv-curator.html","admin-kiddies-tv.html"
]);
const ENDPOINT="/v1/admin/approval-alerts/";
const REFRESH_MS=30*60*1000;
const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const formatTime=value=>{
 const date=new Date(value||"");
 return Number.isFinite(date.getTime())?new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(date):"Unavailable";
};

export function mountApprovalAlerts({root,user,profile,request,isCurrent}){
 const $=id=>root.querySelector("#"+id);
 const nav=document.getElementById("approval-alerts-nav");
 if(!user?.uid||profile?.role!=="super_admin"||profile.status!=="approved"||profile.supportMode||!isCurrent()){
  root.hidden=true;if(nav)nav.hidden=true;return ()=>{};
 }
 const status=$("approval-alerts-status"),summary=$("approval-alerts-total"),items=$("approval-alerts-items"),
  other=$("approval-alerts-other"),otherList=$("approval-alerts-other-list"),
  refresh=$("approval-alerts-refresh"),email=$("approval-alerts-email-status"),toggle=$("approval-alerts-email-toggle"),
  change=$("approval-alerts-preference-result");
 let active=true,busy=false,preference=null,lastCheck=0;
 root.hidden=false;if(nav)nav.hidden=false;
 function authorized(){return active&&isCurrent();}
 function erase(){
  summary.textContent="—";items.replaceChildren();otherList.replaceChildren();other.hidden=true;
  email.textContent="Email settings unavailable.";toggle.hidden=true;toggle.disabled=true;preference=null;
 }
 function renderEntry(q){
  if(typeof q?.label!=="string"||!ALLOWED_ROUTES.has(q.href))throw Error("Invalid review queue.");
  const count=q.count===null?"Unavailable":
   Number.isSafeInteger(q.count)&&q.count>=0?String(q.count)+(q.atLeast?"+":""):"Unavailable";
  const li=node("li"),title=node("a",q.label),badge=node("span",count);
  title.href=q.href;title.className="approval-alert-link";
  badge.className="approval-alert-count";badge.setAttribute("aria-label",q.count===null?"Count unavailable":count+" waiting for review");
  li.append(title,badge);return li;
 }
 function renderPreference(p){
  preference=p;
  toggle.hidden=false;
  toggle.disabled=busy||(!p.enabled&&(!p.emailAvailable||!p.emailEligible));
  toggle.textContent=p.enabled?"Turn off email alerts":"Enable email alerts";
  if(!p.emailAvailable){
   email.textContent="Email delivery is not active for this deployment. The in-app review inbox is available.";
   if(p.enabled)email.textContent+=" Your saved preference can be turned off.";
   return;
  }
  if(!p.emailEligible&&!p.enabled){email.textContent="Verify the email used to sign in and ensure it matches your administrator profile before enabling delivery.";return;}
  if(!p.enabled){email.textContent="Email alerts are off. Opt in to a generic digest sent only to your verified sign-in email. The system checks hourly, sends at most one regular digest per six hours, and reminds daily for outstanding reviews.";return;}
  const detail=p.deliveryStatus==="accepted"&&p.lastAcceptedAt?" Last message accepted by the email provider: "+formatTime(p.lastAcceptedAt)+".":
   ["unknown","failed","review_required"].includes(p.deliveryStatus)?" A previous delivery could not be confirmed; check the queue here.":"";
  email.textContent="Email alerts enabled until "+formatTime(p.expiresAt)+". Generic review reminders only; the email does not approve anything."+detail;
 }
 function render(result){
  if(!Array.isArray(result?.queues)||typeof result?.preference!=="object")throw Error("Invalid approval summary.");
  items.replaceChildren();otherList.replaceChildren();
  const actionable=result.queues.filter(q=>q.count===null||q.count>0);
  const quiet=result.queues.filter(q=>q.count===0);
  for(const q of actionable)items.append(renderEntry(q));
  for(const q of quiet)otherList.append(renderEntry(q));
  other.hidden=quiet.length===0;
  if(!actionable.length)items.append(node("li","No pending items in the monitored central queues."));
  const partial=result.incomplete||result.capped;
  summary.textContent=result.checkedAt&&Number.isSafeInteger(result.lowerBound)&&result.lowerBound>=0?
   String(result.lowerBound)+(partial?"+":""):"—";
  status.textContent=(result.incomplete?"Some review queues are temporarily unavailable. The total is only a lower bound. ":
   result.capped?"Large queues show a minimum count and may contain more items. ":"")+
   (result.refreshInProgress?"Another session is checking the queues. ":result.cached?"Saved summary. ":"")+
   "Last checked "+formatTime(result.checkedAt)+"."+(result.nextCheckAt?" Next full check available "+formatTime(result.nextCheckAt)+".":"");
  renderPreference(result.preference);
 }
 async function getSummary(){
  if(!authorized()){stop();return;}
  if(busy)return;
  lastCheck=Date.now();busy=true;refresh.disabled=true;toggle.disabled=true;root.setAttribute("aria-busy","true");
  status.textContent="Checking central review queues…";
  try{
   const result=await request(ENDPOINT+"summary",{});
   if(!authorized()){stop();return;}
   render(result);lastCheck=Date.now();
  }catch(error){
   if(!authorized()){stop();return;}
   erase();
   status.textContent=error?.status===403?"Central super-admin access is no longer verified.":"Unable to check pending reviews. Refresh to try again.";
   // Do not retain approval counts after an authorization or network failure.
  }finally{
   busy=false;root.removeAttribute("aria-busy");
   if(authorized()){
    refresh.disabled=false;
    if(preference)renderPreference(preference);
   }
  }
 }
 async function setEmail(){
  if(!authorized()){stop();return;}
  if(busy||!preference||(!preference.enabled&&(!preference.emailAvailable||!preference.emailEligible)))return;
  const enabled=!preference.enabled;
  busy=true;refresh.disabled=true;toggle.disabled=true;change.textContent="Saving your email preference…";
  try{
   const p=await request(ENDPOINT+"preference",{enabled});
   if(!authorized()){stop();return;}
   renderPreference(p);
   change.textContent=p.enabled?"Email preference enabled. The scheduled service will check the queue; no immediate delivery is implied.":"Email alerts turned off.";
  }catch{
   if(!authorized()){stop();return;}
   preference=null;toggle.disabled=true;toggle.hidden=true;
   email.textContent="Email preference could not be confirmed. Refresh to verify the current setting before changing it again.";
   change.textContent="Setting not confirmed.";
  }finally{
   busy=false;if(authorized()){refresh.disabled=false;if(preference)renderPreference(preference);}
  }
 }
 function checkVisible(){
  if(!authorized()){stop();return;}
  if(document.visibilityState==="visible"&&Date.now()-lastCheck>=REFRESH_MS)getSummary();
 }
 function stop(){
  if(!active)return;
  active=false;clearInterval(timer);document.removeEventListener("visibilitychange",checkVisible);
  window.removeEventListener("pagehide",onPageHide);window.removeEventListener("pageshow",checkVisible);
  refresh.removeEventListener("click",getSummary);toggle.removeEventListener("click",setEmail);
  erase();root.hidden=true;if(nav)nav.hidden=true;
 }
 function onPageHide(event){if(!event.persisted)stop();}
 refresh.addEventListener("click",getSummary);toggle.addEventListener("click",setEmail);
 document.addEventListener("visibilitychange",checkVisible);window.addEventListener("pagehide",onPageHide);window.addEventListener("pageshow",checkVisible);
 const timer=setInterval(checkVisible,REFRESH_MS);
 getSummary();
 return stop;
}
