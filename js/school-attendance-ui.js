// Explicit, scoped term attendance. No polling, private reasons or academic credit.
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function mountAttendance(host,{request,studentId,grade,term,canMark=false,isCurrent=()=>true}){
 const box=el("section",undefined,"ss-attendance"),title=el("h3","Weekly attendance"),note=el("p","Recorded by the verified school team. Attendance is not a wellbeing score or proof of academic completion.","ss-note"),status=el("p",undefined,"ss-note"),body=el("div"),load=el("button","View attendance","ss-secondary");load.type="button";status.setAttribute("role","status");
 let busy=false;const payload={...(studentId?{studentId}:{}),grade,term};
 const current=()=>box.isConnected&&isCurrent();
 async function run(action,data){if(busy||!current())return;busy=true;load.disabled=true;for(const c of body.querySelectorAll("select,button"))c.disabled=true;status.textContent="Checking verified record…";
  try{const record=await request(action,data);if(!current())return;
   if(record.grade!==grade||record.term!==term||!record.syntheticOnly||record.academicCredit!==false||!Array.isArray(record.weeks)||record.weeks.length!==10)throw Error("Unexpected attendance record.");
   body.replaceChildren();const summary=el("p",record.present+" present · "+record.recorded+" recorded of 10 weekly sessions","ss-attendance-summary");body.append(summary);
   const grid=el("div",undefined,"ss-attendance-grid");for(const row of record.weeks){const item=el("div",undefined,"ss-attendance-week");item.dataset.state=row.state;item.append(el("strong","Week "+row.week));
    if(canMark){const form=el("form"),select=el("select"),button=el("button","Save","ss-secondary");select.setAttribute("aria-label","Attendance week "+row.week);for(const [value,label] of [["unrecorded","Not recorded"],["present","Present"],["absent","Absent"],["excused","Excused"]]){const opt=el("option",label);opt.value=value;select.append(opt);}select.value=row.state;button.type="submit";form.append(select,button);form.addEventListener("submit",e=>{e.preventDefault();void run("school-attendance-mark",{...payload,week:row.week,state:select.value});});item.append(form);}
    else item.append(el("span",row.state==="unrecorded"?"Not recorded":row.state.charAt(0).toUpperCase()+row.state.slice(1)));
    grid.append(item);
   }body.append(grid);status.textContent="Current synthetic pilot attendance. No personal reasons recorded.";
  }catch(e){if(current())status.textContent=e.message||"Attendance unavailable. Refresh before retrying.";}finally{busy=false;if(current()){load.disabled=false;for(const c of body.querySelectorAll("select,button"))c.disabled=false;}}
 }
 load.addEventListener("click",()=>void run("school-attendance",payload));box.append(title,note,load,status,body);host.append(box);
}
