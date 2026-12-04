import { requireRoles } from "../launch-role-guard.js";
import { platformRequest } from "./platform-api.js";

const dashboards = {
  school:"school-dashboard.html", school_admin:"school-dashboard.html", teacher:"teacher-dashboard.html",
  student:"student-dashboard.html", parent:"parent-dashboard.html", super_admin:"admin-dashboard.html"
};
const staffRoles = new Set(["school","school_admin","teacher"]);
const byId = id => document.getElementById(id);
const status = byId("status");
const workspace = byId("workspace");
const detail = byId("detail");
const centralForm = byId("central-school");
let role;
let schoolId;
let childId;
let attempt;
let stopMonitor;
let viewGeneration = 0;

function el(tag, content, attributes = {}) {
  const node = document.createElement(tag);
  if (content != null) node.textContent = content;
  for (const [key, val] of Object.entries(attributes)) node.setAttribute(key, val);
  return node;
}

function message(value, error = false) {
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
  status.toggleAttribute("data-error", error);
}

function api(action, payload = {}) {
  return platformRequest("/v1/exams/" + action, role === "super_admin" ? {...payload, schoolId} : payload);
}

function action(label, fn, primary = false) {
  const button = el("button", label, {type:"button", class:primary ? "" : "secondary"});
  button.addEventListener("click", async () => {
    button.disabled = true;
    try { await fn(); }
    catch (error) { message(error.message, true); }
    finally { button.disabled = false; }
  });
  return button;
}

function handleForm(form, submit) {
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try { await submit(new FormData(form)); }
    catch (error) { message(error.message, true); }
    finally { button.disabled = false; }
  });
}

function field(form, label, name, attributes = {}, tag = "input") {
  const wrapper = el("label", label);
  const input = el(tag, null, {name, required:"", ...attributes});
  wrapper.append(input);
  form.append(wrapper);
  return input;
}

function group(parent, ...children) {
  const row = el("div", null, {class:"actions"});
  row.append(...children);
  parent.append(row);
}

function resetDetail(force = false) {
  if (attempt && !force && !window.confirm("Leave this attempt? Answers awaiting sync will be lost.")) return false;
  if (attempt) clearTimeout(attempt.saveTimer);
  attempt = null;
  stopMonitor?.();
  stopMonitor = null;
  viewGeneration++;
  detail.replaceChildren();
  detail.hidden = true;
  delete document.body.dataset.report;
  return true;
}

function showDetail(title) {
  detail.append(el("h2", title, {tabindex:"-1"}));
  detail.hidden = false;
  detail.firstElementChild.focus();
}

function formatTime(ms) {
  return new Date(ms).toLocaleString();
}

function makeBankTools() {
  const panel = el("article");
  panel.append(el("h2","Question banks"), el("p","Import an Academy-style JSON array. Answer indices start at zero. For true/false use 0 for True and 1 for False. Talent Discovery forms use objective questions with a domain: abstract, numerical, creative, verbal, socialJudgment or leadership."));
  const form = el("form");
  field(form, "Bank name", "title", {maxlength:"120"});
  const json = field(form, "Questions in JSON", "questions", {maxlength:"180000", spellcheck:"false"}, "textarea");
  panel.append(form);
  const fileLabel = el("label", "Or load a JSON file");
  const file = el("input", null, {type:"file", accept:".json,application/json"});
  fileLabel.append(file);
  form.append(fileLabel);
  file.addEventListener("change", async () => {
    const selected = file.files[0];
    if (!selected) return;
    if (selected.size > 180000) { message("Choose a JSON file under 180 KB.", true); return; }
    try { json.value = await selected.text(); }
    catch { message("Could not read the selected file.", true); }
    finally { file.value = ""; }
  });
  const example = el("details");
  example.append(el("summary","Show import format"), el("pre",JSON.stringify([
    {question:"Which number is even?",options:["3","4"],answer:1,domain:"numerical"},
    {type:"multiple",question:"Select the even numbers.",options:["2","3","6"],correct:[0,2],points:2},
    {type:"true_false",question:"A triangle has three sides.",answer:0},
    {type:"theory",question:"Explain your method.",points:4}
  ], null, 2)));
  form.append(example, el("button","Import bank",{type:"submit"}));
  let pending;
  handleForm(form, async values => {
    const raw = values.get("questions");
    let questions;
    try { questions = JSON.parse(raw); }
    catch { throw new Error("Enter a valid JSON array of questions."); }
    const title = values.get("title");
    if (pending?.title !== title || pending?.raw !== raw) pending = {title, raw, bankId:crypto.randomUUID()};
    const {bank} = await api("import-bank",{bankId:pending.bankId,title,questions});
    pending = null;
    form.reset();
    message("Question bank imported.");
    return bank;
  });
  return panel;
}

