import { requestedCommunityEntry } from "./community-entry-policy.js";
// Keep gateway navigation available even when Firebase cannot load.
const tabs = [...document.querySelectorAll("[data-tab-target]")];

export function selectPanel(panelId) {
  if (!tabs.some(tab => tab.dataset.tabTarget === panelId)) return;
  document.querySelectorAll(".access-panel").forEach(panel => {
    panel.classList.toggle("active", panel.id === panelId);
  });
  tabs.forEach(tab => {
    const selected = tab.dataset.tabTarget === panelId;
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
}

function activate(tab) {
  selectPanel(tab.dataset.tabTarget);
  const hash = { loginPanel: "login", joinPanel: "join", schoolPanel: "school" }[tab.dataset.tabTarget];
  history.replaceState(null, "", `${location.pathname}${location.search}#${hash}`);
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => activate(tab));
  tab.addEventListener("keydown", event => {
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : event.key === "ArrowRight" ? (index + 1) % tabs.length
      : event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length : null;
    if (next === null) return;
    event.preventDefault();
    activate(tabs[next]);
    tabs[next].focus();
  });
});

function selectFromLocation() {
  const params = new URLSearchParams(location.search);
  selectPanel(params.get("schoolInvite") || location.hash === "#school" ? "schoolPanel"
    : params.get("school") || location.hash === "#join" ? "joinPanel" : "loginPanel");
}
selectFromLocation();
window.addEventListener("hashchange", selectFromLocation);

const entry=requestedCommunityEntry(location.search);
if(entry){
  const title=document.getElementById("community-entry-title");
  const description=document.getElementById("community-entry-description");
  const back=document.getElementById("community-entry-back");
  if(title&&description&&back){
    document.body.dataset.communityEntry="true";
    title.textContent="Enter "+entry.label+".";
    description.textContent="Sign in with your existing SpeakOut account, or create one if you’re new. Once approved, one account lets you continue across Community services.";
    back.href=new URL("../"+entry.back,import.meta.url).href;
    back.hidden=false;
    document.getElementById("community-entry-new")?.removeAttribute("hidden");
  }
}

// Scoped context for Digital School, with no personal information in the return URL.
import {SCHOOL_GRADES,schoolGradeLabel,schoolAccountTarget,SCHOOL_RETURN} from "./digital-school-intent.js";
const schoolParams=new URLSearchParams(location.search);
const schoolTarget=schoolAccountTarget(schoolParams.get("academyReturn"));
if(schoolTarget?.startsWith("structured-school.html?account=1")&&!schoolParams.has("communityEntry")&&!schoolParams.has("schoolInvite")){
 document.body.dataset.schoolEntry="true";
 const title=document.getElementById("community-entry-title"),description=document.getElementById("community-entry-description"),back=document.getElementById("community-entry-back");
 const grade=document.getElementById("schoolRequestedGrade"),field=document.getElementById("school-grade-field"),term=document.getElementById("school-term-note"),role=document.getElementById("role");
 document.querySelector(".gateway-copy .kicker").textContent="SpeakOut Digital School";
 title.textContent="Begin your school journey.";
 description.textContent="Create one SpeakOut account, choose your class and request reviewed placement. Returning students sign in with their existing details.";
 back.textContent="← Back to Digital School";back.href="school-without-walls.html";back.hidden=false;
 document.getElementById("community-entry-new").hidden=false;
 const joinTitle=document.querySelector("#joinPanel h2"),signTitle=document.querySelector("#loginPanel h2");
 joinTitle.textContent="Enroll as a student";signTitle.textContent="Sign in as a student";
 document.getElementById("joinTab").textContent="Enroll";document.getElementById("loginTab").textContent="Sign in";
 document.querySelector("#registrationNextSteps p").textContent="Your account is awaiting review. Sign in here again after approval, confirm your class request and await reviewed placement. Do not register twice.";
 document.querySelector("#registrationNextSteps p:nth-of-type(2)").textContent="You can read in the Community Library while waiting.";
 const next=document.getElementById("registrationNextSteps");
 for(const old of next.querySelectorAll("a"))old.hidden=true;
 const resume=document.createElement("a");resume.className="small-link";resume.href="#login";resume.textContent="Sign in after approval";next.append(resume,document.createTextNode(" · "));
 const library=document.createElement("a");library.className="small-link";library.href="library-welcome.html";library.textContent="Visit Community Library";next.append(library);
 for(const g of SCHOOL_GRADES){const option=document.createElement("option");option.value=g;option.textContent=schoolGradeLabel(g);grade.append(option);}
 const pref=new URLSearchParams(schoolTarget.split("?")[1]).get("grade");
 if(pref)grade.value=pref;
 const sync=()=>{const student=role.value==="student";field.hidden=!student;term.hidden=!student;grade.disabled=!student;grade.required=student;if(student&&SCHOOL_GRADES.includes(grade.value))schoolParams.set("academyReturn",SCHOOL_RETURN+"&grade="+grade.value);else schoolParams.set("academyReturn",SCHOOL_RETURN);
 history.replaceState(null,"",location.pathname+"?"+schoolParams.toString()+location.hash);};
 if(schoolParams.get("join")==="student"||location.hash==="#join")role.value="student";
 role.addEventListener("change",sync);grade.addEventListener("change",sync);sync();
 const registration=document.getElementById("registerForm"),message=document.getElementById("regMsg");
 // Keep the confirmed pending receipt prominent; do not show an empty registration form beneath it.
 new MutationObserver(()=>{const complete=message.classList.contains("ok");registration.hidden=complete;document.body.classList.toggle("school-registration-received",complete);}).observe(message,{attributes:true,attributeFilter:["class"]});
}
