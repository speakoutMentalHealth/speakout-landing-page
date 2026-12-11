import {FRAMEWORKS,classroomSelection,subjectStructure,classroomResources} from "./digital-school-model.js";
const el=id=>document.getElementById(id),framework=el("framework"),stage=el("stage"),level=el("classLevel"),subject=el("subject");
let catalogue=null,loadState="loading";
const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
function options(select,entries){select.replaceChildren();for(const [value,label] of entries){const o=node("option",label);o.value=value;select.append(o);}}
function selected(){return classroomSelection(framework.value,stage.value,level.value);}
function setStages(){const f=FRAMEWORKS.find(f=>f.id===framework.value);options(stage,f.stages.map(s=>[s.id,s.label]));setClasses();}
function setClasses(){const s=FRAMEWORKS.find(f=>f.id===framework.value)?.stages.find(s=>s.id===stage.value);options(level,s.levels.length?s.levels.map(v=>[v,v]):[["","Programme-specific — classes not yet mapped"]]);level.disabled=!s.levels.length;setSubjects();}
function setSubjects(){el("topicSearch").value="";const s=subjectStructure(selected());options(subject,[["","All resource areas"],...s.subjects.map(x=>[x.name,x.name])]);subject.disabled=!s.subjects.length;render();}
function render(){
 const sel=selected(),structure=subjectStructure(sel),list=el("subjects"),resources=el("resources");
 for(const b of el("stageShortcuts").querySelectorAll("button"))b.setAttribute("aria-pressed",String(framework.value==="ng"&&stage.value===b.dataset.stage));
 list.replaceChildren();resources.replaceChildren();
 el("selection").textContent=sel?[sel.framework.label,sel.stage.label,sel.classLevel].filter(Boolean).join(" / "):"Classroom selection unavailable.";
 const notes={"recorded-subject-framework":"Recorded national subject offerings by class group. Subject and lesson outcome mapping still requires educator review.","provisional-early-years":"Provisional developmental areas, not an official Nursery 1–3 syllabus. Exact age and class placement require review.","separate-framework-pending":"England is a separate planning pathway. Subject and lesson mappings have not yet been prepared; Nigerian resources are not presented as aligned to it.","programme-specific":"Tertiary learning requires the appropriate programme, qualification and institution standards. No universal tertiary syllabus or approved degree content is implied.","unavailable":"No verified subject structure is available for this selection."};
 el("subjectNote").textContent=notes[structure.kind];
 for(const item of structure.subjects){const b=node("button",item.name,"chip");b.type="button";b.setAttribute("aria-pressed",String(subject.value===item.name));b.title=item.type;b.addEventListener("click",()=>{subject.value=subject.value===item.name?"":item.name;render();subject.focus();});list.append(b);}
 el("retry").hidden=loadState!=="failed";
 if(loadState==="loading"){el("resourceStatus").textContent="Loading existing supplementary catalogue…";return;}
 if(loadState==="failed"){el("resourceStatus").textContent="Catalogue unavailable. No resource count can be confirmed. Retry or use Home Learning.";return;}
 const all=classroomResources(sel,catalogue,subject.value);const query=el("topicSearch").value.trim().toLowerCase();const found=all.filter(item=>!query||[item.topic,item.subject,item.relatedSubject].some(v=>v.toLowerCase().includes(query)));
 el("resourceStatus").textContent=found.length?found.length+" supplementary resource group"+(found.length===1?"":"s")+" found.":structure.groupLabel?(query&&all.length?"No topics match your search. Clear the filter to see available samples.":"No matching sample resources in the current catalogue; development remains outstanding."):"No curriculum-specific resource mapping is available for this pathway.";
 for(const item of found){
  const card=node("article","","resource");card.append(node("span",item.status,"tag"),node("h3",item.topic),node("p",item.level+" · "+item.subject),node("p","Related subject: "+item.relatedSubject+" (candidate association only).","muted"));
  const a=node("a","Open existing learning pack");a.href=item.url;card.append(a);resources.append(card);
 }
}
async function load(){if(loadState==="loading"&&catalogue!==null)return;loadState="loading";render();try{
 const response=await fetch("data/home-learning-catalog.json");if(!response.ok)throw Error("Unavailable");const data=await response.json();if(!Array.isArray(data.resources))throw Error("Invalid catalogue");catalogue=data;loadState="ready";
 }catch{loadState="failed";}render();}
framework.addEventListener("change",setStages);stage.addEventListener("change",setClasses);level.addEventListener("change",setSubjects);subject.addEventListener("change",render);el("topicSearch").addEventListener("input",render);el("clearTopic").addEventListener("click",()=>{el("topicSearch").value="";render();el("topicSearch").focus();});el("retry").addEventListener("click",load);
function openStage(id,focus=false){const f=FRAMEWORKS.find(f=>f.id==="ng");if(!f?.stages.some(s=>s.id===id))return;framework.value="ng";setStages();stage.value=id;setClasses();if(focus)stage.focus();}
for(const b of el("stageShortcuts").querySelectorAll("button"))b.addEventListener("click",()=>openStage(b.dataset.stage,true));
setStages();openStage(location.hash.slice(1));window.addEventListener("hashchange",()=>openStage(location.hash.slice(1)));load();