function makeExamForm() {
  const panel = el("article");
  panel.append(el("h2","Create an exam draft"));
  const form = el("form");
  field(form,"Title","title",{maxlength:"120"});
  field(form,"Class level as recorded in the school roster","classLevel",{maxlength:"80"});
  const bankSelect = field(form,"Question bank","bankId",{},"select");
  bankSelect.append(el("option","Load available banks",{value:""}));
  let bankCursor = "";
  const loadBanks = action("Load question banks",async () => {
    const {banks, nextCursor} = await api("banks",{cursor:bankCursor});
    if (!bankCursor) bankSelect.replaceChildren(el("option","Select a bank",{value:""}));
    banks.forEach(bank => bankSelect.append(el("option",bank.title + " (" + bank.count + " questions)",{value:bank.id})));
    bankCursor = nextCursor;
    loadBanks.textContent = bankCursor ? "Load more question banks" : "Refresh question banks";
  });
  form.append(loadBanks);
  field(form,"Opens on this device’s time zone","opensAt",{type:"datetime-local"});
  field(form,"Closes on this device’s time zone","closesAt",{type:"datetime-local"});
  field(form,"Duration in minutes","minutes",{type:"number",min:"1",max:"180"});
  field(form,"Questions per student","count",{type:"number",min:"1",max:"40"});
  const qualifier = el("label","Talent Discovery school qualifying form");
  qualifier.append(el("input",null,{type:"checkbox",name:"programmeDraft"}));
  form.append(qualifier);
  form.append(el("button","Create draft",{type:"submit"}));
  let pending;
  handleForm(form,async values => {
    const data = Object.fromEntries(values);
    data.opensAt = new Date(data.opensAt).getTime();
    data.closesAt = new Date(data.closesAt).getTime();
    data.minutes = Number(data.minutes);
    data.count = Number(data.count);
    data.programmeDraft = values.has("programmeDraft");
    const signature = JSON.stringify(data);
    if (pending?.signature !== signature) pending = {signature, examId:crypto.randomUUID()};
    await api("create",{...data,examId:pending.examId});
    pending = null;
    form.reset();
    message("Draft created. A different school administrator can approve it.");
    await refreshExams();
  });
  panel.append(form);
  return panel;
}

function showResult(result) {
  resetDetail(true);
  showDetail(result.title);
  document.body.dataset.report = "true";
  detail.append(el("p","Released score " + result.score + " out of " + result.maximum),
    el("p","Released " + formatTime(result.releasedAt)), action("Print result", () => window.print()));
}

async function getResult(examId) {
  if (!resetDetail()) return;
  const response = await api("result",{examId,studentId:childId});
  showResult(response.result);
}

function showTheory(examId, studentId, theory) {
  const panel = el("article");
  panel.append(el("h3","Theory marking"));
  if (!theory.length) { panel.append(el("p","This attempt has no theory questions.")); return panel; }
  const form = el("form");
  for (const row of theory) {
    const section = el("fieldset");
    const legend = el("legend",row.question);
    section.append(legend,el("p",row.answer || "No answer submitted."));
    field(section,"Mark out of " + row.maximum,String(row.position),{
      type:"number",min:"0",max:String(row.maximum),value:row.mark ?? ""
    });
    form.append(section);
  }
  form.append(el("button","Save marks",{type:"submit"}));
  handleForm(form,async values => {
    const marks = Object.fromEntries([...values].map(([key,value]) => [key,Number(value)]));
    await api("grade",{examId,studentId,marks});
    panel.remove();
    message("Theory marks saved.");
  });
  panel.append(form);
  return panel;
}

