import {requireRoles} from "../launch-role-guard.js";
import {studentVolunteeringApi as api} from "./platform-api.js";
const $=id=>document.getElementById(id),admin=document.body.dataset.eventMode==="admin";
let cursor="",selected="",active="available",busy=false;
const el=(tag,value,cls)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=String(value);if(cls)e.className=cls;return e};
const status=(message,error=false)=>{$("event-status").textContent=message;$("event-status").dataset.error=String(error)};
const when=v=>new Intl.DateTimeFormat("en-NG",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"}).format(new Date(v))+" WAT";
const label=s=>String(s||"").replaceAll("_"," ").replace(/^[a-z]/,x=>x.toUpperCase());
const button=(name,fn,primary=false)=>{const b=el("button",name);b.type="button";if(primary)b.dataset.primary="true";b.onclick=()=>run(fn);return b};
function card(title,state){const c=el("article",undefined,"event-card");c.append(el("span",label(state),"event-badge"),el("h3",title));return c}
function info(c,lines){const m=el("div",undefined,"event-meta");for(const line of lines)m.append(el("div",line));c.append(m)}
function actions(c,...buttons){const d=el("div",undefined,"event-actions");d.append(...buttons);c.append(d)}
function empty(target,message){target.replaceChildren(el("p",message,"event-card"))}
async function run(fn){if(busy)return;busy=true;const controls=[...document.querySelectorAll("button")];controls.forEach(b=>b.disabled=true);try{await fn()}catch(e){status(e.message||"Could not complete the request. Try again.",true)}finally{busy=false;controls.forEach(b=>b.disabled=false)}}
async function available(){
 status("Loading available programmes…");const {events,truncated}=await api("discover");const root=$("event-list");root.replaceChildren();
 for(const e of events){const c=card(e.title,"Open");c.append(el("p",e.description));info(c,[e.duty,e.location,e.schoolName||"All approved students",when(e.startsAt)+" – "+when(e.endsAt),"Apply by "+when(e.deadline),e.capacity-e.approvedCount+" available places"]);
 actions(c,button("Volunteer for this programme",async()=>{if(!confirm("Apply for this supervised, non-clinical role? You must follow the organizer’s instructions and safeguarding requirements."))return;const result=await api("apply",{eventId:e.id,acknowledged:true});await tab("mine");status("Application status: "+label(result.status)+".");},true));root.append(c)}
 if(!events.length)empty(root,"No open volunteer opportunities for your account right now.");
 status(truncated?"Showing a limited set of available events. Contact SpeakOut for further opportunities.":"Volunteer opportunities are up to date.");
}
async function mine(){
 status("Loading your applications…");const {applications,truncated}=await api("mine"),root=$("application-list");root.replaceChildren();
 const total=applications.filter(a=>a.status==="completed").reduce((n,a)=>n+a.serviceMinutes,0);
 $("event-hours").replaceChildren(el("strong",(total/60).toLocaleString("en-NG",{maximumFractionDigits:2})+" hours"),el("span",truncated?"Verified service hours in displayed records":"Verified service hours"));
 for(const a of applications){const c=card(a.title,a.status);info(c,[a.duty,when(a.startsAt)+" – "+when(a.endsAt),"Applied "+when(a.submittedAt)]);
 if(a.instructions)c.append(el("h4","Participation instructions"),el("p",a.instructions));
 if(a.status==="pending")actions(c,button("Withdraw application",async()=>{if(!confirm("Withdraw this pending application?"))return;await api("withdraw",{eventId:a.eventId});await mine()}));
 if(a.status==="completed")c.append(el("p","Verified participation: "+a.serviceMinutes+" minutes. Service record confirmed by SpeakOut; not a professional qualification."));
 root.append(c)}
 if(!applications.length)empty(root,"You have not applied to any events yet.");
 status(truncated?"Showing up to 100 application records. Displayed hours may be partial.":"Your service records are up to date.");
}
async function tab(value){active=value;$("event-available").hidden=value!=="available";$("event-mine").hidden=value!=="mine";$("available-tab").setAttribute("aria-pressed",String(value==="available"));$("mine-tab").setAttribute("aria-pressed",String(value==="mine"));await (value==="available"?available():mine())}
const nigeriaDate=value=>new Date(value+":00+01:00").toISOString();
async function adminEvents(append=false){
 status("Loading events…");const result=await api("events",{cursor:append?cursor:""}),root=$("event-list");if(!append)root.replaceChildren();cursor=result.nextCursor||"";$("more-events").hidden=!cursor;
 for(const e of result.events){const c=card(e.title,e.status);info(c,[e.duty,e.location,e.schoolName||"All approved students",when(e.startsAt)+" – "+when(e.endsAt),e.approvedCount+" / "+e.capacity+" approved"]);
 const controls=[button("Review applications",()=>review(e.id,e.title))];
 if(e.status==="draft")controls.unshift(button("Publish event",async()=>{if(!confirm("Publish this reviewed, supervised event for eligible students?"))return;await api("publish",{eventId:e.id});await adminEvents()},true));
 if(e.status==="open")controls.unshift(button("Close applications",async()=>{if(!confirm("Close new applications? Existing applicants retain their status."))return;await api("close",{eventId:e.id});await adminEvents()}));
 actions(c,...controls);root.append(c)}
 if(!root.children.length)empty(root,"No events yet. Create a draft above.");
 status("Events loaded.");
}
async function review(eventId,title){
 selected=eventId;$("event-review").hidden=false;$("review-title").textContent="Applications: "+title;status("Loading applications…");const {applications,truncated}=await api("applications",{eventId}),root=$("application-list");root.replaceChildren();
 const act=async(a,action,extra={})=>{const result=await api(action,{eventId,uid:a.uid,...extra});await review(eventId,title);status("Saved: "+label(result.status)+(result.emailStatus?". Email: "+label(result.emailStatus)+".":""));};
 for(const a of applications){const c=card(a.name,a.status);info(c,[a.duty,"Applied "+when(a.submittedAt),"Email: "+label(a.emailStatus)]);
 if(a.status==="pending")actions(c,button("Approve",async()=>{if(!confirm("Confirm you independently checked age eligibility, guardian consent where required, safe duties and trained supervision for this student."))return;await act(a,"approve",{safeguardingConfirmed:true})},true),button("Reject",async()=>{if(confirm("Reject this application?"))await act(a,"reject")}));
 if(a.status==="approved"){const minutes=el("input");minutes.type="number";minutes.min="1";minutes.step="1";minutes.setAttribute("aria-label","Verified service minutes");const l=el("label","Verified service minutes ");l.append(minutes);c.append(l);actions(c,button("Record participation",async()=>{const value=Number(minutes.value);if(!Number.isInteger(value)||value<1)throw Error("Enter verified service minutes.");if(confirm("Confirm actual attendance and service minutes after the event."))await act(a,"complete",{serviceMinutes:value,participationConfirmed:true})},true));if(a.emailStatus!=="accepted")actions(c,button("Retry approval email",()=>act(a,"retry-email")))}
 if(a.status==="completed")c.append(el("p","Verified service: "+a.serviceMinutes+" minutes."));
 root.append(c)}
 if(!applications.length)empty(root,"No applications for this event.");
 status(truncated?"Showing a maximum of 250 applications. Contact the platform administrator if further records are needed.":"Applications loaded.");
}
requireRoles(admin?["admin","super_admin"]:["student"],async()=>{
 $("event-content").hidden=false;
 $("reload-events").onclick=()=>run(()=>admin?adminEvents():tab(active));
 if(admin){
  $("more-events").onclick=()=>run(()=>adminEvents(true));
  $("event-form").onsubmit=e=>{e.preventDefault();run(async()=>{const fields=Object.fromEntries(new FormData(e.target));for(const k of ["deadline","startsAt","endsAt"])fields[k]=nigeriaDate(fields[k]);fields.capacity=Number(fields.capacity);fields.supervised=e.target.elements.supervised.checked;await api("create",fields);e.target.reset();await adminEvents();status("Event draft saved. Review it before publishing.");})};
  await run(()=>adminEvents());
 }else{
  $("available-tab").onclick=()=>run(()=>tab("available"));$("mine-tab").onclick=()=>run(()=>tab("mine"));
  await run(()=>tab("available"));
 }
});
