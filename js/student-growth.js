import { buildGrowthPlan } from "./student-growth-plans.js";
const form = document.getElementById("growth-form");
const result = document.getElementById("growth-plan");
const list = document.getElementById("growth-actions");
const progress = document.getElementById("growth-progress");
const status = document.getElementById("growth-status");
const heading = document.getElementById("growth-plan-heading");
const link = document.getElementById("growth-resource");
function updateProgress(){
 const checks = [...list.querySelectorAll('input[type="checkbox"]')];
 const count = checks.filter(item=>item.checked).length;
 progress.max = checks.length || 4;
 progress.value = count;
 status.textContent = count+" of "+checks.length+" steps marked complete.";
}
form.addEventListener("submit",event=>{
 event.preventDefault();
 const data = new FormData(form);
 const plan = buildGrowthPlan(data.get("focus"),data.get("period"));
 if(!plan) return;
 if(!result.hidden && progress.value>0 && !window.confirm("Replace your current plan and reset its checklist?")) return;
 heading.textContent = plan.title;
 document.getElementById("growth-period-label").textContent = plan.period+"-day suggested plan. Adjust the pace to suit your circumstances.";
 list.replaceChildren();
 for(const step of plan.steps){
  const row=document.createElement("li"), label=document.createElement("label"), check=document.createElement("input"), text=document.createElement("span"), day=document.createElement("strong"), description=document.createElement("span");
  check.type="checkbox";day.textContent="By day "+step.day;description.textContent=step.text;
  text.append(day,description);label.append(check,text);row.append(label);list.append(row);
 }
 link.href=plan.href;link.textContent=plan.link;
 result.hidden=false;updateProgress();heading.focus();
});
list.addEventListener("change",updateProgress);
form.addEventListener("reset",event=>{
 if(!result.hidden && progress.value>0 && !window.confirm("Reset your current action plan?")){event.preventDefault();return;}
 list.replaceChildren();result.hidden=true;progress.value=0;status.textContent="";link.removeAttribute("href");
});
document.getElementById("growth-print").addEventListener("click",()=>{if(!result.hidden)window.print();});