function monitor(exam, panel, allowApproval) {
  const table = el("div");
  const generation = viewGeneration;
  let cursor = "";
  let busy = false;
  const refresh = async (next = false, background = false) => {
    if (busy || generation !== viewGeneration) return;
    busy = true;
    try {
      const data = await api("monitor",{examId:exam.id,cursor:next ? cursor : ""});
      if (generation !== viewGeneration) return;
      const rows = next ? table : el("div");
      const counts = Object.entries(data.counts).map(([state,count]) => state.replaceAll("_"," ") + " " + count);
      rows.append(el("p",counts.length ? "Page totals · " + counts.join(" · ") : "No attempts on this page."));
      if (data.meanPercent != null) rows.append(el("p","Mean graded score on this page · " + data.meanPercent + "%"));
      for (const row of data.attempts) {
        const tile = el("article");
        tile.append(el("h3","Candidate " + row.studentId),el("p",
          row.status.replaceAll("_"," ") + " · " + row.answered + " answered · Last saved " + formatTime(row.savedAt) +
          (row.score != null ? " · Score " + row.score + "/" + row.maximum : "")));
        const task = async (name, report) => {
          await api(name,{examId:exam.id,studentId:row.studentId});
          message(report);
          await refresh();
        };
        if (row.status === "in_progress" && row.deadline <= Date.now()) {
          tile.append(action("Collect saved answers",() => task("collect","Attempt collected.")));
        }
        if (["submitted","graded"].includes(row.status)) {
          tile.append(action("Review theory", async () => {
            tile.querySelector("article")?.remove();
            const result = await api("theory",{examId:exam.id,studentId:row.studentId});
            tile.append(showTheory(exam.id,row.studentId,result.theory));
          }));
        }
        if (allowApproval && row.status === "graded") {
          tile.append(action("Approve result",() => task("approve-result","Result approved.")));
        }
        if (allowApproval && row.status === "approved") {
          tile.append(action("Release to student and linked guardians",async () => {
            if (window.confirm("Release this candidate’s result?")) await task("release-result","Result released.");
          }));
        }
        rows.append(tile);
      }
      if (!next) table.replaceChildren(...rows.childNodes);
      cursor = data.nextCursor;
      more.hidden = !cursor;
    } catch (error) {
      if (!background) throw error;
      table.dataset.stale = "true";
      message("Live progress could not refresh. The last retrieved page is still shown.",true);
    } finally { busy = false; }
  };
  const more = action("Load more attempts",() => refresh(true));
  more.hidden = true;
  group(panel,action("Refresh progress",() => refresh()),more);
  panel.append(table);
  const timer = setInterval(() => {
    if (!document.hidden && navigator.onLine && !table.contains(document.activeElement) && !table.querySelector("form") &&
        table.querySelectorAll("article").length <= 50) void refresh(false,true);
  },20000);
  stopMonitor = () => clearInterval(timer);
  return refresh();
}

async function staffExam(exam) {
  if (!resetDetail()) return;
  showDetail(exam.title);
  const canApprove = role === "school" || role === "school_admin";
  detail.append(el("p",exam.status + " · " + exam.classLevel + " · " + formatTime(exam.opensAt) + " – " + formatTime(exam.closesAt)));
  const keyBox = el("div");
  const revealKey = async name => {
    const {key,supervised} = await api(name,{examId:exam.id});
    if (supervised) {
      keyBox.replaceChildren(el("p","Invigilators issue candidate admission codes from Talent Discovery."));
      await refreshExams();
      return;
    }
    keyBox.replaceChildren(el("p","Share this access key with eligible candidates through a school-approved channel."),
      el("code",key));
    await refreshExams();
  };
  const controls = el("div",null,{class:"actions"});
  if (canApprove && exam.status === "draft") controls.append(action("Approve and generate key",() => revealKey("approve"),true));
  if (canApprove && exam.status === "scheduled") controls.append(action("Rotate exam key",async () => {
    if (window.confirm("Rotate this key? The previous key will stop admitting new attempts.")) await revealKey("rotate-key");
  }));
  if (canApprove && exam.status !== "cancelled" && Date.now() < exam.opensAt) controls.append(action("Cancel exam",async () => {
    if (!window.confirm("Cancel this exam before it opens?")) return;
    await api("cancel",{examId:exam.id});
    resetDetail(true);
    await refreshExams();
    message("Exam cancelled.");
  }));
  detail.append(controls,keyBox);
  if (exam.status === "scheduled") await monitor(exam,detail,canApprove);
}

