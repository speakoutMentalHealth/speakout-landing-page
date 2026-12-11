import {parseClassroomRoute,classroomUrl} from "./education-classroom-routes.js";import {subjectStructure} from "./digital-school-model.js";
const el=id=>document.getElementById(id),route=parseClassroomRoute(location.search);
function card(title,note,href){const a=document.createElement("a");a.className="app-route-card";a.href=href;const h=document.createElement("strong");h.textContent=title;const p=document.createElement("span");p.textContent=note;a.append(h,p);el("classroomOptions").append(a);}
if(!route||route.subject!==null){el("classroomTitle").textContent="Classroom unavailable";el("classroomNote").textContent="Choose a valid education stage from Classrooms.";}
else{
 const {framework,stage,selection}=route,base={framework:framework.id,stage:stage.id};
 el("classroomTitle").textContent=selection?(selection.classLevel||stage.label):stage.label;
 if(!selection){el("classroomNote").textContent=framework.label+" · choose a class to open its subject page.";
  if(stage.levels.length)for(const level of stage.levels)card(level,"Explore subjects and resource structure",classroomUrl({...base,level}));
  else card("Programme-specific pathway","No universal programme or qualification mapping is approved.",classroomUrl({...base,level:""}));
 }else{
  el("classroomBack").href=classroomUrl(base);el("classroomBack").textContent="← "+stage.label;
  const structure=subjectStructure(selection),selected={...base,level:selection.classLevel};
  el("classroomNote").textContent=structure.kind==="separate-framework-pending"?"England pathway: subject mappings remain under review. No Nigerian materials are presented as aligned.":structure.kind==="programme-specific"?"Programme-specific subject coverage is not yet mapped.":structure.kind==="provisional-early-years"?"Provisional early-years developmental areas.":"Choose a subject to open its supplementary resources. Curriculum alignment is not certified.";
  if(structure.subjects.length)for(const s of structure.subjects)card(s.name,s.type,classroomUrl({...selected,subject:s.name}));
  if(structure.groupLabel)card("All supplementary resources","Browse existing group-level materials",classroomUrl({...selected,subject:""}));
 }
}
