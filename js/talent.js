import {requireRoles} from "../launch-role-guard.js";
import {platformRequest} from "./platform-api.js";

const dashboards = {
  student:"student-dashboard.html", parent:"parent-dashboard.html", teacher:"teacher-dashboard.html",
  school:"school-dashboard.html", school_admin:"school-dashboard.html", super_admin:"admin-dashboard.html"
};
const byId = id => document.getElementById(id);
const context = byId("context");
const workspace = byId("workspace");
const status = byId("status");
let scope = {};
let role;
const preservedDrafts = new WeakMap();

function node(tag, content, attributes = {}) {
  const element = document.createElement(tag);
  if (content != null) element.textContent = content;
  Object.entries(attributes).forEach(([key,value]) => element.setAttribute(key,value));
  return element;
}
function message(value,error = false) {
  status.textContent = value;
  status.toggleAttribute("data-error",error);
}
function api(action, data = {}) {
  return platformRequest("/v1/talent/" + action,{...scope,...data});
}
function section(label) {
  const panel = node("article");
  panel.append(node("h2",label));
  workspace.append(panel);
  return panel;
}
function input(form, label, name, options = {}) {
  const wrapper = node("label",label);
  const {tag = "input", items, ...attrs} = options;
  const field = node(tag,null,{name,...attrs});
  if (items) items.forEach(([value,label]) => field.append(node("option",label,{value})));
  wrapper.append(field);
  form.append(wrapper);
  return field;
}
function button(parent,label,fn) {
  const control = node("button",label,{type:"button",class:"secondary"});
  control.onclick = async () => {
    control.disabled = true;
    try { await fn(); } catch (error) { message(error.message,true); }
    finally { control.disabled = false; }
  };
  parent.append(control);
}
function submit(form,fn) {
  form.onsubmit = async event => {
    event.preventDefault();
    const control = form.querySelector('[type="submit"]');
    control.disabled = true;
    try { await fn(Object.fromEntries(new FormData(form))); }
    catch (error) { message(error.message,true); }
    finally { control.disabled = false; }
  };
}

function structuredAction(parent, title, action, example, summary) {
  const disclosure = node("details");
  disclosure.append(node("summary",title));
  const form = node("form");
  const field = input(form,"Configuration in JSON","config",{tag:"textarea",required:"",spellcheck:"false"});
  field.value = JSON.stringify(example,null,2);
  form.append(node("button",title,{type:"submit"}));
  const output = node("div",null,{role:"status"});
  disclosure.append(form,output);
  parent.append(disclosure);
  submit(form,async ({config}) => {
    let parsed;
    try { parsed = JSON.parse(config); } catch { throw new Error("Enter a valid JSON object."); }
    const result = await api(action,parsed);
    output.replaceChildren();
    if (summary) summary(output,result);
    else output.append(node("p",result.status ? "Status: " + result.status : "Saved."));
  });
}

