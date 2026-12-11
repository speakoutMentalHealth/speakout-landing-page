import {classroomResources} from "./digital-school-model.js";
import {parseClassroomRoute,classroomUrl} from "./education-classroom-routes.js";
const el=id=>document.getElementById(id),route=parseClassroomRoute(location.search);
let catalogue=null,loadState="loading";
const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
const valid=Boolean(route?.selection&&route.subject!==null);
if(valid){const {framework,stage,selection,subject}=route;el("subjectTitle").textContent=subject||"All supplementary resources";el("subjectContext").textContent=[framework.label,stage.label,selection.classLevel].filter(Boolean).join(" / ");el("subjectBack").href=classroomUrl({framework:framework.id,stage:stage.id,level:selection.classLevel});el("subjectBack").textContent="← "+(selection.classLevel||stage.label);}
function render(){
 const resources=el("resources");resources.replaceChildren();el("retry").hidden=loadState!=="failed";
 if(!valid){el("resourceStatus").textContent="Invalid classroom or subject. Return to Classrooms to choose a valid pathway.";return;}
 if(loadState==="loading"){el("resourceStatus").textContent="Loading existing supplementary catalogue…";return;}
 if(loadState==="failed"){el("resourceStatus").textContent="Catalogue unavailable. No resource count can be confirmed. Retry or use Home Learning.";return;}
 const all=classroomResources(route.selection,catalogue,route.subject);const query=el("topicSearch").value.trim().toLowerCase();const found=all.filter(item=>!query||[item.topic,item.subject,item.relatedSubject].some(v=>v.toLowerCase().includes(query)));
 el("resourceStatus").textContent=found.length?found.length+" supplementary resource group"+(found.length===1?"":"s")+" found.":query&&all.length?"No topics match your search. Clear the filter to see available samples.":"No matching sample resources in the current catalogue; development remains outstanding.";
 for(const item of found){const card=node("article","","resource");card.append(node("span",item.status,"tag"),node("h3",item.topic),node("p",item.level+" · "+item.subject),node("p","Related subject: "+item.relatedSubject+" (candidate association only).","muted"));const a=node("a","Open existing learning pack");a.href=item.url;card.append(a);resources.append(card);}
}
async function load(){if(!valid){render();return;}loadState="loading";render();try{const response=await fetch("data/home-learning-catalog.json");if(!response.ok)throw Error("Unavailable");const data=await response.json();if(!Array.isArray(data.resources))throw Error("Invalid catalogue");catalogue=data;loadState="ready";}catch{loadState="failed";}render();}
el("topicSearch").addEventListener("input",render);el("clearTopic").addEventListener("click",()=>{el("topicSearch").value="";render();el("topicSearch").focus();});el("retry").addEventListener("click",load);load();
