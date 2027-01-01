import {SCHOOL_GRADES as grades,schoolGradeLabel as title,schoolGradeFromSearch} from "./digital-school-intent.js";
import {passportAPI} from "./community-passport-model.js";
const $=id=>document.getElementById(id),workspace=$("ss-workspace"),status=$("ss-status"),panel=$("ss-account"),entry=$("ss-enter"),refreshButton=$("ss-refresh"),login=$("ss-login");
const endpoint=passportAPI(location.hostname)?.replace("/v1/learning/dashboard","/v1/community-progression/");
const statusLabel=s=>String(s||"not submitted").replaceAll("-"," ");
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const button=(label,run,primary=false)=>{const el=node("button",label,primary?"ss-primary":"ss-secondary");el.type="button";el.addEventListener("click",()=>void work(run,el));return el;};
const link=(label,href)=>{const el=node("a",label,"ss-secondary");el.href=href;return el;};
const add=(host,...children)=>host.append(...children);
let auth=null,profile=null,user=null,generation=0,started=false,busy=false;
const active=(g,uid)=>g===generation&&user?.uid===uid&&auth?.currentUser?.uid===uid&&navigator.onLine!==false&&document.visibilityState==="visible";
const clear=message=>{delete document.body.dataset.schoolAccount;generation++;profile=null;workspace.replaceChildren();refreshButton.hidden=true;status.textContent=message;login.hidden=true;};
async function api(action,payload={}){
 const owner=user,g=generation;if(!owner||!endpoint||!active(g,owner.uid))throw Error("Reconnect to your approved account.");
 const token=await owner.getIdToken();if(!active(g,owner.uid))throw Error("Account changed.");
 const r=await fetch(endpoint+action,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify(payload),credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
 if(!active(g,owner.uid))throw Error("Account changed.");
 const data=await r.json().catch(()=>null);
 if(!active(g,owner.uid))throw Error("Account changed.");
 if(!r.ok)throw Error(data?.error||"School service unavailable. No change confirmed.");
 if(!data)throw Error("Unexpected school response.");
 return data;
}
async function work(run,control){
 if(busy)return;const g=generation,uid=user?.uid;busy=true;if(control)control.disabled=true;
 try{await run();}catch(e){if(g===generation&&user?.uid===uid)status.textContent=e.message||"Unable to confirm. Refresh before retrying.";}finally{busy=false;if(control?.isConnected)control.disabled=false;}
}
function labeled(form,label,name,type="text",options=null,value=""){
 const box=node("label",label),input=node(options?"select":type==="textarea"?"textarea":"input");input.name=name;
 if(options)for(const x of options){const option=node("option",Array.isArray(x)?x[1]:x);option.value=Array.isArray(x)?x[0]:x;input.append(option);}
 else if(type!=="textarea")input.type=type;
 input.required=true;input.value=value||input.value;box.append(input);form.append(box);return input;
}
function form(host,heading,description,fields,submitLabel,submit){
 const f=node("form",undefined,"ss-form");f.append(node("h3",heading),node("p",description,"ss-note"));
 for(const a of fields)labeled(f,...a);
 const submitButton=node("button",submitLabel,"ss-primary");submitButton.type="submit";f.append(submitButton);
 f.addEventListener("submit",e=>{e.preventDefault();const data=Object.fromEntries(new FormData(f));void work(()=>submit(data),submitButton);});
 host.append(f);return f;
}
function cardSummary(target,data){
 if(!data){target.append(node("p","No verified structured-school enrolment is available for this account.","ss-muted"));return;}
 target.append(node("h3",title(data.grade)+" · Term "+data.term,"ss-current-grade"),node("p","Curriculum version: "+data.version+(data.graduated?" · Journey completed":"")));
 const grid=node("div",undefined,"ss-grid");
 for(const [label,count] of [["Lessons",data.lessons],["Assignments",data.assignments]]){
  const box=node("article",undefined,"ss-card"),p=node("progress");p.max=Math.max(1,count.total);p.value=count.verified;p.setAttribute("aria-label",label+" verified");
  add(box,node("h3",label),node("p",count.verified+" of "+count.total+" verified"),p,node("p",data.academicMode==="independent-automation-v1"?"Server-marked checkpoint credit":count.reported+" learner-reported","ss-note"));grid.append(box);
 }
 const timeline=node("div",undefined,"ss-term-track");
 for(let i=1;i<=3;i++){const term=node("div",undefined,"ss-term");term.dataset.state=i<data.term?"completed":i===data.term?"current":"locked";term.append(node("strong","Term "+i),node("span",i<data.term?"Revision":i===data.term?"Current":"Locked"));timeline.append(term);}
 add(target,timeline,grid,node("p","Review: "+statusLabel(data.reviewStatus)+" · Evidence: "+statusLabel(data.evidenceStatus),"ss-status"));
}
async function studentWorkspace(){
 const reply=await api("school-status");workspace.replaceChildren();
 const app=reply.application,appCard=node("article",undefined,"ss-card");
 appCard.classList.add("ss-placement-card");add(appCard,node("h3","Class placement"),node("p",app?title(app.grade)+" · Term 1 · "+statusLabel(app.mode)+" · "+statusLabel(app.status):"No current placement request."));
 if(!app||["withdrawn","closed"].includes(app.status)){
  if(!reply.academic)form(appCard,"Request a starting class","All new placements begin at Term 1. Choose your class for review. Independent learners require an approved supervised centre and any required consent review.",[["Requested class","grade","select",[["","Choose your class"],...grades.map(g=>[g,title(g)])],schoolGradeFromSearch(location.search)]],"Submit placement request",async d=>{const requestId=crypto.randomUUID();await api("admission-request",{grade:d.grade,requestId});await studentWorkspace();status.textContent="Placement request received. It has not enrolled you or unlocked assessment credit.";});
 }else if(["requested","placement-review"].includes(app.status)&&!reply.academic){
  add(appCard,node("p","A reviewer must verify your placement, curriculum requirements and supervised assessment arrangements. You can read independently in the Community Library while your request is reviewed.","ss-note"),button("Withdraw request",async()=>{await api("admission-withdraw");await studentWorkspace();status.textContent="Request withdrawn."; }));
 }
 workspace.append(appCard);
 if(reply.officialProgressionAvailable&&reply.academic?.academicMode==="independent-automation-v1"){
  const g=generation,uid=user?.uid,automated=await api("auto-status");
  if(automated.enabled){const {mountAutomatedAcademics}=await import("./digital-school-assessments.js?v=20270101-1");if(!active(g,uid))return;mountAutomatedAcademics(workspace,automated,{api,work,status,onRefresh:studentWorkspace});}
  else workspace.append(node("p","Automated assessments are currently unavailable. Your verified academic record is preserved.","ss-note"));
  workspace.append(link("Community Library · independent reading","library-welcome.html"));return;
 }
 const academic=node("section",undefined,"ss-card ss-academic-card");academic.append(node("h3","Academic record"));
 cardSummary(academic,reply.academic);workspace.append(academic);
 if(reply.officialProgressionAvailable){
  const p=await api("status");
  if(p.enabled&&!p.record)academic.append(node("p","Placement verified. Your approved enrollment begins at "+title(p.placement)+", Term 1.","ss-status"),button("Confirm approved enrolment",async()=>{await api("enrol");await studentWorkspace();},true));
  if(p.record&&!p.record.graduated){
   const blockers=p.readiness?.missing||[],section=node("div",undefined,"ss-assessment-result");
   section.dataset.ready=String(p.readiness.passed===true);section.append(node("h3","Term "+p.record.term+" · Assessment & progression"),node("p",p.readiness.passed?"Verified requirements met. You are eligible to advance.":"Complete the required work and supervised assessments. Your school must verify the evidence before advancement.","ss-note"));
   if(blockers.length){const list=node("ul");for(const b of blockers)list.append(node("li",b));section.append(node("h3","What remains"),list);}
   const promote=button("Advance when verified",async()=>{await api("advance",{grade:p.record.grade,term:p.record.term});await studentWorkspace();},true);promote.disabled=!p.readiness.passed;section.append(promote);academic.append(section);
   // Official study is kept separate from ordinary public practice.
   const study=node("section",undefined,"ss-card");study.append(node("h3","Current term study"),node("p","Report work completed for facilitator review. A self-report is not a verified result.","ss-note"));workspace.append(study);
   await studyView(study,p.record.grade,p.record.term);
  }
  if(p.record){
   const locked=node("section",undefined,"ss-card");locked.append(node("h3","Class access"));
   const ladder=node("div",undefined,"ss-class-ladder");for(const row of p.classes){const line=node("div",undefined,"ss-class-item");line.dataset.state=row.state;line.append(node("strong",title(row.grade)),node("span",statusLabel(row.state)));ladder.append(line);}locked.append(ladder);
   const revisionGrades=p.classes.filter(c=>c.state==="revision"||c.state==="current"&&p.record.term>1);
   if(revisionGrades.length)form(locked,"Revise an unlocked class or term","Private revision is read-only. Only approved material for earlier classes or terms is available here.",[["Class","grade","select",revisionGrades.map(c=>[c.grade,title(c.grade)])],["Term","term","select",[["1","Term 1"],["2","Term 2"],["3","Term 3"]]]],"Open revision resources",async d=>{
    const term=Number(d.term),revision=await api("revision-plan",{grade:d.grade,term});const output=node("div",undefined,"ss-card"),viewer=node("div");output.dataset.revisionResult="true";output.append(node("h3",title(revision.grade)+" · Term "+revision.term),node("p","Read-only revision · no current-term credit","ss-note"));
    for(const lessonId of revision.requiredLessons){output.append(button("Read "+lessonId,async()=>{const item=await api("private-lesson",{grade:revision.grade,term:revision.term,lessonId});viewer.replaceChildren(node("h3",item.body.title));for(const sec of item.body.sections)viewer.append(node("h4",sec.heading),node("p",sec.text,"ss-lesson"));}));}
    output.append(viewer);locked.querySelector("[data-revision-result]")?.remove();locked.append(output);
   });
   workspace.append(locked);
  }
 }else academic.append(node("p","Official promotion is not active for real learners yet. Requests are accepted; enrolment and verified progression wait for approved requirements and supervised placement.","ss-note"));
 workspace.append(link("Community Library · independent reading","library-welcome.html"));
}
async function studyView(host,grade,term){
 const d=await api("learner-study",{grade,term}),content=node("div"),viewer=node("div",undefined,"ss-card");viewer.hidden=true;
 const render=record=>{
  content.replaceChildren();
  for(const [label,kind,ids,done] of [["Required lessons","lesson",record.requiredLessons,record.reportedLessons],["Required assignments","assignment",record.requiredAssignments,record.reportedAssignments]]){
   content.append(node("h3",label+" · "+done.length+"/"+ids.length+" reported"));
   for(const id of ids){
    const row=node("div",undefined,"ss-row"),lab=node("label",undefined,"ss-check"),check=node("input");check.type="checkbox";check.checked=done.includes(id);check.setAttribute("aria-label","Report "+id);
    check.addEventListener("change",()=>void work(async()=>{const next=await api("learner-mark",{grade,term,kind,activityId:id,marked:check.checked});render(next);status.textContent="Learner report saved; independent verification is still required.";},check).finally(()=>{if(check.isConnected)check.checked=done.includes(id);}));
    lab.append(check,node("span",id.replaceAll("-"," ").replaceAll("_"," ")));row.append(lab);
    if(kind==="lesson")row.append(button("Open private lesson",async()=>{const lesson=await api("private-lesson",{grade,term,lessonId:id});viewer.replaceChildren(node("h3",lesson.body.title));for(const sec of lesson.body.sections)viewer.append(node("h4",sec.heading),node("p",sec.text,"ss-lesson"));viewer.hidden=false;viewer.scrollIntoView({block:"nearest"});}));
    content.append(row);
   }
  }
 };
 render(d);host.append(content,viewer);
}
async function recordLookup(host,role){
 form(host,role==="parent"?"Linked learner":"Learner record",role==="parent"?"Enter the identifier of a learner whose link has been verified by their school.":"Retrieve an exact learner within your authorised school or central scope.",[["Learner account identifier","studentId"]],"View record",async d=>{
  const record=await api("school-record",d);const target=node("section",undefined,"ss-card");
  target.append(node("p",record.application?title(record.application.grade)+" · "+statusLabel(record.application.status):"No class placement request."));cardSummary(target,record.academic);const old=host.querySelector("[data-lookup-result]");if(old)old.remove();target.dataset.lookupResult="true";host.append(target);
 });
}
async function queue(host,cursor=""){
 const result=await api("school-queue",{cursor});host.replaceChildren(node("h3","Placement requests"));
 if(!result.items.length)host.append(node("p","No records in this page."));
 for(const x of result.items){
  const card=node("article",undefined,"ss-card");add(card,node("h3",title(x.grade)+" · "+statusLabel(x.mode)),node("p","Account: "+x.studentId),node("p","Status: "+statusLabel(x.status)));
  if(["requested","placement-review"].includes(x.status)){
   const actions=node("div",undefined,"ss-row");
   if(x.status==="requested")actions.append(button("Send to placement review",async()=>{await api("admission-review",{studentId:x.studentId,decision:"placement-review"});await queue(host,cursor);}));
   actions.append(button("Close request",async()=>{await api("admission-review",{studentId:x.studentId,decision:"closed"});await queue(host,cursor);}));
   card.append(actions);
  }
  host.append(card);
 }
 if(result.nextCursor)host.append(button("Next page",()=>queue(host,result.nextCursor)));
 if(cursor)host.append(button("First page",()=>queue(host)));
}
const parse=v=>JSON.parse(v);
function stageOperations(host,role){
 const stage=location.hostname.startsWith("speakout-portal-staging.");
 if(!stage){host.append(node("p","Academic policy approval, supervised placement, assessment review and private content publication are not released for real accounts. The placement-review queue is available.","ss-note"));return;}
 const choice=role==="school_admin"?[["staff-submit","Submit reviewed activity evidence"]]:[["operator-policy-propose","Propose pinned curriculum policy"],["operator-policy-approve","Approve curriculum policy"],["operator-place","Verify placement"],["operator-assessment-plan","Bind scheduled approved CBT exams"],["operator-review","Review released assessment evidence"],["operator-revoke","Revoke evidence for correction"],["operator-reassessment-plan","Assign new exam for failed slots"],["private-lesson-propose","Propose private lesson"],["private-lesson-approve","Approve private lesson"],["auto-plan-propose","Propose automated term plan"],["auto-plan-approve","Independently approve automated term plan"],["auto-bank-propose","Propose distinct assessment forms"],["auto-bank-approve","Independently approve question bank"],["auto-admit","Approve independent learner automation"],["auto-plan-suspend","Suspend an automated term plan"],["auto-admission-revoke","Revoke automation admission"]];
 const operationForm=node("form",undefined,"ss-form");operationForm.append(node("h3","Verified academic operations"),node("p","Isolated staging operations require an authorised synthetic account. Reviewers remain independent; raw client scores are never accepted.","ss-note"));
 const op=labeled(operationForm,"Operation","action","select",choice),body=labeled(operationForm,"Structured request (reviewed identifiers and fields, JSON)","payload","textarea");body.rows=9;
 const common={grade:"primary-1",version:"2027-reviewed-v1"},term={...common,term:1},learner={...term,studentId:""};
 const templates={"operator-policy-propose":{...common,sourceCommit:"",reviewRef:"",policy:{assessmentMode:"exam",minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60,terms:[]}},"operator-policy-approve":common,"operator-place":{...common,studentId:"",schoolId:"",placementRef:"",expiresAt:0},"operator-assessment-plan":{...term,schoolId:"",plan:{subjects:{},termExamId:""}},"staff-submit":{...learner,submissionId:"",completedLessons:[],submittedAssignments:[],attestationRef:""},"operator-review":{...learner,submissionId:"",reviewId:"",decision:"approved"},"operator-revoke":{...learner,reviewId:""},"operator-reassessment-plan":{...learner,reviewId:"",replacements:{}},"private-lesson-propose":{...term,lessonId:"",sourceCommit:"",reviewRef:"",body:{title:"",sections:[]}},"private-lesson-approve":{...term,lessonId:""},"auto-plan-propose":{...term,reviewRef:""},"auto-plan-approve":term,"auto-bank-propose":{...term,slot:"lesson:REVIEWED_ID",reviewRef:"",bank:{durationMinutes:15,forms:[]}},"auto-bank-approve":{...term,slot:"lesson:REVIEWED_ID"},"auto-admit":{studentId:"",reviewRef:""},"auto-plan-suspend":{...term,reviewRef:""},"auto-admission-revoke":{studentId:"",reviewRef:""}};
 const update=()=>{body.value=JSON.stringify(templates[op.value],null,2);};op.addEventListener("change",update);update();
 const submit=node("button","Submit for verification","ss-primary");submit.type="submit";operationForm.append(submit);operationForm.addEventListener("submit",event=>{event.preventDefault();void work(async()=>{const result=await api(op.value,parse(body.value));status.textContent="Confirmed: "+statusLabel(result.status);},submit);});host.append(operationForm);
}
async function curriculumReview(host){
 const [model,manifest]=await Promise.all([import("./community-curriculum-model.js?v=20261225-pathways1"),import("./structured-curriculum-manifest.js?v=20270101-1")]);
 const coverage=manifest.curriculumCoverage(model);const table=node("table",undefined,"ss-table"),head=node("thead"),tr=node("tr");for(const x of ["Class","Linked variants (10 weeks × 3 terms)","Admission"])tr.append(node("th",x));head.append(tr);const tbody=node("tbody");
 for(const c of coverage){const row=node("tr");for(const x of [c.grade,c.completeLinkedVariants+" / "+c.offeringVariants,"Review required"])row.append(node("td",x));tbody.append(row);}
 table.append(head,tbody);const scroll=node("div",undefined,"ss-scroll");scroll.append(table);host.replaceChildren(node("h3","Curriculum coverage — not approval"),scroll,node("p","Generate a draft using explicitly selected compulsory subjects and real reviewed assignment IDs. The source commit and independent educator review must be genuine.","ss-note"));
 form(host,"Build reviewed-policy draft","Enter JSON selections [{subject, pathway}] and assignment IDs by term: {\"1\":[...],\"2\":[...],\"3\":[...]}. Use null for subjects with no pathway. The output still needs independent approval.",[["Class","grade","select",model.GRADES],["Curriculum version","version"],["Source commit (40 hexadecimal characters)","sourceCommit"],["Educator review reference","reviewRef"],["Required subjects and pathway choices","subjects","textarea"],["Reviewed assignment identifiers by term","assignments","textarea"]],"Validate and generate draft",async d=>{const x=manifest.buildPolicyDraft(model,{...d,subjects:parse(d.subjects),assignments:parse(d.assignments)});const output=node("textarea");output.readOnly=true;output.rows=12;output.setAttribute("aria-label","Generated curriculum review draft");const {status:_,...proposal}=x;output.value=JSON.stringify(proposal,null,2);host.append(output);status.textContent="Draft validated against linked content. No approval or publication was performed."; });
}
async function renderUser(){
 if(!user)return;const g=generation,uid=user.uid;
 if(!profile||!active(g,uid))return;
 workspace.replaceChildren();refreshButton.hidden=false;
 if(profile.role==="student")await studentWorkspace();
 else if(["parent","school_admin","super_admin"].includes(profile.role)){
  if(profile.role==="super_admin"){const q=node("section",undefined,"ss-card");workspace.append(q);await queue(q);const curriculum=node("section",undefined,"ss-card");curriculum.append(button("Review curriculum coverage",()=>curriculumReview(curriculum),true));workspace.append(curriculum);}
  await recordLookup(workspace,profile.role);
  if(profile.role!=="parent")stageOperations(workspace,profile.role);
 }else workspace.append(node("p","Structured School currently supports approved learner, verified parent, school administrator and central administrator accounts."));
 if(active(g,uid)){document.body.dataset.schoolAccount="verified";status.textContent="Account verified. Academic records are private and current.";}
}
async function boot(){
 if(started){panel.hidden=false;return;}started=true;panel.hidden=false;entry.hidden=true;
 if(!endpoint||location.protocol!=="https:"){status.textContent="Open the official SpeakOut site for secure account access.";return;}
 try{
  const [{auth:instance,db},sdk,store]=await Promise.all([import("./firebase-config.js"),import("https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js"),import("https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js")]);
  auth=instance;const expected=location.hostname.startsWith("speakout-portal-staging.")?"speakout-portal-staging":"speaakout-portal";
  if(auth.app.options.projectId!==expected||db.app.options.projectId!==expected)throw Error("Account environment mismatch.");
  async function check(){
   clear("Checking approved account…");user=auth.currentUser;const g=generation,uid=user?.uid;
   if(!uid){status.textContent="Sign in to request placement or view your school record.";login.hidden=false;return;}
   if(!active(g,uid)){status.textContent="Reconnect to resume your private school record.";return;}
   try{const snap=await store.getDocFromServer(store.doc(db,"users",uid));if(!active(g,uid))return;
    if(!snap.exists()||snap.metadata.fromCache||snap.metadata.hasPendingWrites||snap.data().status!=="approved"){status.textContent="An approved SpeakOut account is required.";return;}
    profile=snap.data();await renderUser();
   }catch(e){if(active(g,uid))clear(e.message||"School account verification unavailable.");}
  }
  sdk.onAuthStateChanged(auth,()=>void check(),()=>clear("Sign-in verification unavailable."));
  refreshButton.addEventListener("click",()=>void check());
  window.addEventListener("offline",()=>clear("Private records cleared. Reconnect to resume."));
  window.addEventListener("online",()=>void check());
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")void check();else clear("Private records cleared while this page is hidden.");});
  window.addEventListener("pagehide",()=>clear("Private records cleared."));
 }catch{clear("Secure account service unavailable.");}
}
entry.addEventListener("click",()=>void boot());
// Arrival after existing sign-in retains the explicit choice of Structured School.
if(new URLSearchParams(location.search).get("account")==="1")void boot();