function schoolWorkspace(stage) {
  const panel = section("School delegation");
  const form = node("form");
  const fields = node("div");
  const size = input(form,"Delegation size","size",{tag:"select",items:[["2","2 students"],["4","4 students"],["6","6 students"]]});
  const mount = () => {
    fields.replaceChildren();
    for (let i = 0; i < Number(size.value); i++) {
      const item = node("fieldset");
      item.append(node("legend","Candidate " + (i+1)));
      input(item,"Verified candidate account ID","uid"+i,{required:"",maxlength:"100",autocomplete:"off"});
      input(item,"Category","category"+i,{tag:"select",items:Object.keys(stage.categories).map(key => [key,key])});
      input(item,"Verified age band","age"+i,{tag:"select",items:[
        ["child","Child"],["early-teen","Early teen"],["older-teen","Older teen"],["adult","Adult"]
      ]});
      input(item,"Approved additional minutes","extra"+i,{type:"number",min:"0",max:"60",value:"0",required:""});
      input(item,"Confirm guardian or adult permission","permission"+i,{type:"checkbox",required:""});
      input(item,"Confirm participant assent","assent"+i,{type:"checkbox",required:""});
      input(item,"Consent for individual recognition","recognition"+i,{type:"checkbox"});
      fields.append(item);
    }
  };
  size.onchange = mount;
  mount();
  form.append(fields,node("p","Record authorization against programme notice " + stage.consentVersion + "."),
    node("button","Confirm delegation",{type:"submit"}));
  panel.append(form);
  submit(form,async data => {
    if (!window.confirm("Confirm this delegation? Changes require programme review.")) return;
    const members = Array.from({length:Number(data.size)},(_,i) => ({
      uid:data["uid"+i].trim(),category:data["category"+i],ageBand:data["age"+i],extraMinutes:Number(data["extra"+i]),
      guardianOrAdultPermission:!!data["permission"+i],participantAssent:!!data["assent"+i],
      recognition:!!data["recognition"+i],consentVersion:stage.consentVersion
    }));
    const result = await api("delegation",{members});
    message(result.members.length + " candidates recorded.");
    form.reset();
  });
  const roster = node("div");
  button(panel,"View own delegation and results",async () => {
    const data = await api("school-view");
    roster.replaceChildren(
      ...data.members.map(member => node("p",member.uid + " · " + member.category + (member.withdrawn ? " · Withdrawn" : ""))),
      ...Object.entries(data.categoryRanks).map(([category,row]) => node("p",category + " institutional rank " + row.rank + " · " + row.score)),
      ...Object.values(data.cohortRanks).map(row => node("p","Comparable school rank " + row.rank + " · " + row.overall)),
      ...data.awards.map(award => node("p",award))
    );
    if (!data.members.length) roster.append(node("p","No school delegation has been recorded."));
  });
  panel.append(roster);
  structuredAction(panel,"Approve or revoke a supervised device","device",{deviceId:"",invigilator:"",active:true});
}

function invigilation(stage) {
  const panel = section("Supervised CBT admission");
  const form = node("form");
  input(form,"Candidate account ID","candidateId",{required:"",maxlength:"100"});
  input(form,"Attempt","slot",{tag:"select",items:[["1","Attempt one"],["2","Attempt two"]]});
  input(form,"Approved device identifier","deviceId",{required:"",maxlength:"100"});
  input(form,"I am supervising this candidate on the approved device","supervised",{type:"checkbox",required:""});
  if (stage.schoolAccess) {
    form.append(node("p","At the first sitting, confirm the current consent notice and approved accommodations."));
    input(form,"Verified age band","ageBand",{tag:"select",items:[
      ["","Select for the first sitting"],["child","Child"],["early-teen","Early teen"],["older-teen","Older teen"],["adult","Adult"]
    ]});
    input(form,"Guardian or adult permission confirmed","guardian",{type:"checkbox"});
    input(form,"Participant assent confirmed","assent",{type:"checkbox"});
    input(form,"Approved extra minutes","extraMinutes",{type:"number",min:"0",max:"60",value:"0"});
  }
  form.append(node("button","Issue five-minute admission code",{type:"submit"}));
  const output = node("div",null,{role:"status"});
  panel.append(form,output);
  submit(form,async values => {
    const result = await api("admit",{
      candidateId:values.candidateId.trim(),deviceId:values.deviceId.trim(),slot:Number(values.slot),physicallySupervised:values.supervised === "on",
      ...(stage.schoolAccess ? {ageBand:values.ageBand,guardianOrAdultPermission:values.guardian === "on",
        participantAssent:values.assent === "on",extraMinutes:Number(values.extraMinutes),consentVersion:stage.consentVersion} : {})
    });
    output.replaceChildren(node("p","Exam " + result.examId),node("code",result.key));
  });
}

