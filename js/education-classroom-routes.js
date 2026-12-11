import {FRAMEWORKS,classroomSelection,subjectStructure} from "./digital-school-model.js";
export function classroomUrl({framework="ng",stage="",level,subject}={}){
 const p=new URLSearchParams({framework});
 if(stage)p.set("stage",stage);if(level!==undefined)p.set("class",level);
 if(subject!==undefined)p.set("subject",subject);
 return (subject!==undefined?"digital-subject.html":"digital-classroom.html")+"?"+p.toString();
}
export function parseClassroomRoute(search){
 const p=new URLSearchParams(search),framework=FRAMEWORKS.find(f=>f.id===p.get("framework"));
 const stage=framework?.stages.find(s=>s.id===p.get("stage"));
 if(!stage)return null;
 if(!p.has("class"))return p.has("subject")?null:{framework,stage,selection:null,subject:null};
 const selection=classroomSelection(framework.id,stage.id,p.get("class"));
 if(!selection)return null;
 const subject=p.has("subject")?p.get("subject"):null;
 if(subject!==null&&subject!==""&&!subjectStructure(selection).subjects.some(s=>s.name===subject))return null;
 return {framework,stage,selection,subject};
}
