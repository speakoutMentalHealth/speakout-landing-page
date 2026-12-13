// Deterministic, non-identifying, offline-printable teacher planning.
export const LEVELS=Object.freeze(["Nursery",...Array.from({length:6},(_,i)=>"Primary "+(i+1)),...Array.from({length:3},(_,i)=>"JSS "+(i+1)),...Array.from({length:3},(_,i)=>"SSS "+(i+1))]);
export const SUBJECTS=Object.freeze(["Mathematics / Numeracy","English / Literacy","Science","Social and Civic Studies","Digital Literacy","Other"]);
function field(value,max,label,required=false){
  if(typeof value!=="string"||value.trim().length>max||(required&&!value.trim()))throw new Error("Enter a valid "+label+" (maximum "+max+" characters).");
  return value.trim()||"To be specified by teacher";
}
export function buildPlan(input){
  if(!LEVELS.includes(input.level)||!SUBJECTS.includes(input.subject))throw new Error("Choose a supported class and subject.");
  const minutes=Number(input.minutes);
  if(![20,30,40,60].includes(minutes))throw new Error("Choose a valid session duration.");
  const stages=[Math.round(minutes*.15),Math.round(minutes*.25),Math.round(minutes*.35)];
  stages.push(minutes-stages.reduce((a,b)=>a+b,0));
  return {level:input.level,subject:input.subject,minutes,topic:field(input.topic,120,"topic",true),objective:field(input.objective,400,"learning objective",true),materials:field(input.materials,300,"materials"),reference:field(input.reference,180,"curriculum reference"),language:field(input.language,80,"language"),days:[
    ["Day 1","Check prior knowledge and introduce the topic","Model one example; ask learners to explain it in their own words."],
    ["Day 2","Demonstrate and practise","Work through an example, then give a similar independent task."],
    ["Day 3","Group learners by demonstrated understanding","Offer concrete examples, guided practice or an extension challenge."],
    ["Day 4","Address misconceptions","Reteach difficult steps, using an alternative explanation or local materials."],
    ["Day 5","Review and check the objective","Use an exit task; note which skills need further teaching."]
  ],stages:["Warm-up","Model","Practice","Review"].map((label,i)=>[label,stages[i]])};
}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function renderOfflinePack(plan){
  const e=esc;
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SpeakOut teaching pack</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#173852;max-width:900px;margin:auto;padding:1rem}h1{color:#123d66}table{width:100%;border-collapse:collapse}th,td{border:1px solid #8999a3;padding:.6rem;text-align:left;vertical-align:top}li{margin:.4rem 0}.note{border-left:4px solid #a96a00;padding:.7rem;background:#fff6e5}p,td{overflow-wrap:anywhere}@media print{body{padding:0;color:#000}tr{break-inside:avoid}}</style></head><body><h1>SpeakOut • Offline teaching pack</h1><p class="note">Teacher-authored planning draft. Review for curriculum alignment and age suitability before use. No learner records or personal information. Not a certified curriculum resource.</p><h2>'+e(plan.level)+' · '+e(plan.subject)+'</h2><p><strong>Topic:</strong> '+e(plan.topic)+'</p><p><strong>Objective:</strong> '+e(plan.objective)+'</p><p><strong>Materials:</strong> '+e(plan.materials)+'</p><p><strong>Curriculum reference:</strong> '+e(plan.reference)+'</p><p><strong>Language:</strong> '+e(plan.language)+'</p><h2>Daily session ('+e(plan.minutes)+' minutes)</h2><ul>'+plan.stages.map(([label,time])=>'<li>'+e(label)+': '+e(time)+' minutes</li>').join('')+'</ul><h2>Five-day teaching plan</h2><table><thead><tr><th scope="col">Day</th><th scope="col">Focus</th><th scope="col">Activity</th></tr></thead><tbody>'+plan.days.map(row=>'<tr>'+row.map(c=>'<td>'+e(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table><h2>Prepare before teaching</h2><ul><li>Verify the curriculum reference and select appropriate worked examples.</li><li>Prepare a no-internet alternative using a board, paper or local objects.</li><li>Provide spoken, written or hands-on alternatives for different learning needs.</li><li>Use encouraging feedback and avoid public ranking or humiliation.</li></ul><h2>Teacher review and marking preparation</h2><p>Baseline task: __________________________________</p><p>Expected answer / success criteria: __________________________________</p><p>End-of-week task: __________________________________</p><p>Reteaching or extension activity: __________________________________</p><p>Review date and educator initials (optional, paper only): __________________</p></body></html>';
}