function rubric(panel, assignment, view) {
  panel.replaceChildren(node("h3",assignment.kind + " · " + assignment.target),node("p",view.challenge));
  const form = node("form");
  if (assignment.role === "moderator") {
    for (const [index,review] of view.reviews.entries()) {
      panel.append(node("p","Independent observation " + (index+1) + " · " + review.evidence));
      const list = node("ul");
      for (const [criterion,mark] of Object.entries(review.scores)) list.append(node("li",criterion + ": " + (mark ?? "Not observed")));
      panel.append(list);
    }
  }
  view.criteria.forEach(name => {
    const items = view.anchors.map((anchor,index) => [String(index),index + " · " + anchor]);
    items.unshift(["",assignment.role === "moderator" ? "Choose a mark" : "Not observed"]);
    const control = input(form,name,name,{tag:"select",items,...(assignment.role === "moderator" ? {required:""} : {})});
    control.value = view.prior?.scores[name] ?? "";
    control.disabled = !!view.prior?.final;
  });
  const evidence = input(form,assignment.role === "moderator" ? "Moderation rationale" :
    "Observed behaviour and opportunity provided. Avoid personal or health information.","evidence",{tag:"textarea",required:"",maxlength:"800"});
  evidence.value = view.prior?.evidence || "";
  evidence.disabled = !!view.prior?.final;
  const conflict = input(form,"I have no conflict of interest for this assessment","noConflict",{type:"checkbox",required:""});
  conflict.disabled = !!view.prior?.final;
  const output = node("p",view.prior?.final ? "Observation finalized." : "",{role:"status"});
  const finish = node("button",assignment.role === "moderator" ? "Record independent moderation" : "Finalize observation",{type:"submit"});
  finish.disabled = !!view.prior?.final;
  form.append(output,finish);
  panel.append(form);
  let revision = view.prior?.revision ?? 0;
  let busy = false;
  let timer;
  let done = !!view.prior?.final;
  async function publish(final) {
    if (done || busy || !conflict.checked || !evidence.value.trim()) return;
    clearTimeout(timer);
    busy = true;
    finish.disabled = true;
    try {
      const values = new FormData(form);
      const scores = Object.fromEntries(view.criteria.map(key => [key,values.get(key) === "" ? null : Number(values.get(key))]));
      if (assignment.role === "moderator") {
        await api("moderate",{...assignment,scores,rationale:evidence.value,noConflict:true});
        done = true;
      } else {
        const signature = JSON.stringify({scores,evidence:evidence.value,revision,final});
        const old = preservedDrafts.get(form);
        const operationId = old?.signature === signature ? old.operationId : crypto.randomUUID();
        preservedDrafts.set(form,{signature,operationId});
        const result = await api("observe",{...assignment,scores,revision,final,evidence:evidence.value,noConflict:true,operationId});
        preservedDrafts.delete(form);
        revision = result.revision;
        done = result.final;
      }
      output.textContent = done ? "Final record saved." : "Draft saved.";
      if (done) for (const control of form.elements) control.disabled = true;
    } catch (error) {
      output.textContent = error.message;
    } finally {
      busy = false;
      finish.disabled = done;
    }
  }
  if (assignment.role === "observer" && !done) {
    form.addEventListener("input",() => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (form.isConnected) void publish(false); },1600);
    });
    button(form,"Save observation draft",() => publish(false));
  }
  submit(form,async () => {
    if (window.confirm("Finalize this assessment record?")) await publish(true);
  });
}

async function assessors() {
  const {assignments} = await api("assignments");
  if (!assignments.length) return;
  const panel = section("Assessor dashboard");
  const detail = node("div");
  assignments.forEach(assignment => button(panel,
    assignment.role + " · " + assignment.kind + " · " + assignment.target,async () => {
      rubric(detail,assignment,await api("rubric-view",assignment));
    }));
  panel.append(detail);
}

