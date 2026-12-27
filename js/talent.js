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
let helpId = 0;

function node(tag, content, attributes = {}) {
  const element = document.createElement(tag);
  if (content != null) element.textContent = content;
  Object.entries(attributes).forEach(([key,value]) => element.setAttribute(key,value));
  return element;
}
function message(value,error = false) {
  if (error && /(?:Talent Discovery|SpeakOut Exams) is not available on this deployment\./i.test(String(value))) {
    status.textContent = "Official school assessments are not active on this deployment yet. You can still use the free study and practice resources.";
    const link = document.createElement("a");
    link.href = "talent-study.html";
    link.textContent = " Open study and practice";
    status.append(link);
    status.removeAttribute("data-error");
    return;
  }
  status.textContent = value;
  status.toggleAttribute("data-error",error);
}
function api(action, data = {}) {
  return platformRequest("/v1/talent/" + action,{...scope,...data});
}
function section(label) {
  const panel = node("article",null,{class:"talent-panel"});
  if (label) panel.append(node("h2",label));
  workspace.append(panel);
  return panel;
}
function input(form, label, name, options = {}) {
  const wrapper = node("label",label);
  const {tag = "input", items, help, ...attrs} = options;
  const field = node(tag,null,{name,...attrs});
  if (items) items.forEach(([value,label]) => field.append(node("option",label,{value})));
  wrapper.append(field);
  if (help) {
    const id = "field-help-" + ++helpId;
    field.setAttribute("aria-describedby",id);
    wrapper.append(node("small",help,{id,class:"talent-help"}));
  }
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
    const local = form.querySelector(".talent-form-feedback");
    if (local) local.textContent = "";
    try { await fn(Object.fromEntries(new FormData(form))); }
    catch (error) {
      if (local) {
        local.textContent = error.message;
        local.focus();
      } else message(error.message,true);
    }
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
  panel.classList.add("talent-operations");
  panel.prepend(node("p","Institutional management",{class:"talent-card-kicker"}));
  panel.append(node("p","Manage your verified delegation, permissions and school results."));
  if (stage.nationalPolicy && stage.kind === "championship") {
    const qualified = node("ul",null,{"aria-live":"polite"});
    button(panel,"View school qualifiers",async () => {
      const {categories} = await api("qualification");
      qualified.replaceChildren(...Object.entries(categories).map(([category,{status,candidates}]) =>
        node("li",category + " · " + (status === "qualified" ? candidates.join(", ") :
          status === "tied" ? "Tie at the qualification cutoff. Refer this to programme administration." :
          status === "review" ? "Released evidence requires programme review before advancement." :
          status === "unqualified" ? "No candidate from this school is within the approved advancement quota." :
          "Insufficient eligible candidates for the approved quota."))));
    });
    panel.append(qualified);
  }
  if(stage.nationalRound){
    panel.append(node("p","The system selects the best two from released results at every level. Schools cannot nominate or substitute candidates. Resolve ties and consent changes through formal review."));
    button(panel,"Synchronize system-selected qualifiers",async()=>{
      const result=await api("sync-qualifiers");
      message(result.members.length+" system-selected candidates recorded.");
    });
  } else {
  const form = node("form");
  const fields = node("div");
  const later=stage.nationalRound&&stage.nationalRound.level!=="lga";
  const sizes=later?Array.from({length:Object.values(stage.nationalRound.quotaByCategory).reduce((a,b)=>a+b,0)},(_,i)=>[String(i+1),String(i+1)+" students"]):[["2","2 students"],["4","4 students"],["6","6 students"]];
  if(stage.nationalRound)panel.append(node("p","Advance only candidates selected by the released results and the approved geographic round. Complete current permission and assent; nominations cannot replace a tied or withdrawn candidate."));
  const size = input(form,"Delegation size","size",{tag:"select",items:sizes});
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
  }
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
  if(!stage.controlledNational)structuredAction(panel,"Approve or revoke a supervised device","device",{deviceId:"",invigilator:"",active:true});
}

