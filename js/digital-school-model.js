import {SCHOOL_FRAMEWORK_REGISTRY} from "./school-framework-registry.js";
import {NATIONAL_CURRICULUM,nationalGroupForClass} from "./national-curriculum.js";

// Planning and resource discovery only. A subject structure, group-level draft
// or sample practice is not an approved class lesson, assessment or qualification.
export const FRAMEWORKS=SCHOOL_FRAMEWORK_REGISTRY.frameworks;
const EARLY=["Language and communication","Numeracy","Physical and social development","Creative exploration"];
const PACKS=new Set(["early-years-counting-pack.html","primary-home-learning-packs.html","upper-primary-home-learning-packs.html","junior-secondary-home-learning-packs.html","senior-secondary-home-learning-packs.html","primary-science-home-learning-packs.html","secondary-science-home-learning-packs.html","social-civic-home-learning-packs.html"]);
const groupLabels={"lower-primary":"Primary 1–3","upper-primary":"Primary 4–6","junior-secondary":"JSS 1–3","senior-secondary":"SS 1–3"};
const aliases={"English":"English Studies","English Studies":"English Studies","Mathematics":"Mathematics"};
const candidates=(subject,group)=>{
 if(subject==="English")return group==="senior-secondary"?"English Language":"English Studies";
 if(subject==="Mathematics")return group==="senior-secondary"?"General Mathematics":"Mathematics";
 if(subject==="Basic Science")return group==="upper-primary"?"Basic Science and Technology":group==="junior-secondary"?"Intermediate Science":"Basic Science";
 if(["Social Studies","Civic Education"].includes(subject))return "Social and Citizenship Studies";
 return aliases[subject]||subject;
};
export function classroomSelection(frameworkId,stageId,classLevel){
 const framework=FRAMEWORKS.find(f=>f.id===frameworkId);
 const stage=framework?.stages.find(s=>s.id===stageId);
 if(!stage)return null;
 if(stage.levels.length&&!stage.levels.includes(classLevel))return null;
 if(!stage.levels.length&&classLevel!=="")return null;
 return {framework,stage,classLevel};
}
export function subjectStructure(selection){
 if(!selection)return {subjects:[],kind:"unavailable",groupLabel:null};
 const {framework,stage,classLevel}=selection;
 if(framework.id!=="ng")return {subjects:[],kind:"separate-framework-pending",groupLabel:null};
 if(stage.id==="ng-tertiary")return {subjects:[],kind:"programme-specific",groupLabel:null};
 if(stage.id==="ng-early")return {subjects:EARLY.map(name=>({name,type:"provisional developmental area"})),kind:"provisional-early-years",groupLabel:"Nursery"};
 const group=nationalGroupForClass(classLevel);
 if(!group)return {subjects:[],kind:"unavailable",groupLabel:null};
 const subjects=group.core?group.core.map(name=>({name,type:"core subject"})):[
 ...NATIONAL_CURRICULUM.sharedBasicSubjects.map(name=>({name,type:"shared basic subject"})),
 ...(group.additional||[]).map(name=>({name,type:"additional subject"})),
 ...(group.optional||[]).map(name=>({name,type:"optional subject"}))];
 if(group.pathways)subjects.push(...group.pathways.map(name=>({name,type:"pathway — subject options pending"})));
 return {subjects,kind:"recorded-subject-framework",groupLabel:groupLabels[group.id],groupId:group.id};
}
// Read the existing public supplementary catalogue without exposing any new
// private content. Restrict URLs to the existing public pack allow-list.
export function classroomResources(selection,catalogue,subject=""){
 const structure=subjectStructure(selection);
 if(!structure.groupLabel||!Array.isArray(catalogue?.resources))return [];
 const seen=new Set(),out=[];
 for(const r of catalogue.resources){
  if(!r||r.level!==structure.groupLabel||r.review_status==="retired"||!PACKS.has(r.resource_url)||
   typeof r.id!=="string"||!r.id||seen.has(r.id)||typeof r.subject!=="string"||typeof r.topic!=="string")continue;
  const related=structure.kind==="provisional-early-years"?r.subject:candidates(r.subject,structure.groupId);
  // Some legacy catalogue subjects differ from revised national labels; no
  // automatic curriculum equivalence or class placement is asserted.
  if(subject&&subject!==related)continue;
  seen.add(r.id);
  out.push({id:r.id,subject:r.subject,relatedSubject:related,topic:r.topic,level:r.level,url:r.resource_url,
   status:"Supplementary preview — class and outcome mapping not certified"});
 }
 return out;
}