function passport(panel,data,candidateId) {
  panel.replaceChildren(node("h2","Private Discovery Passport"),node("p","Category " + data.category + " · Approved extra minutes " + data.extraMinutes));
  if (data.forms.length) panel.append(node("a","Open SpeakOut Exams",{href:"exams.html"}));
  if (data.teamBrief) panel.append(node("h3","Build Together"),node("p",data.teamBrief));
  if (data.group) panel.append(node("h3","Beyond Your School · " + data.group.id),node("p",data.group.brief));
  const result = data.result;
  if (result) {
    panel.append(node("p","Independent CBT " + (result.cognitive == null ? "Pending" : result.cognitive.toFixed(2) + "%") +
      " · Championship score " + (result.composite == null ? "Incomplete" : result.composite.toFixed(2) + "%")));
    const domains = node("ul");
    Object.entries(result.domains).forEach(([domain,mark]) => domains.append(node("li",domain + " " + mark.points + "/" + mark.maximum)));
    panel.append(domains);
    if (result.rank != null) panel.append(node("p","Category rank " + result.rank));
    if (result.awards.length) panel.append(node("p",result.awards.join(" · ")));
    if (data.appeal) panel.append(node("p","Appeal " + data.appeal.status + " " + data.appeal.decision));
    else structuredAction(panel,"Submit a private appeal","appeal",{candidateId,reason:""});
    if (data.referral) panel.append(node("p","Talent development referral " + data.referral.status));
    else if (data.referralPermitted) structuredAction(panel,"Request talent development review","referral",{candidateId,permission:false,evidence:""});
  }
  if (role === "student") {
    const goals = node("form");
    const goal = input(goals,"Private learning goal","goal",{tag:"textarea",required:"",maxlength:"400"});
    goal.value = data.goal;
    goals.append(node("button","Save goal",{type:"submit"}));
    submit(goals,async values => { await api("set-goal",values); message("Learning goal saved."); });
    panel.append(goals);
    const reflection = node("details");
    reflection.append(node("summary","Optional ungraded reflection"),
      node("p","What did you try, learn or want to practise? This text stays in this tab and disappears when you leave."));
    input(reflection,"Personal reflection on this device","reflection",{tag:"textarea",autocomplete:"off",maxlength:"1200"});
    panel.append(reflection);
  }
  button(panel,"Withdraw from this stage",async () => {
    if (!window.confirm("Withdraw this candidate’s programme participation?")) return;
    await api("withdraw",{candidateId});
    panel.replaceChildren(node("p","Participation withdrawn."));
  });
}

function addMonths(value, months) {
  const at = new Date(value + ":00Z");
  const day = at.getUTCDate();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() + months);
  const last = new Date(Date.UTC(at.getUTCFullYear(),at.getUTCMonth()+1,0)).getUTCDate();
  at.setUTCDate(Math.min(day,last));
  return at.toISOString().slice(0,16);
}

function stageSetup(panel) {
  const disclosure = node("details");
  disclosure.append(node("summary","Set up a three-month school qualifier"));
  const form = node("form");
  input(form,"Programme title","title",{required:"",maxlength:"120"});
  const start = input(form,"Opens in WAT","opens",{type:"datetime-local",required:""});
  const end = input(form,"Closes in WAT","closes",{type:"datetime-local",required:""});
  start.addEventListener("change",() => { if (start.value) end.value = addMonths(start.value,3); });
  input(form,"Appeals close in WAT","appeals",{type:"datetime-local",required:""});
  input(form,"Approved consent version","consentVersion",{required:"",maxlength:"64"});
  input(form,"Published rules or approval reference","rulesRef",{required:"",maxlength:"160"});
  input(form,"Minimum published qualifying score (%)","minimumComposite",{type:"number",min:"0",max:"100",required:""});
  const defaults = [
    ["junior","Junior classes","Primary 4, Primary 5, Primary 6","child"],
    ["intermediate","Intermediate classes","JSS 1, JSS 2, JSS 3","early-teen"],
    ["senior","Senior classes","SS 1, SS 2, SS 3","older-teen"]
  ];
  for (const [key,label,value] of defaults) {
    input(form,label + " (comma-separated roster labels; leave blank to omit)",key,{value,maxlength:"480"});
  }
  form.append(node("button","Save school qualifier",{type:"submit"}));
  disclosure.append(form);
  panel.append(disclosure);
  submit(form,async values => {
    const categories = Object.fromEntries(defaults.flatMap(([key,,,band]) => {
      const classes = values[key].split(",").map(s => s.trim()).filter(Boolean);
      return classes.length ? [[key,{classes,ageBands:[band]}]] : [];
    }));
    const wat = value => new Date(value + ":00+01:00").getTime();
    await api("configure-stage",{title:values.title,kind:"qualifier",schoolAccess:true,
      opensAt:wat(values.opens),closesAt:wat(values.closes),appealUntil:wat(values.appeals),
      minimumComposite:Number(values.minimumComposite),categories,
      consentVersion:values.consentVersion,rulesRef:values.rulesRef,challengeVersion:"qualifier-v1",
      teamBrief:"School qualifying round",mixedBrief:"School qualifying round"});
    await loadStage();
  });
}

