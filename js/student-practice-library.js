const $=id=>document.getElementById(id);
const selector=$("practice-select"),session=$("practice-session"),finish=$("practice-finish"),status=$("practice-status"),form=$("practice-answer"),options=$("practice-options"),feedback=$("practice-explanation"),next=$("practice-next"),start=selector.querySelector("button");
let bank=[],rows=[],index=0,score=0,answered=false;
start.disabled=true;
const valid=row=>row && typeof row.id==="string" && ["foundation","junior","senior"].includes(row.level) && typeof row.domain==="string" && typeof row.prompt==="string" && Array.isArray(row.options) && row.options.length===4 && row.options.every(x=>typeof x==="string") && Number.isInteger(row.answer) && row.answer>=0 && row.answer<4 && typeof row.explanation==="string";
async function load(){
 start.disabled=true;status.textContent="Loading practice materials…";
 try{
  const response=await fetch("data/student-practice-bank-v1.json");
  if(!response.ok)throw Error("Unavailable");
  const data=await response.json();
  if(!Array.isArray(data)||!data.every(valid)||new Set(data.map(x=>x.id)).size!==data.length)throw Error("Invalid practice data");
  bank=data;status.textContent="Practice materials ready.";start.disabled=false;
 }catch{
  status.textContent="Practice materials could not be loaded.";
  const retry=document.createElement("button");retry.type="button";retry.textContent="Retry";retry.addEventListener("click",load,{once:true});status.append(" ",retry);
 }
}
function showQuestion(){
 const row=rows[index];answered=false;
 $("practice-position").textContent="Question "+(index+1)+" of "+rows.length;
 $("practice-domain").textContent=row.domain;
 $("practice-meter").max=rows.length;$("practice-meter").value=index;
 const legend=document.createElement("legend");legend.id="practice-prompt";legend.textContent=row.prompt;legend.tabIndex=-1;
 options.replaceChildren(legend);
 row.options.forEach((text,i)=>{
  const label=document.createElement("label"),input=document.createElement("input"),span=document.createElement("span");
  input.type="radio";input.name="answer";input.value=String(i);input.required=true;span.textContent=text;label.append(input,span);options.append(label);
 });
 $("practice-check").hidden=false;feedback.hidden=true;feedback.textContent="";next.hidden=true;legend.focus();
}
selector.addEventListener("submit",event=>{
 event.preventDefault();
 if(!session.hidden && !window.confirm("Start a new practice session and clear your current answers?"))return;
 const pool=bank.filter(row=>row.level===$("practice-level").value);
 const length=Number($("practice-length").value);
 if(![10,20,40,60,100].includes(length))return;
 // Shuffle a local copy so shorter sessions sample the expanded bank without repeats.
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
 rows=pool.slice(0,length);
 if(!rows.length){status.textContent="No exercises are available for this stage.";return;}
 index=0;score=0;session.hidden=false;finish.hidden=true;showQuestion();
});
form.addEventListener("submit",event=>{
 event.preventDefault();
 if(answered||session.hidden||!rows[index])return;
 const value=new FormData(form).get("answer");if(value===null)return;
 answered=true;const row=rows[index],correct=Number(value)===row.answer;if(correct)score++;
 for(const input of options.querySelectorAll("input"))input.disabled=true;
 $("practice-meter").value=index+1;$("practice-check").hidden=true;
 feedback.textContent=(correct?"Correct. ":"Not quite. Correct answer: "+row.options[row.answer]+". ")+row.explanation;
 feedback.hidden=false;feedback.focus();
 next.textContent=index===rows.length-1?"Finish practice":"Next question";next.hidden=false;
});
next.addEventListener("click",()=>{
 if(!answered||session.hidden)return;
 if(++index<rows.length){showQuestion();return;}
 session.hidden=true;finish.hidden=false;$("practice-score").textContent="You answered "+score+" of "+rows.length+" questions correctly.";$("practice-finish-title").focus();
});
$("practice-restart").addEventListener("click",()=>{finish.hidden=true;$("practice-level").focus();});
load();