function paintAttempt(exam, response) {
  if (attempt) clearTimeout(attempt.saveTimer);
  resetDetail(true);
  showDetail(exam.title);
  if (response.status !== "in_progress") {
    detail.append(el("p","Your attempt has been submitted. Your school will release your result after review."));
    if (response.result) showResult(response.result);
    return;
  }

  const state = {exam, server:response, answers:structuredClone(response.answers), version:0,
    synced:0, pending:null, busy:false, blocked:false, anchor:performance.now(), saveTimer:null};
  attempt = state;
  const clock = el("div",null,{class:"timer",role:"timer","aria-label":"Time remaining","aria-live":"off"});
  const sync = el("p","The exam timer continues if you lose your connection.",{role:"status"});
  const form = el("form");
  detail.append(clock,sync,form);

  const edit = (position,value) => {
    state.answers[position] = value;
    state.version++;
    sync.textContent = navigator.onLine ? "Saving changes…" : "Offline. Changes remain on this page until you reconnect.";
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => void send("save"),1600);
  };
  response.questions.forEach((q, position) => {
    const question = el("fieldset");
    question.append(el("legend",(position + 1) + ". " + q.question + " (" + q.points + " points)"));
    if (q.type === "theory") {
      const input = el("textarea",null,{maxlength:"2000","aria-label":"Answer for question " + (position + 1)});
      input.value = state.answers[position] ?? "";
      input.addEventListener("input",() => edit(position,input.value));
      question.append(input);
    } else q.options.forEach((option,index) => {
      const label = el("label",null,{class:"choice"});
      const input = el("input",null,{type:q.type === "multiple" ? "checkbox" : "radio",name:"q" + position,value:index});
      input.checked = q.type === "multiple" ? (state.answers[position] || []).includes(index) : state.answers[position] === index;
      input.addEventListener("change",() => {
        const value = q.type === "multiple" ?
          [...question.querySelectorAll("input:checked")].map(choice => Number(choice.value)) : index;
        edit(position,value);
      });
      label.append(input,el("span",option));
      question.append(label);
    });
    form.append(question);
  });
  const submit = action("Submit exam",async () => {
    if (!navigator.onLine) throw new Error("Reconnect before submitting. Keep this page open.");
    if (state.pending) {
      await send("save");
      if (attempt !== state) return;
      if (state.pending || state.blocked) throw new Error("Resolve the pending save before submitting.");
    }
    if (!window.confirm("Submit your exam? You cannot change it after submission.")) return;
    await send("submit");
  },true);
  const reload = action("Load server-saved answers",async () => {
    if (state.version !== state.synced && !window.confirm("Replace unsynced answers with the server’s saved version?")) return;
    const saved = await api("resume",{examId:exam.id});
    if (attempt === state) paintAttempt(exam,saved);
  });
  reload.hidden = true;
  group(form,submit,action("Sync answers now",() => send("save")),reload);
  form.addEventListener("submit",event => event.preventDefault());

  function clockTick() {
    if (attempt !== state) return;
    const timeLeft = Math.max(0,state.server.deadline - state.server.serverNow - (performance.now() - state.anchor));
    const seconds = Math.ceil(timeLeft / 1000);
    clock.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2,"0") + " remaining";
    if (seconds <= 60 && !state.expiryWarning) {
      state.expiryWarning = true;
      message("Less than one minute remains.");
    }
    if (seconds === 0) {
      form.querySelectorAll("input, textarea").forEach(input => { input.disabled = true; });
      submit.disabled = true;
      if (!state.expiryChecked) {
        state.expiryChecked = true;
        void send("resume");
      }
    } else setTimeout(clockTick,500);
  }

  async function send(name) {
    if (attempt !== state || state.busy || !navigator.onLine) return;
    if (state.blocked && name !== "resume") return;
    if (name === "save" && !state.pending && state.synced === state.version) return;
    state.busy = true;
    const write = name !== "resume";
    submit.disabled = true;
    try {
      if (name === "save" && !state.pending) {
        state.pending = {operationId:crypto.randomUUID(), revision:state.server.revision,
          answers:structuredClone(state.answers), version:state.version};
      }
      const snapshot = name === "save" ? state.pending :
        {revision:state.server.revision, answers:structuredClone(state.answers), version:state.version};
      const payload = write ? {examId:exam.id,revision:snapshot.revision,answers:snapshot.answers,
        ...(name === "save" ? {operationId:snapshot.operationId} : {})} : {examId:exam.id};
      const updated = await api(name,payload);
      if (attempt !== state) return;
      if (updated.status !== "in_progress") { paintAttempt(exam,updated); return; }
      if (!write && state.server.revision !== updated.revision) throw Object.assign(new Error("A newer save exists."),{status:409});
      state.server = updated;
      state.anchor = performance.now();
      if (write) {
        state.synced = snapshot.version;
        state.pending = null;
      }
      sync.textContent = state.synced === state.version ? "Answers saved." : "Saving changes…";
    } catch (error) {
      if (attempt !== state) return;
      if (error.status === 409) {
        state.blocked = true;
        reload.hidden = false;
        sync.textContent = "Another session saved newer answers. Review your entries before loading the server’s saved answers.";
      } else {
        sync.textContent = "Sync was not confirmed. Keep this page open and retry when connected.";
        if (name === "submit") reload.hidden = false;
      }
    } finally {
      state.busy = false;
      if (attempt === state) {
        submit.disabled = state.blocked || state.expiryChecked;
        if (!state.blocked && !state.pending && state.synced !== state.version && name === "save") {
          state.saveTimer = setTimeout(() => void send("save"),1600);
        }
      }
    }
  }

  state.reconnect = () => void send(state.expiryChecked ? "resume" : "save");
  clockTick();
}