function schoolSelection(stage) {
  const panel = section("School access and invigilators");
  const form = node("form");
  const school = input(form,"Approved registered school","schoolId",{tag:"select",required:"",items:[["","Select a school"]]});
  const load = node("button","Load registered schools",{type:"button",class:"secondary"});
  form.append(load);
  let cursor = "";
  load.onclick = async () => {
    load.disabled = true;
    try {
      const result = await api("registered-schools",{cursor});
      for (const row of result.schools) {
        if (![...school.options].some(option => option.value === row.id)) school.append(node("option",
          row.name + (row.state ? " · " + row.state : ""),{value:row.id}));
      }
      cursor = result.nextCursor;
      load.textContent = cursor ? "Load more schools" : "Refresh registered schools";
    } catch (error) { message(error.message,true); }
    finally { load.disabled = false; }
  };
  panel.append(node("p","School signup and school approval use the existing SpeakOut portal."));
  input(form,"Approved zone identifier","zone",{required:""});
  input(form,"Approved state identifier","state",{required:""});
  input(form,"Approved LGA identifier","lga",{required:""});
  form.append(node("button","Grant school access",{type:"submit"}));
  panel.append(form);
  submit(form,async values => {
    await api("activate-school",{schoolId:values.schoolId,active:true,locations:[values.zone,values.state,values.lga].map(s => s.trim())});
    message("School access granted. Verified students can find the programme when scheduled.");
  });
  button(panel,"Revoke selected school access",async () => {
    if (!school.value) throw new Error("Select a school first.");
    if (!window.confirm("Revoke access for this school and its students?")) return;
    await api("activate-school",{schoolId:school.value,active:false});
    message("School access revoked.");
  });
  const directory = node("div");
  button(panel,"Manage selected school’s invigilators",async () => {
    if (!school.value) throw new Error("Select a school first.");
    const schoolId = school.value;
    const data = await api("invigilator-roster",{schoolId});
    directory.replaceChildren(node("h3","Invigilators · " + school.selectedOptions[0].textContent));
    for (const row of data.invigilators) {
      const card = node("article");
      const current = node("p",row.active ? "Assigned" : "Available");
      card.append(node("h4",row.name),current);
      const control = node("button",row.active ? "Revoke invigilator" : "Assign invigilator",{type:"button",class:"secondary"});
      control.onclick = async () => {
        control.disabled = true;
        try {
          const updated = await api("assign-invigilator",{schoolId,invigilator:row.id,active:!row.active});
          row.active = updated.active;
          current.textContent = row.active ? "Assigned" : "Available";
          control.textContent = row.active ? "Revoke invigilator" : "Assign invigilator";
        } catch (error) { message(error.message,true); }
        finally { control.disabled = false; }
      };
      card.append(control);
      directory.append(card);
    }
    if (!data.invigilators.length) directory.append(node("p","No approved school staff accounts are available."));
    if (data.truncated) directory.append(node("p","This view shows the first matching staff accounts."));
  });
  school.onchange = () => { directory.replaceChildren(); };
  panel.append(directory);
  const direct = node("form");
  input(direct,"Approved staff account ID","invigilator",{required:"",maxlength:"100"});
  input(direct,"Assignment status","action",{tag:"select",items:[["grant","Assign"],["revoke","Revoke"]]});
  direct.append(node("button","Save invigilator assignment",{type:"submit"}));
  panel.append(direct);
  submit(direct,async values => {
    if (!school.value) throw new Error("Select a school first.");
    const result = await api("assign-invigilator",{schoolId:school.value,invigilator:values.invigilator.trim(),active:values.action === "grant"});
    directory.replaceChildren();
    message(result.active ? "Invigilator assigned." : "Invigilator revoked.");
  });
  structuredAction(panel,"Register an assigned invigilator’s device","device",{
    schoolId:stage.schools?.[0] || "",invigilator:"",deviceId:"",active:true
  });
}