function invigilation(stage) {
  const panel = section("Supervised CBT admission");
  panel.classList.add("talent-operations");
  panel.prepend(node("p","Invigilator control centre",{class:"talent-card-kicker"}));
  panel.append(node("p","Verify the candidate, approved device and consent before issuing an admission code."));
  const form = node("form");
  input(form,"Candidate account ID","candidateId",{required:"",maxlength:"100"});
  input(form,stage.controlledNational?"Equivalent exam form (one official sitting)":"Attempt","slot",{tag:"select",items:stage.controlledNational?[["1","Form one"],["2","Form two"]]:[["1","Attempt one"],["2","Attempt two"]]});
  input(form,"Approved device identifier","deviceId",{required:"",maxlength:"100"});
  input(form,"I am supervising this candidate on the approved device","supervised",{type:"checkbox",required:""});
  if(stage.controlledNational)input(form,"I have checked the candidate’s identity in person at the approved examination venue","identityChecked",{type:"checkbox",required:""});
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
  const output = node("div",null,{role:"status",class:"talent-admission-result"});
  panel.append(form,output);
  submit(form,async values => {
    const result = await api("admit",{
      candidateId:values.candidateId.trim(),deviceId:values.deviceId.trim(),slot:Number(values.slot),physicallySupervised:values.supervised === "on",identityChecked:values.identityChecked === "on",
      ...(stage.schoolAccess ? {ageBand:values.ageBand,guardianOrAdultPermission:values.guardian === "on",
        participantAssent:values.assent === "on",extraMinutes:Number(values.extraMinutes),consentVersion:stage.consentVersion} : {})
    });
    output.replaceChildren(node("p","Admission code issued · valid for five minutes"),node("p","Exam " + result.examId),node("code",result.key),node("p","Share only with the supervised candidate. Do not reuse the code."));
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
  panel.classList.add("talent-passport");
  const heading = node("div",null,{class:"talent-passport-heading"});
  heading.append(node("p","Private achievement portfolio",{class:"talent-card-kicker"}),node("h2","Private Discovery Passport"),node("p","Category " + data.category + " · Approved extra minutes " + data.extraMinutes));
  panel.replaceChildren(heading);
  if (data.forms.length) panel.append(node("a","Open SpeakOut Exams",{href:"exams.html"}));
  if (data.teamBrief) panel.append(node("h3","Build Together"),node("p",data.teamBrief));
  if (data.group) panel.append(node("h3","Beyond Your School · " + data.group.id),node("p",data.group.brief));
  const result = data.result;
  if (result) {
    const scores = node("div",null,{class:"talent-score-grid"});
    for (const [label,value] of [["Independent CBT",result.cognitive],["Championship score",result.composite]]) {
      const card = node("div",null,{class:"talent-score-card"});
      card.append(node("span",label),node("strong",value == null ? (label === "Independent CBT" ? "Pending" : "Incomplete") : value.toFixed(2)+"%"));
      scores.append(card);
    }
    panel.append(scores,node("h3","Demonstrated skills"));
    const domains = node("ul",null,{class:"talent-domain-list"});
    Object.entries(result.domains).forEach(([domain,mark]) => {
      const item = node("li");
      item.append(node("strong",domain),node("span",mark.points+"/"+mark.maximum));
      if (Number.isFinite(mark.points) && Number.isFinite(mark.maximum) && mark.maximum > 0 && mark.points >= 0 && mark.points <= mark.maximum) {
        item.append(node("progress",null,{value:mark.points,max:mark.maximum,"aria-label":domain+" score"}));
      }
      domains.append(item);
    });
    panel.append(domains);
    if (result.rank != null) panel.append(node("p","Category rank " + result.rank,{class:"talent-category"}));
    if (result.awards.length) {
      const awards = node("ul",null,{class:"talent-awards"});
      result.awards.forEach(award => awards.append(node("li",award)));
      panel.append(node("h3","Achievements"),awards);
    }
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

function feedback(form) {
  const notice = node("p","",{class:"talent-form-feedback",role:"status",tabindex:"-1"});
  form.append(notice);
  return notice;
}

function setupPanel(parent,id,label,open = false) {
  const details = node("details",null,{id,class:"talent-step",...(open ? {open:""} : {})});
  details.append(node("summary",label));
  parent.append(details);
  return details;
}

function watInput(epoch) {
  return Number.isFinite(epoch) ? new Date(epoch + 3600000).toISOString().slice(0,16) : "";
}

function editionSetup(panel,edition) {
  const disclosure = setupPanel(panel,"talent-edition",edition ? "Edition details" : "1. Create edition",!edition);
  const form = node("form");
  input(form,"Edition title","title",{required:"",maxlength:"120",value:edition?.title || "",
    ...(edition ? {readonly:""} : {}),placeholder:"SpeakOut Talent Discovery 2027"});
  input(form,"Edition reference","approvalRef",{required:"",minlength:"5",maxlength:"120",value:edition?.approvalRef || "",
    placeholder:"draft-setup",help:"Use an internal reference for a draft. Enter the formal approval reference before activating the edition."});
  if (edition) input(form,"Mark edition active","active",{type:"checkbox",...(edition.active ? {checked:""} : {}),
    help:"Only mark the edition active after programme approval."});
  input(form,"Require the complete school-to-national pathway","nationalPathwayRequired",{type:"checkbox",...(!edition||edition.nationalPathwayRequired?{checked:""}:{}),help:"Once enabled, national championships must follow the approved adjacent rounds; this cannot be downgraded."});
  form.append(node("button",edition ? "Save edition settings" : "Save draft edition",{type:"submit"}));
  feedback(form);
  disclosure.append(form);
  submit(form,async values => {
    await api("edition",{title:values.title.trim(),approvalRef:values.approvalRef.trim(),active:values.active === "on",nationalPathwayRequired:values.nationalPathwayRequired === "on"});
    await loadStage(edition ? "Edition settings saved." : "Edition saved. You can now set the qualifier dates.");
  });
}

function stageSetup(panel,stage,fresh) {
  const disclosure = setupPanel(panel,"talent-dates","Configure school qualifier dates",fresh);
  const form = node("form");
  input(form,"Programme title","title",{required:"",maxlength:"120",value:fresh ? "" : stage.title,
    placeholder:"School competition"});
  const start = input(form,"Opens in WAT","opens",{type:"datetime-local",required:"",value:watInput(stage.opensAt)});
  const end = input(form,"Closes in WAT","closes",{type:"datetime-local",required:"",value:watInput(stage.closesAt),
    help:"Choose the approved closing date, up to 92 days after opening."});
  const appeals = input(form,"Appeals close in WAT","appeals",{type:"datetime-local",required:"",value:watInput(stage.appealUntil),
    help:"Choose a deadline after the exam closes, up to 30 days later."});
  const fromWallTime = value => new Date(value + ":00Z").getTime();
  const addDays = (value,days) => new Date(fromWallTime(value) + days*86400000).toISOString().slice(0,16);
  start.addEventListener("change",() => {
    if (!start.value) return;
    end.value = addMonths(start.value,3);
    setAppeals();
  });
  function setAppeals() {
    if (!end.value) return;
    appeals.min = new Date(fromWallTime(end.value)+60000).toISOString().slice(0,16);
    appeals.max = addDays(end.value,30);
    if (!appeals.value || appeals.value < appeals.min || appeals.value > appeals.max) appeals.value = addDays(end.value,14);
  }
  if (fresh && Date.now() < Date.parse("2027-02-01T00:00:00+01:00")) {
    const preset = node("button","Use February 2027 Keffi pilot dates",{type:"button",class:"secondary"});
    preset.addEventListener("click",() => {
      start.value = "2027-02-01T00:00";
      end.value = "2027-03-01T00:00";
      for (const field of [start,end,appeals]) field.setCustomValidity("");
      setAppeals();
    });
    form.append(preset,node("p","Pilot preset fills dates only. Review the appeal deadline, consent, rules and qualifying score before saving."));
  }
  end.addEventListener("change",setAppeals);
  if (end.value) setAppeals();
  const consent = input(form,"Approved consent version","consentVersion",{required:"",maxlength:"64",
    value:stage.consentVersion || "",placeholder:"consent-v1",
    help:"Enter the version of your consent notice, for example draft-consent-v1 during draft setup."});
  const rules = input(form,"Published rules or approval reference","rulesRef",{required:"",minlength:"5",maxlength:"160",
    value:stage.rulesRef || "",placeholder:"rules-v1",help:"Use the reference or link to the rules document. Enter the qualifying percentage below."});
  input(form,"Minimum published qualifying score (%)","minimumComposite",{type:"number",min:"0",max:"100",
    required:"",value:stage.minimumComposite ?? ""});
  const national = fresh || stage.nationalPolicy === true;
  const defaults = stage.foundationSchool && stage.categories?.foundation ? [
    ["foundation","Foundation primary classes","","child"]
  ] : national ? [
    ["junior","Junior secondary classes","JSS 1, JSS 2, JSS 3, SS 1, SS 2, SS 3","early-teen"],
    ["senior","Senior tertiary classes","100 Level, 200 Level, 300 Level, 400 Level, ND 1, ND 2, HND 1, HND 2","adult"]
  ] : [
    ["junior","Junior classes","Primary 4, Primary 5, Primary 6","child"],
    ["intermediate","Intermediate classes","JSS 1, JSS 2, JSS 3","early-teen"],
    ["senior","Senior classes","SS 1, SS 2, SS 3","older-teen"]
  ];
  for (const [key,label,value] of defaults) {
    input(form,label + " (comma-separated roster labels; leave blank to omit)",key,{
      value:fresh ? value : stage.categories?.[key]?.classes?.join(", ") || "",maxlength:"480"});
  }
  form.append(node("button","Save school qualifier",{type:"submit"}));
  feedback(form);
  disclosure.append(form);
  const invalid = (field,text) => {
    field.setCustomValidity(text);
    field.reportValidity();
    field.focus();
    return false;
  };
  for (const field of [start,end,appeals,consent,rules]) {
    field.addEventListener("input",() => {
      field.setCustomValidity("");
      if (field === start || field === end) {
        end.setCustomValidity("");
        appeals.setCustomValidity("");
      }
    });
  }
  submit(form,async values => {
    const wat = value => Date.parse(value + ":00+01:00");
    const opensAt = wat(values.opens);
    const closesAt = wat(values.closes);
    const appealUntil = wat(values.appeals);
    if (opensAt <= Date.now()) return invalid(start,"Choose a future opening date and time in WAT.");
    if (closesAt <= opensAt) return invalid(end,"The closing time must be after the opening time.");
    if (closesAt - opensAt > 92*86400000) return invalid(end,"Choose a closing date within 92 days of opening.");
    if (appealUntil <= closesAt || appealUntil - closesAt > 30*86400000) {
      return invalid(appeals,"Choose an appeals deadline after the exam closes and within 30 days.");
    }
    if (/^(yes|no)$/i.test(values.consentVersion.trim())) return invalid(consent,"Enter a notice version such as consent-v1.");
    if (/^\d+%?$/.test(values.rulesRef.trim())) return invalid(rules,"Enter a rules document reference or link.");
    const categories = Object.fromEntries(defaults.flatMap(([key,,,band]) => {
      const classes = values[key].split(",").map(s => s.trim()).filter(Boolean);
      const ageBands = stage.categories?.[key]?.ageBands ?? (national ? (key === "junior" ? ["early-teen","older-teen"] : ["older-teen","adult"]) : [band]);
      return classes.length ? [[key,{classes,ageBands}]] : [];
    }));
    for (const [key,category] of Object.entries(stage.categories || {})) {
      if (!defaults.some(([known]) => known === key)) categories[key] = category;
    }
    await api("configure-stage",{title:values.title.trim(),kind:"qualifier",schoolAccess:true,
      ...(national ? {nationalPolicy:true} : {}),
      ...(stage.foundationSchool ? {foundationSchool:stage.foundationSchool} : {}),
      opensAt,closesAt,appealUntil,minimumComposite:Number(values.minimumComposite),categories,
      ...(stage.weights ? {weights:stage.weights} : {}),
      consentVersion:values.consentVersion.trim(),rulesRef:values.rulesRef.trim(),
      challengeVersion:stage.challengeVersion || "qualifier-v1",
      teamBrief:stage.teamBrief || "School qualifying round",mixedBrief:stage.mixedBrief || "School qualifying round"});
    await loadStage("Qualifier saved. Select the schools that will take part.");
  });
}

function schoolSelection(panel,stage) {
  panel.id = "talent-schools";
  panel.append(node("h2","3. Schools and invigilators"));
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
  const schoolFeedback = feedback(form);
  panel.append(form);
  submit(form,async values => {
    await api("activate-school",{schoolId:values.schoolId,active:true,locations:[values.zone,values.state,values.lga].map(s => s.trim())});
    schoolFeedback.textContent = "School access granted. Verified students can find the programme when scheduled.";
  });
  button(panel,"Revoke selected school access",async () => {
    if (!school.value) throw new Error("Select a school first.");
    if (!window.confirm("Revoke access for this school and its students?")) return;
    await api("activate-school",{schoolId:school.value,active:false});
    message("School access revoked.");
  });
  const directory = node("div");
  panel.append(node("h3","Assign invigilators"));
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
  const directFeedback = feedback(direct);
  panel.append(direct);
  submit(direct,async values => {
    if (!school.value) throw new Error("Select a school first.");
    const result = await api("assign-invigilator",{schoolId:school.value,invigilator:values.invigilator.trim(),active:values.action === "grant"});
    directory.replaceChildren();
    directFeedback.textContent = result.active ? "Invigilator assigned." : "Invigilator revoked.";
  });
  const device = node("form");
  device.append(node("h3","Register a supervised device"));
  input(device,"Assigned invigilator account ID","invigilator",{required:"",maxlength:"100"});
  input(device,"Device identifier","deviceId",{required:"",maxlength:"100"});
  if(stage.controlledNational)input(device,"Approved examination venue ID","venueId",{required:"",maxlength:"100"});
  input(device,"Allow this device","active",{type:"checkbox",checked:""});
  device.append(node("button","Save device",{type:"submit"}));
  const deviceFeedback = feedback(device);
  panel.append(device);
  submit(device,async values => {
    if (!school.value) throw new Error("Select a school first.");
    await api("device",{schoolId:school.value,invigilator:values.invigilator.trim(),
      deviceId:values.deviceId.trim(),...(stage.controlledNational?{venueId:values.venueId.trim()}:{}),active:values.active === "on"});
    deviceFeedback.textContent = "Device settings saved.";
  });
}

function materialSettings(stage,panel) {
  panel.id = "talent-materials";
  panel.append(node("h2","4. Preparation and exam forms"),node("h3","Study materials"));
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
  const materialFeedback = feedback(form);
  panel.append(form);
  submit(form,async values => {
    const result = await api("study-material",{...values,materialId:crypto.randomUUID()});
    paint(result.materials);
    form.reset();
    materialFeedback.textContent = "Study material added.";
  });
}

function programmeHome(data) {
  const panel = section("Learning centre");
  panel.classList.add("talent-learning");
  if (data.category) panel.append(node("p","Your category · " + data.category,{class:"talent-category"}));
  panel.append(node("p","Build your confidence with the approved preparation resources."));
  const list = node("ul",null,{class:"talent-resource-grid"});
  for (const item of data.materials) {
    const entry = node("li");
    const link = node("a",null,{href:item.href});
    link.append(node("span","Study resource",{class:"talent-card-kicker"}),node("strong",item.title),node("span","Open resource →",{class:"talent-card-action"}));
    entry.append(link);
    list.append(entry);
  }
  panel.append(list);
  if (!data.materials.length) panel.append(node("p","No study resources have been added yet."));
  const exams = section("Discovery Challenge");
  exams.classList.add("talent-learning");
  exams.append(node("p","Supervised assessments · Follow your school invigilator’s instructions."));
  if (data.forms.length) {
    const forms = node("ul",null,{class:"talent-resource-grid"});
    data.forms.forEach((id,index) => {
      const row = node("li");
      const link = node("a",null,{href:"exams.html?exam=" + encodeURIComponent(id)});
      link.append(node("span","Assessment "+(index+1),{class:"talent-card-kicker"}),node("strong","Open exam form " + (index+1)),node("span","Continue to Exams →",{class:"talent-card-action"}));
      row.append(link);
      forms.append(row);
    });
    exams.append(forms);
  } else if (data.category) exams.append(node("p",data.canSit ?
    "Your school is still preparing your exam forms." : "Study materials are available now. Exams open on the programme start date.",{class:"talent-empty"}));
}

function administration(stage) {
  const admins = section("Programme setup");
  admins.classList.add("talent-operations");
  admins.prepend(node("p","National administration centre",{class:"talent-card-kicker"}));
  const overview = node("div",null,{class:"talent-score-grid"});
  for (const [label,value] of [["Programme status",stage.status],["Schools linked",stage.schools?.length ?? 0],["Delivery",stage.deliveryEnabled === false ? "Paused" : stage.deliveryEnabled === true ? "Enabled" : "Not reported"]]) {
    const card = node("div",null,{class:"talent-score-card"});
    card.append(node("span",label),node("strong",String(value)));
    overview.append(card);
  }
  admins.append(overview);
  const fresh = stage.status === "unconfigured";
  const schoolId = stage.schools?.[0] || "";
  const progress = node("ol",null,{class:"talent-progress","aria-label":"Programme setup progress"});
  const steps = [
    ["Edition",!!stage.edition],
    ["Qualifier",!fresh],
    ["Schools and invigilators",!!stage.schools?.length],
    ["Preparation and exam forms",false],
    ["Review",false]
  ];
  const completed = !stage.edition ? 0 : fresh ? 1 : stage.schools?.length ? 3 : 2;
  steps.forEach(([label,saved],index) => {
    const item = node("li",label + (saved ? " · Saved" : ""));
    if (index === completed) item.setAttribute("aria-current","step");
    progress.append(item);
  });
  admins.append(progress);
  editionSetup(admins,stage.edition);
  if (!stage.edition) {
    admins.append(node("p","Save the edition to unlock the qualifier settings."));
    return;
  }
  if (fresh || (stage.status === "draft" && stage.schoolAccess && !stage.schools?.length)) {
    stageSetup(admins,stage,fresh);
  }
  const geography = setupPanel(admins,"talent-geography","Approved geographic pathways");
  const region = node("form");
  const regionLevel = input(region,"Geographic level","level",{tag:"select",items:[["zone","Zone"],["state","State"],["lga","LGA"]]});
  input(region,"Location identifier","locationId",{required:"",maxlength:"100"});
  input(region,"Location name","label",{required:"",maxlength:"100"});
  const parent = input(region,"Parent identifier","parent",{maxlength:"100",help:"For a state, enter the zone identifier. For an LGA, enter the state identifier."});
  parent.parentElement.hidden = true;
  regionLevel.addEventListener("change",() => {
    const needsParent = regionLevel.value !== "zone";
    parent.parentElement.hidden = !needsParent;
    parent.required = needsParent;
  });
  input(region,"Geographic source reference","sourceRef",{required:"",minlength:"5",maxlength:"160"});
  input(region,"Mark this location active","active",{type:"checkbox"});
  region.append(node("button","Save geographic pathway",{type:"submit"}));
  const regionFeedback = feedback(region);
  geography.append(region);
  submit(region,async values => {
    await api("location",{...values,locationId:values.locationId.trim(),parent:values.parent.trim(),active:values.active === "on"});
    regionFeedback.textContent = "Geographic pathway saved.";
  });
  const advanced = setupPanel(admins,"talent-advanced","Advanced settings");
  structuredAction(advanced,"Configure stage","configure-stage",{
    title:"",kind:"championship",nationalPolicy:true,qualifierStageId:"",nationalRound:null,opensAt:0,closesAt:0,appealUntil:0,minimumComposite:0,weights:{cbt:50,team:30,collaboration:20},
    categories:{junior:{classes:["JSS 1","JSS 2","JSS 3","SS 1","SS 2","SS 3"],ageBands:["early-teen","older-teen"]},senior:{classes:["100 Level","200 Level","300 Level","400 Level","ND 1","ND 2","HND 1","HND 2"],ageBands:["older-teen","adult"]}},
    consentVersion:"",rulesRef:"",challengeVersion:"",teamBrief:"",mixedBrief:""
  });
  advanced.append(node("p","For a national championship, enter the qualifying stage ID from this edition. Foundation setup requires kind qualifier, schoolAccess true, nationalPolicy false, foundationSchool set to the approved school ID, and a single foundation category with primary roster classes and the child age band. For staged national progression, replace nationalRound:null with the approved object: level (lga, state, zone or national), scopeId (null for national), sourceStageIds, quotaByCategory, approvalRef, institutionalAcceptanceRef and reviewed:true. Every round advances exactly two eligible candidates per category from the immediately preceding geographic scope. Results are system-selected; cutoff ties pause advancement. Leave qualifierStageId blank for later rounds. Advanced timestamps use UTC epoch milliseconds."));

  if (fresh) return;
  if (stage.schoolAccess) {
    schoolSelection(section(),stage);
    materialSettings(stage,section());
  } else structuredAction(advanced,"Set school activation","activate-school",{schoolId,active:false,locations:["zone-id","state-id","lga-id"]});
  if(stage.controlledNational){
    structuredAction(advanced,"Authorize supervised exam venue","venue",{schoolId,venueId:"",kind:"school-ict",label:"",approvalRef:"",active:true});
    structuredAction(advanced,"Assign approved invigilator","assign-invigilator",{schoolId,invigilator:"",active:true});
    structuredAction(advanced,"Register device at approved venue","device",{schoolId,deviceId:"",invigilator:"",venueId:"",active:true});
    if(stage.nationalRound)structuredAction(advanced,"Synchronize system-selected qualifiers","sync-qualifiers",{schoolId});
  }
  const review = section("5. Review");
  review.id = "talent-review";
  const formatted = new Intl.DateTimeFormat("en-NG",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"});
  if(stage.nationalRound)review.append(node("p","Round: "+(stage.nationalRound.level==="zone"?"Regional":stage.nationalRound.level)+" · approved advancement quotas: "+Object.entries(stage.nationalRound.quotaByCategory).map(([key,value])=>key+" "+value).join(", ")));
  review.append(node("p",stage.title + " · " + stage.status),node("p",
    formatted.format(stage.opensAt) + " to " + formatted.format(stage.closesAt) + " WAT"),
    node("p","Schools linked: " + (stage.schools?.length || 0)));
  if (stage.status === "draft" && !stage.schools?.length) {
    review.append(node("p","Confirm the consent and rules references before linking a school. Linking a school locks the qualifier settings."));
  }
  if (stage.deliveryEnabled === false) {
    review.append(node("p","Programme setup is open. Scheduling, CBT delivery and results release are paused."));
    return;
  }
  structuredAction(review,"Advance stage","advance",{to:({draft:"scheduled",scheduled:"open",open:"closed",closed:"reviewed",reviewed:"released"}[stage.status] || "")});
  const forms = document.getElementById("talent-materials") || advanced;
  const bind = node("form");
  bind.append(node("h3","Bind equivalent CBT forms"));
  input(bind,"School identifier","schoolId",{required:"",value:schoolId,maxlength:"100"});
  input(bind,"Category","category",{tag:"select",required:"",items:Object.keys(stage.categories || {}).map(key => [key,key])});
  input(bind,"First approved form identifier","slot1",{required:"",maxlength:"100"});
  input(bind,"Second approved form identifier","slot2",{required:"",maxlength:"100"});
  input(bind,"Equivalence review reference","equivalenceRef",{required:"",minlength:"5",maxlength:"160"});
  input(bind,"The two forms passed equivalence review","reviewed",{type:"checkbox",required:""});
  bind.append(node("button","Save exam form assignment",{type:"submit"}));
  const bindFeedback = feedback(bind);
  forms.append(bind);
  submit(bind,async values => {
    const {reviewed,...payload} = values;
    await api("bind-forms",{...payload,equivalenceReviewed:reviewed === "on"});
    bindFeedback.textContent = "Exam form assignment saved.";
  });
  if(!stage.controlledNational){
  structuredAction(advanced,"Assign mixed-school group","group",{groupId:"",supervisor:"",members:["",""]});
  structuredAction(advanced,"Assign independent reviewers","assign",{kind:"team",target:schoolId,observers:["",""],moderator:""});
  }
  structuredAction(advanced,"Seal school results","seal-school",{schoolId,incompleteReviewed:false});
  structuredAction(advanced,"Resolve appeal","resolve-appeal",{candidateId:"",noConflict:false,outcome:"dismissed",decision:""});
  if(!stage.controlledNational)structuredAction(advanced,"Correct a sustained collaboration appeal","correct-collaboration",{candidateId:"",noConflict:false,
    scores:{listening:0,contribution:0,inclusion:0,sharedResponsibility:0,constructiveDisagreement:0,adaptability:0},reason:""});
  structuredAction(advanced,"Review talent development nomination","review-referral",{candidateId:"",decision:"follow-up",reason:""});

}

let stageLoadVersion = 0;
async function loadStage(success = "") {
  const version = ++stageLoadVersion;
  document.dispatchEvent(new CustomEvent("talent:programme-schedule",{detail:null}));
  workspace.replaceChildren();
  workspace.hidden = false;
  let stage;
  try { stage = await api("context"); }
  catch (error) {
    if (version === stageLoadVersion) message(error.message,true);
    return;
  }
  if (version !== stageLoadVersion) return;
  if (Number.isFinite(stage.opensAt) && Number.isFinite(stage.closesAt)) {
    const format = new Intl.DateTimeFormat("en-NG",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"});
    document.dispatchEvent(new CustomEvent("talent:programme-schedule",{detail:{opensAt:stage.opensAt,closesAt:stage.closesAt,status:stage.status}}));
    const schedule = section("Your programme schedule");
    schedule.append(node("p",format.format(stage.opensAt)+" – "+format.format(stage.closesAt)+" WAT"),
      node("p","Programme status: "+stage.status),
      node("p","These are the configured programme dates. Examination admission remains subject to authorized sittings."));
  }
  message(success || (stage.status === "unconfigured"
    ? (stage.edition ? "Set the qualifier dates to continue." : "Create the edition to start setup.")
    : stage.title + " · " + stage.status));
  if (role === "super_admin") {
    administration(stage);
    if (success) {
      const next = byId(stage.status === "unconfigured" ? "talent-dates" : "talent-schools");
      if (next) {
        const heading = next.querySelector("summary,h2");
        heading.tabIndex = -1;
        heading.focus();
      }
    }
    return;
  }
  if (["school","school_admin"].includes(role) && !stage.schoolAccess) schoolWorkspace(stage);
  if ((stage.schoolAccess || (stage.nationalRound && ["scheduled","open"].includes(stage.status))) && (role === "student" || ["teacher","school","school_admin"].includes(role))) {
    const home = await api("programme-home");
    programmeHome(home);
    if (home.canSit && role !== "student") invigilation(stage);
    if (!stage.controlledNational && ["school","school_admin"].includes(role)) {
      const devices = section("Supervised devices");
      structuredAction(devices,"Register an assigned invigilator’s device","device",{deviceId:"",invigilator:"",...(stage.controlledNational?{venueId:""}:{}),active:true});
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
  message(role === "super_admin"
    ? "Choose identifiers for a new programme or enter the identifiers of an existing one."
    : "Enter the edition and stage identifiers supplied by your programme coordinator.");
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