function candidateCard(exam, card) {
  const start = el("form");
  field(start,"Exam access key","key",{maxlength:"36",autocomplete:"off",spellcheck:"false"});
  start.append(el("button","Start exam",{type:"submit"}));
  handleForm(start,async values => {
    if (!resetDetail()) return;
    const response = await api("start",{examId:exam.id,key:String(values.get("key")).trim()});
    start.reset();
    paintAttempt(exam,response);
  });
  card.append(start);
  card.append(action("Resume exam",async () => {
    if (!resetDetail()) return;
    paintAttempt(exam,await api("resume",{examId:exam.id}));
  }));
}

const examList = el("div");
const learnerNotices = el("p",null,{role:"status"});
let noticeSettings;
let releasedCount = 0;
let scheduleCount = 0;

function updateNotices() {
  const notices = [];
  if (noticeSettings?.schedule && scheduleCount) notices.push("Exam windows available on this page: " + scheduleCount + ".");
  if (noticeSettings?.results && releasedCount) notices.push("Released results on this page: " + releasedCount + ".");
  learnerNotices.textContent = notices.join(" ");
}

async function reportCard(panel, studentId, cursor = "") {
  const data = await api("report-card",{studentId,cursor});
  if (role === "parent" && studentId !== childId) return;
  noticeSettings = data.settings;
  releasedCount = (cursor ? releasedCount : 0) + data.results.length;
  updateNotices();
  if (!cursor) {
    panel.replaceChildren(el("h2","Released results"));
    const settings = el("details");
    settings.append(el("summary","In-app notification settings"));
    const form = el("form");
    const toggle = (label, name, on) => {
      const wrapper = el("label",null,{class:"choice"});
      const checkbox = el("input",null,{type:"checkbox",name});
      checkbox.checked = on;
      wrapper.append(checkbox,document.createTextNode(label));
      form.append(wrapper);
    };
    toggle("Show exam schedule notices", "schedule",data.settings.schedule);
    toggle("Show released result notices", "results",data.settings.results);
    form.append(el("button","Save notification settings",{type:"submit"}));
    handleForm(form,async values => {
      const response = await api("save-notice-settings",{schedule:values.has("schedule"),results:values.has("results")});
      noticeSettings = response.settings;
      updateNotices();
      message("Notification settings saved.");
    });
    settings.append(form);
    panel.append(settings);
  }
  panel.querySelector(".more-results")?.remove();
  if (!data.results.length) panel.append(el("p","No released results on this page."));
  data.results.forEach(result => {
    const row = el("p",result.title + " · " + result.classLevel + " · " + result.score + "/" + result.maximum);
    panel.append(row);
  });
  if (data.results.length && !cursor) panel.append(action("Print released results",async () => {
    if (!resetDetail()) return;
    showDetail("SpeakOut Exams report card");
    document.body.dataset.report = "true";
    const list = el("ul");
    for (const result of data.results) {
      list.append(el("li",result.title + " · " + result.classLevel + " · " + result.score + "/" + result.maximum +
        " · " + formatTime(result.releasedAt)));
    }
    detail.append(list);
    if (data.nextCursor) detail.append(el("p","This printout covers the first page of results."));
    window.print();
  }));
  if (data.nextCursor) {
    const next = action("Load more released results",() => reportCard(panel,studentId,data.nextCursor));
    next.classList.add("more-results");
    panel.append(next);
  }
}
async function refreshExams(cursor = "") {
  const requestedChild = childId;
  const {exams, nextCursor} = await api("list",{cursor,studentId:requestedChild});
  if (role === "parent" && requestedChild !== childId) return;
  if (!cursor) examList.replaceChildren(el("h2","Available exams"));
  scheduleCount = (cursor ? scheduleCount : 0) + exams.filter(exam => exam.closesAt > Date.now()).length;
  updateNotices();
  examList.querySelector(".more-exams")?.remove();
  if (!exams.length) examList.append(el("p","No exams on this page."));
  for (const exam of exams) {
    const card = el("article");
    card.append(el("h3",exam.title),el("p",exam.classLevel + " · " + exam.minutes + " minutes · " +
      formatTime(exam.opensAt) + " – " + formatTime(exam.closesAt)));
    if (staffRoles.has(role) || role === "super_admin") card.append(action("Manage " + exam.title,() => staffExam(exam)));
    else {
      if (role === "student") candidateCard(exam,card);
      card.append(action("View released result",() => getResult(exam.id)));
    }
    examList.append(card);
  }
  if (nextCursor) {
    const more = action("Load more exams",() => refreshExams(nextCursor));
    more.classList.add("more-exams");
    examList.append(more);
  }
}

