import {SCHOOL_GRADES as grades,schoolGradeLabel as title,schoolGradeFromSearch} from "./digital-school-intent.js";
import {passportAPI} from "./community-passport-model.js";
import {withWellbeingCurriculum,wellbeingMetaById} from "./wellbeing-strand.js";
import {mountAttendance} from "./school-attendance-ui.js";
import {mountAcademicRecords} from "./school-records-ui.js";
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
 for(let i=1;i<=3;i++){const term=node("div",undefined,"ss-term");term.dataset.state=data.graduated||i<data.term?"completed":i===data.term?"current":"locked";term.append(node("strong","Term "+i),node("span",data.graduated?"Completed":i<data.term?"Revision":i===data.term?"Current":"Locked"));timeline.append(term);}
 add(target,timeline,grid,node("p","Review: "+statusLabel(data.reviewStatus)+" · Evidence: "+statusLabel(data.evidenceStatus),"ss-status"));
}
async function studentWorkspace(){
 const reply=await api("school-status");workspace.replaceChildren();
 const app=reply.application,appCard=node("article",undefined,"ss-card ss-placement ss-placement-card");
 const approved=["admitted","placed"].includes(app?.status);
 const top=node("div",undefined,"ss-placement-head");
 top.append(node("div",approved?"Class admission confirmed":app&&["requested","placement-review"].includes(app.status)?"Awaiting approval":"Choose your starting class","ss-eyebrow"),node("h3",app?title(app.grade):"No current placement request."));
 if(app)top.append(node("span",approved?(app.status==="placed"?"Placement verified":"Admitted · Term 1"):statusLabel(app.status),"ss-state "+(approved?"ss-state-approved":"")));
 appCard.append(top);
 if(!app||["withdrawn","closed"].includes(app.status)){
  if(!reply.academic)form(appCard,"Request a starting class","Choose the level that fits your learning needs, regardless of your age. Your chosen class becomes your starting point after approval.",[["Requested class","grade","select",[["","Choose your class"],...grades.map(g=>[g,title(g)])],schoolGradeFromSearch(location.search)],["Age band","ageBand","select",[["","Select your age band"],["adult","18 years or older"],["minor","Under 18"],["unspecified","Discuss privately with an administrator"]]]],"Submit placement request",async d=>{const requestId=crypto.randomUUID();await api("admission-request",{grade:d.grade,ageBand:d.ageBand,requestId});await studentWorkspace();status.textContent="Placement request received. It has not enrolled you or unlocked assessment credit.";});
 }else if(["requested","placement-review"].includes(app.status)){
  add(appCard,node("p","Your request is with the central admissions team. They will verify adult status or guardian consent and confirm your chosen class. You can read books in the Community Library while you wait.","ss-note"),button("Withdraw request",async()=>{await api("admission-withdraw");await studentWorkspace();status.textContent="Request withdrawn."; }));
 }else if(approved){
  add(appCard,node("p","Your starting class is fixed. Higher classes stay locked until you complete the required work and pass verified assessments. Earlier classes are for revision when reviewed resources become available.","ss-note"),node("p",reply.academic?"Continue your verified academic record below.":"Your class has been approved. Reviewed lessons and assessed learning will open when the academic release is ready.","ss-release"));
 }
 workspace.append(appCard);
 if(approved&&!reply.academic&&reply.classes?.length){
  const path=node("section",undefined,"ss-card ss-class-path");path.append(node("h3","Your class pathway"),node("p","Your starting class is reserved. Future classes cannot be opened by changing a link or submitting a new application.","ss-note"));
  const grid=node("div",undefined,"ss-class-grid");
  for(const group of ["nursery","primary","jss","ss"]){
   const groupCard=node("div",undefined,"ss-class-group");groupCard.append(node("h4",({nursery:"Nursery",primary:"Primary",jss:"Junior secondary",ss:"Senior secondary"})[group]));
   for(const c of reply.classes.filter(c=>c.grade.startsWith(group+"-"))){const row=node("div",undefined,"ss-grade ss-grade-"+c.state);row.append(node("strong",title(c.grade)),node("small",c.state==="admitted"?"Your class":c.state==="revision-pending"?"Revision pending":"Locked"));groupCard.append(row);}
   grid.append(groupCard);
  }path.append(grid);workspace.append(path);
 }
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
   const owner=user.uid,epoch=generation;const attendance=node("section",undefined,"ss-card");mountAttendance(attendance,{request:api,grade:p.record.grade,term:p.record.term,isCurrent:()=>active(epoch,owner)});workspace.append(attendance);
  }
  if(p.record){
   const reportHost=node("section",undefined,"ss-card");reportHost.append(node("h3","Report cards, transcript and completion"));
   const first=grades.indexOf(p.placement),last=grades.indexOf(p.record.grade),owner=user.uid,epoch=generation;
   if(first>=0&&last>=first){mountAcademicRecords(reportHost,{request:api,grades:grades.slice(first,last+1),currentGrade:p.record.grade,canIssue:true,isCurrent:()=>active(epoch,owner)});workspace.append(reportHost);}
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
 }else academic.append(node("p","Official learning and promotion require released curriculum, verified completion and assessment arrangements. Admission alone does not unlock lessons or assessment credit.","ss-note"),node("p","Verified report cards, transcripts and completion statements will appear after academic release.","ss-note"));
 workspace.append(link("Community Library · independent reading","library-welcome.html"));
}
async function studyView(host,grade,term){
 const d=await api("learner-study",{grade,term}),content=node("div"),controls=node("div",undefined,"ss-study-controls"),search=node("input"),filter=node("select"),viewer=node("dialog",undefined,"ss-classroom");
 search.type="search";search.placeholder="Find a lesson or assignment";search.setAttribute("aria-label","Find learning activities");
 for(const [value,label] of [["all","All activities"],["wellbeing","Wellbeing & personal development"],["academic","Other academic activities"],["remaining","Not yet reported"]]){const option=node("option",label);option.value=value;filter.append(option);}
 filter.setAttribute("aria-label","Filter learning activities");controls.append(search,filter);
 const toolbar=node("div",undefined,"ss-classroom-bar"),heading=node("h2","Private lesson"),exit=node("button","Exit class","ss-secondary");exit.type="button";toolbar.append(heading,exit);
 const lessonBody=node("article",undefined,"ss-classroom-body");viewer.append(toolbar,lessonBody);viewer.setAttribute("aria-label","Private lesson classroom");exit.addEventListener("click",()=>viewer.close());viewer.addEventListener("close",()=>{lessonBody.replaceChildren();heading.textContent="Private lesson";});
 let latest=d,limits={lesson:15,assignment:15};
 const labelFor=id=>{const meta=wellbeingMetaById(id);return meta?"Week "+meta.week+" · "+meta.title:id.replaceAll("-"," ").replaceAll("_"," ");};
 async function open(id){const lesson=await api("private-lesson",{grade,term,lessonId:id});if(!host.isConnected)return;heading.textContent=lesson.body.title;lessonBody.replaceChildren(node("p",title(grade)+" · Term "+term+" · Reviewed private lesson","ss-classroom-meta"));
  for(const sec of lesson.body.sections){const block=node("section",undefined,"ss-classroom-section");block.append(node("h3",sec.heading),node("p",sec.text,"ss-lesson"));lessonBody.append(block);}
  const end=node("button","Exit class","ss-secondary");end.type="button";end.addEventListener("click",()=>viewer.close());lessonBody.append(end);if(!viewer.open)viewer.showModal();viewer.scrollTop=0;
 }
 const render=record=>{
  latest=record;content.replaceChildren();
  for(const [label,kind,ids,done] of [["Required lessons","lesson",record.requiredLessons,record.reportedLessons],["Required assignments","assignment",record.requiredAssignments,record.reportedAssignments]]){
   const heading=node("h3",label+" · "+done.length+"/"+ids.length+" reported");content.append(heading);
   const progress=node("progress");progress.max=Math.max(1,ids.length);progress.value=done.length;progress.setAttribute("aria-label",label+" reported, not verified");content.append(progress);
   const q=search.value.trim().toLowerCase(),matches=ids.filter(id=>{const wb=!!wellbeingMetaById(id);return (!q||labelFor(id).toLowerCase().includes(q)||id.includes(q))&&(filter.value==="all"||filter.value==="wellbeing"&&wb||filter.value==="academic"&&!wb||filter.value==="remaining"&&!done.includes(id));});
   if(!matches.length)content.append(node("p","No matching "+label.toLowerCase()+".","ss-note"));
   for(const id of matches.slice(0,limits[kind])){
    const row=node("div",undefined,"ss-row ss-activity-row"),lab=node("label",undefined,"ss-check"),check=node("input");check.type="checkbox";check.checked=done.includes(id);check.setAttribute("aria-label","Report "+id);
    check.addEventListener("change",()=>void work(async()=>{const next=await api("learner-mark",{grade,term,kind,activityId:id,marked:check.checked});render(next);status.textContent="Learner report saved; independent verification is still required.";},check).finally(()=>{if(check.isConnected)check.checked=done.includes(id);}));
    const identity=node("span",undefined,"ss-activity-name");identity.append(node("strong",labelFor(id)));if(wellbeingMetaById(id))identity.append(node("small","Wellbeing & personal development"));lab.append(check,identity);row.append(lab);
    if(kind==="lesson")row.append(button("Open private lesson",()=>open(id)));content.append(row);
   }
   if(matches.length>limits[kind])content.append(button("Show more "+label.toLowerCase()+" ("+(matches.length-limits[kind])+" remaining)",()=>{limits[kind]+=15;render(latest);}));
  }
 };
 const reset=()=>{limits={lesson:15,assignment:15};render(latest);};search.addEventListener("input",reset);filter.addEventListener("change",reset);
 render(d);host.append(controls,content,viewer);
}
async function recordLookup(host,role){
 form(host,role==="parent"?"Linked learner":"Learner record",role==="parent"?"Enter the identifier of a learner whose link has been verified by their school.":"Retrieve an exact learner within your authorised school or central scope.",[["Learner account identifier","studentId"]],"View record",async d=>{
  const record=await api("school-record",d);const target=node("section",undefined,"ss-card");
  target.append(node("p",record.application?title(record.application.grade)+" · "+statusLabel(record.application.status):"No class placement request."));cardSummary(target,record.academic);
  if(record.officialProgressionAvailable&&record.academic&&record.academic.academicMode!=="independent-automation-v1"){const first=grades.indexOf(record.academic.initialGrade),last=grades.indexOf(record.academic.grade),owner=user.uid,epoch=generation;if(first>=0&&last>=first)mountAcademicRecords(target,{request:api,studentId:d.studentId,grades:grades.slice(first,last+1),currentGrade:record.academic.grade,isCurrent:()=>active(epoch,owner)});}
  if(record.officialProgressionAvailable&&record.academic&&record.academic.academicMode!=="independent-automation-v1"){const owner=user.uid,epoch=generation;mountAttendance(target,{request:api,studentId:d.studentId,grade:record.academic.grade,term:record.academic.term,canMark:role==="school_admin"&&!record.academic.graduated,isCurrent:()=>active(epoch,owner)});}
  if(record.academic?.academicMode==="independent-automation-v1")target.append(node("p","Server-marked independent results are separate from institutional reports and completion statements.","ss-note"));
  const old=host.querySelector("[data-lookup-result]");if(old)old.remove();target.dataset.lookupResult="true";host.append(target);
 });
}
const parse=v=>JSON.parse(v);
function stageOperations(host,role){
 const stage=location.hostname.startsWith("speakout-portal-staging.");
 if(!stage){host.append(node("p","Academic policy approval, supervised placement, assessment review and private content publication are not released for real accounts. Direct class admission is available in the main admin dashboard.","ss-note"));return;}
 const choice=role==="school_admin"?[["staff-submit","Submit reviewed activity evidence"]]:[["operator-policy-propose","Propose pinned curriculum policy"],["operator-policy-approve","Approve curriculum policy"],["operator-place","Verify placement"],["operator-assessment-plan","Bind scheduled approved CBT exams"],["operator-review","Review released assessment evidence"],["operator-revoke","Revoke evidence for correction"],["operator-reassessment-plan","Assign new exam for failed slots"],["private-lesson-propose","Propose private lesson"],["private-lesson-approve","Approve private lesson"],["auto-plan-propose","Propose automated term plan"],["auto-plan-approve","Independently approve automated term plan"],["auto-bank-propose","Propose distinct assessment forms"],["auto-bank-approve","Independently approve question bank"],["auto-admit","Approve independent learner automation"],["auto-plan-suspend","Suspend an automated term plan"],["auto-admission-revoke","Revoke automation admission"]];
 const operationForm=node("form",undefined,"ss-form");operationForm.append(node("h3","Verified academic operations"),node("p","Isolated staging operations require an authorised synthetic account. Reviewers remain independent; raw client scores are never accepted.","ss-note"));
 const op=labeled(operationForm,"Operation","action","select",choice),body=labeled(operationForm,"Structured request (reviewed identifiers and fields, JSON)","payload","textarea");body.rows=9;
 const common={grade:"primary-1",version:"2027-reviewed-v1"},term={...common,term:1},learner={...term,studentId:""};
 const templates={"operator-policy-propose":{...common,sourceCommit:"",reviewRef:"",policy:{assessmentMode:"exam",minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60,terms:[]}},"operator-policy-approve":common,"operator-place":{...common,studentId:"",schoolId:"",placementRef:"",expiresAt:0},"operator-assessment-plan":{...term,schoolId:"",plan:{subjects:{},termExamId:""}},"staff-submit":{...learner,submissionId:"",completedLessons:[],submittedAssignments:[],attestationRef:""},"operator-review":{...learner,submissionId:"",reviewId:"",decision:"approved"},"operator-revoke":{...learner,reviewId:""},"operator-reassessment-plan":{...learner,reviewId:"",replacements:{}},"private-lesson-propose":{...term,lessonId:"",sourceCommit:"",reviewRef:"",body:{title:"",sections:[]}},"private-lesson-approve":{...term,lessonId:""},"auto-plan-propose":{...term,reviewRef:""},"auto-plan-approve":term,"auto-bank-propose":{...term,slot:"lesson:REVIEWED_ID",reviewRef:"",bank:{durationMinutes:15,forms:[]}},"auto-bank-approve":{...term,slot:"lesson:REVIEWED_ID"},"auto-admit":{studentId:"",reviewRef:""},"auto-plan-suspend":{...term,reviewRef:""},"auto-admission-revoke":{studentId:"",reviewRef:""}};
 const update=()=>{body.value=JSON.stringify(templates[op.value],null,2);};op.addEventListener("change",update);update();
 const submit=node("button","Submit for verification","ss-primary");submit.type="submit";operationForm.append(submit);operationForm.addEventListener("submit",event=>{event.preventDefault();void work(async()=>{const result=await api(op.value,parse(body.value));status.textContent="Confirmed: "+statusLabel(result.status);},submit);});host.append(operationForm);
}
async function curriculumReview(host){
 const [model,review]=await Promise.all([import("./community-curriculum-model.js?v=20261225-pathways1"),import("./structured-curriculum-review.js?v=20270102-1")]);
 if(!host.isConnected)return;review.mountCurriculumReview(host,withWellbeingCurriculum(model),{requestDraft:lessonId=>api("wellbeing-draft",{lessonId})});
}

async function renderUser(){
 if(!user)return;const g=generation,uid=user.uid;
 if(!profile||!active(g,uid))return;
 workspace.replaceChildren();refreshButton.hidden=false;
 if(profile.role==="student")await studentWorkspace();
 else if(["parent","school_admin","super_admin"].includes(profile.role)){
  if(profile.role==="super_admin"){const q=node("section",undefined,"ss-card ss-placement ss-placement-card");q.append(node("h3","Student admissions"),node("p","Approve accounts and class placements directly in the main admin dashboard."),link("Open student admissions","admin-dashboard.html#academic-admissions"));workspace.append(q);const curriculum=node("section",undefined,"ss-card");curriculum.append(button("Review curriculum coverage",()=>curriculumReview(curriculum),true));workspace.append(curriculum);}
  await recordLookup(workspace,profile.role);
  if(profile.role!=="parent")stageOperations(workspace,profile.role);
  const tools=node("section",undefined,"ss-card");tools.append(node("h3","School services"),profile.role==="parent"?link("Parent dashboard","parent-dashboard.html"):profile.role==="school_admin"?link("School management dashboard","school-dashboard.html"):link("Central administration","admin-dashboard.html"));workspace.append(tools);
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
