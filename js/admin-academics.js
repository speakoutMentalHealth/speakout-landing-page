import {mountAttendance} from "./school-attendance-ui.js";
import {mountAcademicRecords} from "./school-records-ui.js";
/* Single central inbox. All authorization and progression decisions are server-side. */
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,action,cls="aa-button")=>{const b=el("button",text,cls);b.type="button";b.addEventListener("click",action);return b;};
const labelGrade=g=>typeof g==="string"?g.replace(/^(nursery|primary|jss|ss)-/,(_,x)=>(x.length<=3?x.toUpperCase():x[0].toUpperCase()+x.slice(1))+" "):"Unassigned";
const readable=s=>String(s||"Not available").replaceAll("-"," ");
const pending=a=>["requested","placement-review"].includes(a.status);
const link=(text,href)=>{const a=el("a",text,"aa-link");a.href=href;return a;};
export function mountAdminAcademics({root,user,profile,isCurrent,request,listAccounts,approveAccount,auth,observeAuth}){
 if(!root||profile?.status!=="approved"||profile.role!=="super_admin"||profile.supportMode||!user?.uid||!isCurrent())return ()=>{};
 const $=id=>root.querySelector("#"+id),content=$("aa-content"),status=$("aa-status"),nav=document.getElementById("academic-admissions-nav"),tabs=[...root.querySelectorAll("[data-academic-tab]")];
 let active=true,epoch=0,busy=false,tab="placements",cursor="",previous=[];
 const authorized=()=>active&&isCurrent()&&navigator.onLine!==false&&document.visibilityState==="visible";
 const api=(action,data={})=>request("/v1/community-progression/"+action,data);
 function wipe(message){epoch++;busy=false;cursor="";previous=[];content.replaceChildren();status.textContent=message;root.setAttribute("aria-busy","false");}
 function valid(e){return authorized()&&e===epoch;}
 function state(message){status.textContent=message;}
 function heading(h,sub){const row=el("div",undefined,"aa-section-title");row.append(el("h3",h),el("p",sub));content.append(row);}
 async function execute(action,ok,refresh=true){
  if(busy||!authorized())return;
  const e=epoch;busy=true;root.setAttribute("aria-busy","true");
  for(const control of content.querySelectorAll("button,input,select"))control.disabled=true;
  state("Saving securely…");
  try{
   await action();if(!valid(e))return;
   busy=false;if(refresh){const loaded=await load(true);if(valid(e+1))state(loaded?ok:ok+" Refresh records to see the latest queue.");}else state(ok);
  }catch(err){if(valid(e)){state(err?.message||"Unable to confirm the change. Refresh before retrying.");for(const control of content.querySelectorAll("button,input,select"))control.disabled=false;}}
  finally{if(valid(e)){busy=false;root.setAttribute("aria-busy","false");}}
 }
 function pagination(next){
  const bar=el("div",undefined,"aa-pager");
  if(previous.length)bar.append(button("Previous page",()=>{if(!busy){cursor=previous.pop();void load();}}));
  if(next)bar.append(button("Next page",()=>{if(!busy){previous.push(cursor);cursor=next;void load();}}));
  if(bar.childNodes.length)content.append(bar);
 }
 function nameCard(name,sub,badge){
  const card=el("article",undefined,"aa-card"),head=el("div",undefined,"aa-card-head"),identity=el("div");
  identity.append(el("h4",name),el("p",sub));head.append(identity,el("span",badge,"aa-badge"));card.append(head);return card;
 }
 function placement(a){
  const grade=labelGrade(a.grade),card=nameCard(a.studentName||"Learner "+a.studentId.slice(0,8),grade+" · "+readable(a.mode),pending(a)?"Awaiting approval":a.status==="admitted"?"Admitted":readable(a.status));
  const details=el("details");details.append(el("summary","Account reference"),el("p",a.studentId));card.append(details);
  if(!pending(a)){if(a.status==="admitted")card.append(el("p","Class fixed. Reviewed curriculum and verified assessment release are separate.","aa-note"));return card;}
  if(a.accountApproved===false){card.append(el("p","Account must be approved before class admission.","aa-note"));return card;}
  if(!a.requestId){card.append(el("p","Refresh after the updated admission service is available.","aa-note"));return card;}
  const form=el("form",undefined,"aa-form"),field=el("label","Safeguarding confirmation"),select=el("select"),placeholder=el("option","Choose verified eligibility");placeholder.value="";select.append(placeholder);select.required=true;
  const options=a.ageBand==="minor"?[["guardian-consent","Guardian consent verified"]]:a.ageBand==="adult"?[["adult-verified","Learner is 18 or older (verified)"]]:[["adult-verified","Learner is 18 or older (verified)"],["guardian-consent","Guardian consent verified"]];
  for(const [value,name] of options){const opt=el("option",name);opt.value=value;select.append(opt);}
  field.append(select);const refLabel=el("label","Consent record reference (no personal details)"),ref=el("input");ref.type="text";ref.maxLength=128;ref.pattern="[A-Za-z0-9_\\-]{1,128}";refLabel.hidden=true;refLabel.append(ref);
  select.addEventListener("change",()=>{refLabel.hidden=select.value!=="guardian-consent";ref.required=!refLabel.hidden;});
  const submit=el("button","Approve "+grade,"aa-button aa-primary");submit.type="submit";
  form.append(field,refLabel,el("p","Confirm actual age or guardian consent before approval. Grade is the learner’s choice.","aa-note"),submit);
  form.addEventListener("submit",e=>{e.preventDefault();void execute(()=>api("admission-approve",{studentId:a.studentId,requestId:a.requestId,safeguard:select.value,consentRef:select.value==="guardian-consent"?ref.value.trim():""}),grade+" admission approved. No future class was unlocked.");});
  card.append(form,button("Close request",()=>{if(confirm("Close this placement request without admitting the learner?"))void execute(()=>api("admission-review",{studentId:a.studentId,decision:"closed",requestId:a.requestId}),"Request closed.");},"aa-button aa-quiet"));return card;
 }
 function recordView(record,studentId,e){
  const app=record.application,academic=record.academic;
  const card=nameCard(app?labelGrade(app.grade):"No starting class",academic?"Term "+academic.term+" · "+academic.version:"Verified academic record",app?readable(app.status):"Not admitted");
  if(academic){for(const [key,v] of [["Lessons",academic.lessons],["Assignments",academic.assignments]]){const line=el("p",key+": "+v.verified+" of "+v.total+" verified");const progress=el("progress");progress.max=Math.max(1,v.total);progress.value=v.verified;progress.setAttribute("aria-label",key+" verified");card.append(line,progress);}card.append(el("p","Evidence: "+readable(academic.evidenceStatus)+" · Review: "+readable(academic.reviewStatus)));}
  else card.append(el("p","No verified learning record yet. Admission does not create passing grades, assessment credit or promotion.","aa-note"));
  if(record.classes?.length){const grid=el("div",undefined,"aa-class-grid");for(const c of record.classes){const item=el("div",undefined,"aa-class aa-"+c.state);item.append(el("strong",labelGrade(c.grade)),el("small",c.state==="revision-pending"?"Revision pending":c.state==="admitted"?"Admitted":readable(c.state)));grid.append(item);}card.append(grid);}
  if(academic?.academicMode==="independent-automation-v1")card.append(el("p","Independent server-marked results are separate from institutional reports and completion statements."));
  if(record.officialProgressionAvailable&&academic&&academic.academicMode!=="independent-automation-v1"){
   const grades=[...Array.from({length:3},(_,i)=>"nursery-"+(i+1)),...Array.from({length:6},(_,i)=>"primary-"+(i+1)),...Array.from({length:3},(_,i)=>"jss-"+(i+1)),...Array.from({length:3},(_,i)=>"ss-"+(i+1))];
   const first=grades.indexOf(academic.initialGrade),last=grades.indexOf(academic.grade);
   if(first>=0&&last>=first){mountAcademicRecords(card,{request:api,studentId,grades:grades.slice(first,last+1),currentGrade:academic.grade,isCurrent:()=>valid(e)});mountAttendance(card,{request:api,studentId,grade:academic.grade,term:academic.term,isCurrent:()=>valid(e)});}
  }
  return card;
 }
 async function load(preserveMessage=false){
  if(!authorized()){wipe("Reconnect to your approved administrator account.");return;}
  const e=++epoch;busy=true;root.setAttribute("aria-busy","true");content.replaceChildren();if(!preserveMessage)state("Loading current records…");
  try{
   if(tab==="placements"){
    const page=await api("school-queue",{cursor});if(!valid(e))return;
    heading("Class placement","Directly admit an approved learner to their chosen starting class.");
    if(!page.items?.length)content.append(el("p","No class requests on this page.","aa-empty"));
    const cards=el("div",undefined,"aa-list");for(const a of [...(page.items||[])].sort((a,b)=>Number(pending(b))-Number(pending(a))))cards.append(placement(a));content.append(cards);pagination(page.nextCursor);
    state((page.items||[]).filter(pending).length+" requests awaiting approval on this page.");
   }else if(tab==="accounts"){
    const page=await listAccounts(cursor);if(!valid(e))return;
    heading("Student accounts","Approve independent student accounts without granting forum or academic access. Institution-specific reviews stay in Schools.");
    const cards=el("div",undefined,"aa-list");
    for(const a of page.items){const card=nameCard(a.fullName||a.displayName||a.name||"Student "+a.id.slice(0,8),a.email||"Student account","Pending");if(a.schoolVerificationStatus==="pending"||a.schoolId&&a.schoolVerificationStatus!=="verified")card.append(link("Review school affiliation","admin-users.html"));else card.append(button("Approve student account",()=>void execute(()=>approveAccount(a.id),"Student account approved. They can now request a starting class."),"aa-button aa-primary"));cards.append(card);}
    if(!page.items.length)cards.append(el("p","No pending student accounts on this page.","aa-empty"));content.append(cards);pagination(page.nextCursor);state(page.items.length+" pending student accounts on this page.");
   }else{
    heading("Academic progression","Review learner status, verified completion, attendance and class access. Promotion requires verified evidence and assessment results.");
    content.append(link("Curriculum & wellbeing review","structured-school.html?account=1"));
    const form=el("form",undefined,"aa-form"),label=el("label","Learner account reference"),input=el("input"),submit=el("button","Find learner","aa-button aa-primary"),output=el("div");input.required=true;input.maxLength=128;label.append(input);submit.type="submit";form.append(label,submit);content.append(form,output,link("Curriculum coverage and review tools","structured-school.html?account=1#ss-account"));
    form.addEventListener("submit",async ev=>{ev.preventDefault();if(!authorized()||busy)return;busy=true;submit.disabled=true;output.replaceChildren();state("Retrieving verified record…");try{const studentId=input.value.trim(),record=await api("school-record",{studentId});if(valid(e)){output.replaceChildren(recordView(record,studentId,e));state("Current record retrieved.");}}catch(err){if(valid(e))state(err?.message||"Record unavailable.");}finally{if(valid(e)){submit.disabled=false;busy=false;}}});state("Enter a learner reference from a placement record.");
   }
   return true;
  }catch(err){if(valid(e)){state(err?.message||"Could not load the academic workspace.");content.replaceChildren(button("Retry",()=>void load()));}}
  finally{if(valid(e)){busy=false;root.setAttribute("aria-busy","false");}}
 }
 function selectTab(t){if(busy)return;tab=t;cursor="";previous=[];for(const b of tabs)b.setAttribute("aria-pressed",String(b.dataset.academicTab===tab));void load();}
 const handlers=tabs.map(b=>{const fn=()=>selectTab(b.dataset.academicTab);b.addEventListener("click",fn);return [b,fn];});
 const refresh=()=>{if(!busy)void load();},visibility=()=>document.visibilityState==="visible"?refresh():wipe("Private records cleared while this page is hidden."),offline=()=>wipe("Private records cleared. Reconnect to resume."),hide=()=>wipe("Private records cleared.");
 $("aa-refresh").addEventListener("click",refresh);document.addEventListener("visibilitychange",visibility);window.addEventListener("online",refresh);window.addEventListener("offline",offline);window.addEventListener("pagehide",hide);
 root.hidden=false;if(nav)nav.hidden=false;void load();
 // The shared role gate owns authorization. This listener only clears private
 // rendered records on session changes; it never grants access or routes users.
 const unsubscribe=typeof observeAuth==="function"?observeAuth(auth,account=>{if(account?.uid!==user.uid){wipe("Session changed. Private records cleared.");root.hidden=true;if(nav)nav.hidden=true;}}):()=>{};
 return ()=>{active=false;unsubscribe();wipe("");root.hidden=true;if(nav)nav.hidden=true;handlers.forEach(([b,fn])=>b.removeEventListener("click",fn));$("aa-refresh").removeEventListener("click",refresh);document.removeEventListener("visibilitychange",visibility);window.removeEventListener("online",refresh);window.removeEventListener("offline",offline);window.removeEventListener("pagehide",hide);};
}