async function boot() {
  const context = await api("context");
  role = context.role;
  byId("dashboard").href = dashboards[role] || "portal.html";
  workspace.replaceChildren();
  workspace.hidden = false;
  if (staffRoles.has(role)) workspace.append(makeBankTools(),makeExamForm());
  const reports = el("article");
  if (["student","parent"].includes(role)) workspace.append(learnerNotices,reports);
  if (role === "parent") {
    reports.hidden = true;
    const {children} = await api("children");
    const label = el("label","Linked student");
    const select = el("select");
    select.append(el("option","Select a student",{value:""}));
    children.forEach(child => select.append(el("option",child.studentName || child.studentId,{value:child.studentId})));
    label.append(select);
    workspace.append(label);
    examList.replaceChildren();
    select.addEventListener("change",async () => {
      resetDetail(true);
      childId = select.value;
      examList.replaceChildren();
      reports.replaceChildren();
      reports.hidden = !childId;
      learnerNotices.textContent = "";
      if (childId) try { await Promise.all([refreshExams(), reportCard(reports,childId)]); }
      catch (error) { message(error.message,true); }
    });
  } else if (role === "student") {
    const selected = new URLSearchParams(location.search).get("exam");
    if (selected) {
      const {exam} = await api("entry",{examId:selected});
      const card = el("article");
      card.append(el("h2",exam.title),el("p","Ask your assigned invigilator for your one-time admission code."));
      candidateCard(exam,card);
      examList.replaceChildren(card);
    } else await Promise.all([refreshExams(),reportCard(reports)]);
  }
  else await refreshExams();
  workspace.append(examList);
  message("Exam workspace ready.");
}

window.addEventListener("offline",() => {
  if (attempt) message("Connection lost. Keep this exam tab open. The exam timer continues.",true);
});
window.addEventListener("online",() => {
  if (attempt) { message("Connection restored. Checking your saved answers."); attempt.reconnect(); }
});
window.addEventListener("beforeunload",event => {
  if (!attempt || attempt.version === attempt.synced) return;
  event.preventDefault();
  event.returnValue = "";
});

handleForm(centralForm,async values => {
  resetDetail(true);
  schoolId = values.get("schoolId");
  workspace.hidden = true;
  await boot();
});

requireRoles(Object.keys(dashboards),async (_user, profile) => {
  role = profile.actualRole || profile.role;
  byId("dashboard").href = dashboards[role] || "portal.html";
  if (role === "super_admin") {
    centralForm.hidden = false;
    message("Choose a school to view exam progress.");
    return;
  }
  try { await boot(); }
  catch (error) { message(error.message,true); }
});
