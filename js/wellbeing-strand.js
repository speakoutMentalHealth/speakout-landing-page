// Public programme metadata only. Full proposed lesson text is served by the
// role-protected educator draft endpoint, not included in the public bundle.
export const WELLBEING_SUBJECT="Wellbeing and Personal Development";
export const WELLBEING_SUBJECT_ID="wellbeing-and-personal-development";
export const WELLBEING_GRADES=Object.freeze(["Nursery 1","Nursery 2","Nursery 3","Primary 1","Primary 2","Primary 3","Primary 4","Primary 5","Primary 6","JSS 1","JSS 2","JSS 3","SS 1","SS 2","SS 3"]);
export const WELLBEING_TERMS=Object.freeze([
 Object.freeze(["Recognising feelings","Finding words for feelings","Pausing before acting","Supportive daily routines","Learning from mistakes","Asking for help","Personal boundaries","Kind inner language","Strengths and goals","Practising self-awareness"]),
 Object.freeze(["Listening with care","Understanding another perspective","Respectful communication","Resolving disagreements","Responding to bullying","Welcoming differences","Digital privacy","Resisting pressure","Teamwork and fairness","Building a supportive community"]),
 Object.freeze(["Making thoughtful decisions","Planning a small goal","Responding to setbacks","Rest and healthy habits","Exploring work and interests","Using money thoughtfully","Evaluating online information","Helping the community safely","Preparing for change","Putting skills together"])
]);
export const wellbeingGradeId=grade=>WELLBEING_GRADES.includes(grade)?grade.toLowerCase().replace(" ","-"):"";
export const wellbeingGradeLabel=id=>WELLBEING_GRADES.find(g=>wellbeingGradeId(g)===id)||"";
export function wellbeingMeta(grade,term,week){
 if(!WELLBEING_GRADES.includes(grade)||!Number.isInteger(term)||term<1||term>3||!Number.isInteger(week)||week<1||week>10)return null;
 return {id:"wb-"+wellbeingGradeId(grade)+"-t"+term+"-w"+String(week).padStart(2,"0"),grade,subject:WELLBEING_SUBJECT,term,week,pathway:null,title:WELLBEING_TERMS[term-1][week-1],reviewStatus:"educator-review-pending"};
}
export function wellbeingMetaById(id){
 if(typeof id!=="string")return null;
 const match=/^wb-(nursery-[1-3]|primary-[1-6]|jss-[1-3]|ss-[1-3])-t([1-3])-w(0[1-9]|10)$/.exec(id);
 return match?wellbeingMeta(wellbeingGradeLabel(match[1]),Number(match[2]),Number(match[3])):null;
}
// Only used by the school review workspace. Keep the national framework and
// other consumers unchanged. School-specific subject is compulsory in NEW drafts.
export function withWellbeingCurriculum(model){
 return {...model,offerings(grade){
  const groups=model.offerings(grade);if(!groups.length||!WELLBEING_GRADES.includes(grade))return groups;
  return groups.map((group,i)=>i===0?{...group,subjects:[...group.subjects.filter(s=>s!==WELLBEING_SUBJECT),WELLBEING_SUBJECT]}:group);
 },getSubjectPathways:(grade,subject)=>subject===WELLBEING_SUBJECT?[]:model.getSubjectPathways(grade,subject),
 getSubjectWeeklyLesson:(grade,subject,term,week,pathway)=>subject===WELLBEING_SUBJECT?(!pathway?wellbeingMeta(grade,term,week):null):model.getSubjectWeeklyLesson(grade,subject,term,week,pathway),
 getIndependentAssessment:(grade,subject,term,pathway)=>subject===WELLBEING_SUBJECT?null:model.getIndependentAssessment(grade,subject,term,pathway),
 getLesson:id=>wellbeingMetaById(id)||model.getLesson?.(id)};
}