function materialSettings(stage) {
  const panel = section("Study materials");
  const list = node("ul");
  function paint(items) {
    list.replaceChildren();
    for (const item of items) {
      const entry = node("li");
      entry.append(node("a",item.title,{href:item.href}));
      if (item.id !== "starter-guide") button(entry,"Remove",async () => {
        const result = await api("study-material",{materialId:item.id,remove:true});
        paint(result.materials);
      });
      list.append(entry);
    }
  }
  paint(stage.materials || []);
  panel.append(list);
  const form = node("form");
  input(form,"Material title","title",{required:"",maxlength:"120"});
  input(form,"Website page or PDF path","href",{required:"",maxlength:"200",placeholder:"/learning-resource-catalog.html"});
  form.append(node("button","Publish study material",{type:"submit"}));
  panel.append(form);
  submit(form,async values => {
    const result = await api("study-material",{...values,materialId:crypto.randomUUID()});
    paint(result.materials);
    form.reset();
    message("Study material added.");
  });
}

function programmeHome(data) {
  const panel = section("Prepare for your exam");
  if (data.category) panel.append(node("p","Your category · " + data.category));
  const list = node("ul");
  for (const item of data.materials) {
    const entry = node("li");
    entry.append(node("a",item.title,{href:item.href}));
    list.append(entry);
  }
  panel.append(list);
  if (data.forms.length) {
    const heading = section("Available supervised exams");
    data.forms.forEach((id,index) => {
      const row = node("p");
      row.append(node("a","Open exam form " + (index+1),{href:"exams.html?exam=" + encodeURIComponent(id)}));
      heading.append(row);
    });
  } else if (data.category) panel.append(node("p",data.canSit ?
    "Your school is still preparing your exam forms." : "Study materials are available now. Exams open on the programme start date."));
}

function administration(stage) {
  const admins = section("National programme administration");
  const schoolId = stage?.schools?.[0] || "";
  if (!stage || stage.status === "draft") stageSetup(admins);
  structuredAction(admins,"Edition activation","edition",{title:"",active:false,approvalRef:""});
  structuredAction(admins,"Geographic activation","location",{locationId:"",level:"zone",parent:"",label:"",active:false,sourceRef:""});
  structuredAction(admins,"Configure stage","configure-stage",{
    title:"",kind:"championship",opensAt:0,closesAt:0,appealUntil:0,minimumComposite:0,weights:{cbt:50,team:30,collaboration:20},
    categories:{junior:{classes:["Primary 4","Primary 5","Primary 6"],ageBands:["child"]}},
    consentVersion:"",rulesRef:"",challengeVersion:"",teamBrief:"",mixedBrief:""
  });
  admins.append(node("p","Enter scheduling timestamps as UTC epoch milliseconds."));
  if (stage?.schoolAccess) {
    schoolSelection(stage);
    materialSettings(stage);
  } else structuredAction(admins,"Set school activation","activate-school",{schoolId,active:false,locations:["zone-id","state-id","lga-id"]});
  if (stage?.deliveryEnabled === false) {
    admins.append(node("p","Programme setup is open. Scheduling, CBT delivery and results release are paused."));
    return;
  }
  structuredAction(admins,"Advance stage","advance",{to:stage ? ({draft:"scheduled",scheduled:"open",open:"closed",closed:"reviewed",reviewed:"released"}[stage.status] || "") : ""});
  structuredAction(admins,"Bind equivalent CBT forms","bind-forms",{schoolId,category:"junior",slot1:"",slot2:"",equivalenceReviewed:false,equivalenceRef:""});
  structuredAction(admins,"Assign mixed-school group","group",{groupId:"",supervisor:"",members:["",""]});
  structuredAction(admins,"Assign independent reviewers","assign",{kind:"team",target:schoolId,observers:["",""],moderator:""});
  structuredAction(admins,"Seal school results","seal-school",{schoolId,incompleteReviewed:false});
  structuredAction(admins,"Resolve appeal","resolve-appeal",{candidateId:"",noConflict:false,outcome:"dismissed",decision:""});
  structuredAction(admins,"Correct a sustained collaboration appeal","correct-collaboration",{candidateId:"",noConflict:false,
    scores:{listening:0,contribution:0,inclusion:0,sharedResponsibility:0,constructiveDisagreement:0,adaptability:0},reason:""});
  structuredAction(admins,"Review talent development nomination","review-referral",{candidateId:"",decision:"follow-up",reason:""});
}

