// Shared private student/admin record viewer. Every record is fetched explicitly.
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const gradeName=g=>String(g||"").replace(/^(nursery|primary|jss|ss)-/,(_,x)=>(x.length<=3?x.toUpperCase():x[0].toUpperCase()+x.slice(1))+" ");
const statusName=s=>({"verified-not-passed":"Not yet passed","eligible-to-advance":"Verified • ready to advance","awaiting-verification":"Awaiting verification","review-required":"Review required","policy-unavailable":"Curriculum unavailable","completed":"Completed","locked":"Locked","revoked":"Under reassessment"})[s]||String(s||"").replaceAll("-"," ");
const percent=x=>typeof x==="number"&&Number.isFinite(x)?Number(x.toFixed(1))+"%":"—";
const when=t=>Number.isSafeInteger(t)?new Intl.DateTimeFormat("en-NG",{dateStyle:"medium",timeZone:"Africa/Lagos"}).format(new Date(t)):"Not available";
function dataTable(headers,rows){
 const table=el("table",undefined,"sr-table"),head=el("thead"),tr=el("tr");for(const h of headers){const th=el("th",h);th.scope="col";tr.append(th);}head.append(tr);table.append(head);const body=el("tbody");
 for(const values of rows){const row=el("tr");for(const v of values)row.append(el("td",v));body.append(row);}table.append(body);const scroll=el("div",undefined,"sr-table-wrap");scroll.append(table);return scroll;
}
function termCard(t){
 const card=el("section",undefined,"sr-term"),head=el("div",undefined,"sr-term-head");head.append(el("h5","Term "+t.term),el("span",statusName(t.status),"sr-badge sr-"+t.status));card.append(head);
 if(t.lessons&&t.assignments){const row=el("div",undefined,"sr-metrics");for(const [label,v] of [["Lessons",t.lessons],["Assignments",t.assignments]]){const stat=el("div"),bar=el("progress");bar.max=Math.max(1,v.required);bar.value=v.verified;bar.setAttribute("aria-label",label+" verified");stat.append(el("span",label),el("strong",v.verified+" / "+v.required),bar);row.append(stat);}card.append(row);}
 if(t.assessmentMode==="exam"){card.append(dataTable(["Subject","Continuous assessment","Subject assessment"],t.subjects.map(s=>[s.subject.replaceAll("-"," "),percent(s.continuous),percent(s.assessment)])),el("p","Term examination: "+percent(t.termExamination)+(t.term===3?" · Promotion examination: "+percent(t.promotionExamination):"")));}
 if(t.assessmentMode==="observation")card.append(dataTable(["Developmental domain","Reviewed observation"],t.subjects.map(s=>[s.subject.replaceAll("-"," "),s.observed?"Confirmed":"Pending"])),el("p",t.readinessConfirmed?"Educator readiness confirmed":"Educator readiness not yet confirmed"));
 if(t.missing?.length)card.append(el("p","Outstanding: "+t.missing.join(" · "),"sr-note"));if(t.verifiedAt)card.append(el("p","Verified "+when(t.verifiedAt),"sr-note"));
 return card;
}
function documentHead(target,data,title){
 const row=el("div",undefined,"sr-doc-head");row.append(el("p","SpeakOut School Campus","sr-brand"),el("h4",title),el("p",data.learnerName||"Learner"),el("p","Curriculum version: "+data.version+" · Starting class: "+gradeName(data.initialGrade),"sr-note"),el("p","Synthetic pilot record — not an official certificate or academic result.","sr-watermark"));target.append(row);
}
export function mountAcademicRecords(host,{request,grades,currentGrade,studentId=null,canIssue=false,isCurrent=()=>true}){
 host.classList.add("sr-workspace");const controls=el("div",undefined,"sr-controls"),label=el("label","Class report"),select=el("select"),results=el("div",undefined,"sr-results"),message=el("p",undefined,"sr-note");message.setAttribute("role","status");let busy=false,current=0;
 for(const grade of grades){const option=el("option",gradeName(grade));option.value=grade;select.append(option);}select.value=currentGrade;label.append(select);controls.append(label);
 const button=(name,fn)=>{const b=el("button",name,"sr-button");b.type="button";b.addEventListener("click",fn);return b;};
 const valid=i=>i===current&&host.isConnected&&isCurrent();
 function render(data,action){
  results.replaceChildren();const target=el("article",undefined,"sr-print-record");
  if(action==="school-results"){
   documentHead(target,data,gradeName(data.report.grade)+" report card");for(const t of data.report.terms)target.append(termCard(t));
  }else if(action==="school-transcript"){
   documentHead(target,data,"Academic transcript");for(const report of data.reports){const block=el("section",undefined,"sr-report");block.append(el("h4",gradeName(report.grade)+" · "+(report.completed?"Completed":"In progress")));for(const t of report.terms)block.append(termCard(t));target.append(block);}
  }else{
   documentHead(target,data,"Completion statement");
   if(!data.eligible)target.append(el("p",data.status==="withheld"?"Completion statement withheld pending academic review.":"A completion statement requires graduation and verified completion of every enrolled term."));
   else if(data.statement){const statement=data.statement,certificate=el("div",undefined,"sr-certificate");certificate.append(el("p","SYNTHETIC PILOT • NOT AN OFFICIAL CREDENTIAL","sr-watermark"),el("h3","Certificate of completion"),el("p",data.learnerName||"Learner"),el("p",gradeName(statement.initialGrade)+" through "+gradeName(statement.finalGrade)+" · "+statement.completedTerms+" verified terms"),el("p","Graduation: "+when(statement.graduatedAt)),el("p","Record reference: "+statement.reference,"sr-note"));target.append(certificate);}
   else {target.append(el("p","All enrolled terms have been verified. The pilot completion statement is ready to generate."));if(canIssue)results.append(button("Generate pilot completion statement",()=>void load("school-completion-issue")));}
  }
  results.prepend(target);if(action==="school-results"||action==="school-transcript"||data.statement){
   const print=button("Print / save record",()=>{if(!host.isConnected||!isCurrent())return;document.querySelectorAll(".sr-print-active").forEach(n=>n.classList.remove("sr-print-active"));target.classList.add("sr-print-active");window.print();target.classList.remove("sr-print-active");});results.append(print);
  }
 }
 async function load(action){
  if(busy||!host.isConnected||!isCurrent())return;const i=++current;busy=true;message.textContent="Retrieving current verified records…";results.replaceChildren();for(const b of controls.querySelectorAll("button,select"))b.disabled=true;
  try{const data=await request(action,{...(studentId?{studentId}:{}),...(action==="school-results"?{grade:select.value}:{})});if(!valid(i))return;if(data?.syntheticOnly!==true)throw Error("Verified pilot record was not returned.");render(data,action);message.textContent="Current record retrieved.";}
  catch(e){if(valid(i))message.textContent=e.message||"Academic record unavailable.";}
  finally{if(valid(i)){busy=false;for(const b of controls.querySelectorAll("button,select"))b.disabled=false;}}
 }
 controls.append(button("View report card",()=>void load("school-results")),button("View transcript",()=>void load("school-transcript")),button("Completion statement",()=>void load("school-completion")));
 host.append(controls,message,results);
}