async function loadStage() {
  workspace.replaceChildren();
  workspace.hidden = false;
  let stage;
  try { stage = await api("context"); }
  catch (error) {
    if (role === "super_admin" && error.status === 404) {
      administration({status:"draft",deliveryEnabled:false});
      message("Configure this edition and stage.");
      return;
    }
    message(error.message,true);
    return;
  }
  message(stage.title + " · " + stage.status);
  if (role === "super_admin") administration(stage);
  if (["school","school_admin"].includes(role) && !stage.schoolAccess) schoolWorkspace(stage);
  if (stage.schoolAccess && (role === "student" || ["teacher","school","school_admin"].includes(role))) {
    const home = await api("programme-home");
    programmeHome(home);
    if (home.canSit && role !== "student") invigilation(stage);
    if (["school","school_admin"].includes(role)) {
      const devices = section("Supervised devices");
      structuredAction(devices,"Register an assigned invigilator’s device","device",{deviceId:"",invigilator:"",active:true});
    }
    return;
  }
  if (["teacher","school","school_admin"].includes(role) && stage.status === "open") invigilation(stage);
  if (["teacher","school","school_admin"].includes(role)) await assessors();
  if (role === "student") {
    const panel = section("Discovery Passport");
    passport(panel,await api("passport"),"");
  }
  if (role === "parent") {
    const panel = section("Linked candidate");
    const form = node("form");
    input(form,"Linked candidate account ID","candidateId",{required:"",maxlength:"100"});
    form.append(node("button","Open private passport",{type:"submit"}));
    panel.append(form);
    const details = node("div");
    panel.append(details);
    submit(form,async ({candidateId}) => passport(details,await api("passport",{candidateId}),candidateId));
  }
}

submit(context,async values => {
  scope = {editionId:values.editionId.trim(),stageId:values.stageId.trim()};
  await loadStage();
});

requireRoles(Object.keys(dashboards),async (_user,profile) => {
  role = profile.role;
  byId("dashboard").href = dashboards[role] || "portal.html";
  context.hidden = false;
  message("Enter the edition and stage identifiers supplied by your programme coordinator.");
  if (!["student","school","school_admin","teacher"].includes(role)) return;
  const directory = byId("programmes");
  let cursor = "";
  const loadProgrammes = async () => {
    const data = await api("my-programmes",{cursor});
    directory.hidden = false;
    if (!cursor) directory.replaceChildren(node("h2","My school programmes"));
    for (const programme of data.programmes || []) {
      button(directory,programme.title,async () => {
        scope = {editionId:programme.editionId,stageId:programme.stageId};
        context.elements.editionId.value = scope.editionId;
        context.elements.stageId.value = scope.stageId;
        await loadStage();
      });
    }
    if (!cursor && !data.programmes?.length && !data.nextCursor) {
      directory.append(node("p","No school qualifying programme is available to your account."));
    }
    cursor = data.nextCursor;
    if (cursor) button(directory,"Load more school programmes",loadProgrammes);
  };
  try { await loadProgrammes(); } catch (error) { message(error.message,true); }
});
