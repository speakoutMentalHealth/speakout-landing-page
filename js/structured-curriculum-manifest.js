import {WELLBEING_SUBJECT,wellbeingMetaById} from "./wellbeing-strand.js";
// Builds REVIEW DRAFTS only from the existing curriculum model; no inferred
// national requirements, approved marks, assignments or educator sign-off.
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!/^__.*__$/.test(v)&&!["constructor","prototype"].includes(v);
const unique=xs=>Array.isArray(xs)&&xs.every(id)&&new Set(xs).size===xs.length;
const coreFor=g=>g.startsWith("Nursery")?["Early numeracy","Language and communication"]:g.startsWith("SS ")?["General Mathematics","English Language"]:["Mathematics","English Studies"];
const weeks=(model,grade,subject,term,pathway)=>Array.from({length:10},(_,i)=>{
 const n=i+1,core=coreFor(grade),strand=subject===core[0]?"M":subject===core[1]?"L":null;
 const item=strand?model.getWeeklyLesson(grade,term,n,strand):model.getSubjectWeeklyLesson(grade,subject,term,n,pathway);
 return item&&item.grade===grade&&item.subject===subject&&item.term===term&&item.week===n&&(item.pathway||null)===(pathway||null)&&id(item.id)?item.id:null;
});
export function curriculumCoverage(model){
 return model.GRADES.map(grade=>{
  const groups=model.offerings(grade),subjects=[...new Set(groups.flatMap(x=>x.subjects))].filter(s=>s!=="One trade subject");
  const offerings=subjects.flatMap(subject=>{
   const choices=model.getSubjectPathways(grade,subject);
   return (choices.length?choices:[{id:null,label:null}]).map(choice=>({subject,pathway:choice.id,terms:[1,2,3].map(term=>({term,linkedWeeks:weeks(model,grade,subject,term,choice.id).filter(Boolean).length,draftAssessment:!!model.getIndependentAssessment(grade,subject,term,choice.id)}))}));
  });
  return {grade,gradeId:slug(grade),status:"review-required",offeringVariants:offerings.length,completeLinkedVariants:offerings.filter(o=>o.terms.every(t=>t.linkedWeeks===10)).length,offerings};
 });
}
export function buildPolicyDraft(model,{grade,version,sourceCommit,reviewRef,subjects,assignments,thresholds}){
 if(!model.GRADES.includes(grade)||!id(version)||!id(reviewRef)||!/^[a-f0-9]{40}$/.test(sourceCommit)||!Array.isArray(subjects)||!subjects.length||subjects.length>30)throw Error("Class, version, independent review reference and explicit compulsory subject selection are required.");
 const choices=new Map(),available=new Set(model.offerings(grade).flatMap(g=>g.subjects));
 for(const item of subjects){
  if(!item||typeof item.subject!=="string"||!available.has(item.subject)||item.subject==="One trade subject"||choices.has(item.subject))throw Error("Choose each actual subject once; select a concrete trade instead of the placeholder.");
  const paths=model.getSubjectPathways(grade,item.subject);
  if(paths.length?!paths.some(p=>p.id===item.pathway):item.pathway!==null)throw Error("Select an explicit available language or study pathway.");
  choices.set(item.subject,item.pathway);
 }
 const core=model.offerings(grade)[0].subjects.filter(s=>s!=="One trade subject");
 if(core.some(s=>!choices.has(s)))throw Error("All core subjects in the existing framework must be explicitly selected.");
 if(!grade.startsWith("Nursery")&&!grade.startsWith("Primary")){
  const trades=model.offerings(grade).find(g=>g.name==="Trade choices (choose one)")?.subjects||[];
  if([...choices.keys()].filter(s=>trades.includes(s)).length!==1)throw Error("Select exactly one available trade.");
  if(grade.startsWith("SS ")&&!model.offerings(grade).filter(g=>g.name.includes("pathway offerings")).some(g=>g.subjects.some(s=>choices.has(s))))throw Error("Select approved senior-secondary pathway subjects.");
 }
 const terms=[1,2,3].map(term=>{
  const lessons=[...choices].flatMap(([subject,pathway])=>weeks(model,grade,subject,term,pathway));
  if(lessons.some(x=>!x)||!unique(lessons))throw Error("Term "+term+" has missing, mismatched or duplicate linked lessons. Keep this class in review.");
  // An educator must supply actual reviewed assignment identifiers, never generated placeholders.
  const required=assignments?.[term];
  if(!unique(required)||!required.length||required.length>1000)throw Error("Term "+term+" requires distinct reviewed assignment identifiers.");
  return {term,lessons,assignments:required,subjects:[...choices.keys()].map(slug)};
 });
 if(!unique(terms[0].subjects))throw Error("Duplicate subject identifiers.");
 const limits=thresholds||{minimumCA:60,minimumSubject:60,minimumOverall:70,minimumExam:60};
 if(!["minimumCA","minimumSubject","minimumOverall","minimumExam"].every(k=>typeof limits[k]==="number"&&Number.isFinite(limits[k])&&limits[k]>=0&&limits[k]<=100))throw Error("Invalid policy thresholds.");
 return {status:"draft-review-required",grade:slug(grade),version,sourceCommit,reviewRef,policy:{assessmentMode:grade.startsWith("Nursery")?"observation":"exam",minimumCA:limits.minimumCA,minimumSubject:limits.minimumSubject,minimumOverall:limits.minimumOverall,minimumExam:limits.minimumExam,terms}};
}

// Convert only a selected, linked curriculum lesson into a review proposal.
// This never includes the independent assessment bank or fabricates missing text.
export function buildLessonProposal(model,draft,term,lessonId,lessonReviewRef){
 if(draft?.status!=="draft-review-required"||!id(draft.version)||!id(lessonReviewRef)||!/^[a-f0-9]{40}$/.test(draft.sourceCommit)||![1,2,3].includes(term)||!id(lessonId)||!draft.policy?.terms?.[term-1]?.lessons?.includes(lessonId))throw Error("Choose a pinned lesson from the selected curriculum draft.");
 const lesson=model.getLesson?.(lessonId);
 if(!lesson||lesson.id!==lessonId||slug(lesson.grade)!==draft.grade||lesson.term!==term||typeof lesson.title!=="string"||!lesson.title.trim()||lesson.title.length>160)throw Error("The linked lesson is missing or mismatched.");
 const wellbeing=wellbeingMetaById(lessonId);
 const fields=wellbeing?[["Learning objectives","objectives"],["Learning notes","explanation"],["Worked fictional example","example"],["Common misconception","mistakes"],["Practice activity","practice"],["Practice explanation","answer"],["Independent learning activity","activity"],["Revision and home practice","revision"],["Facilitator guidance","facilitator"],["Knowledge and skills assessment","assessment"]]:[["Learning notes","explanation"],["Worked example","example"],["Practice activity","practice"],["Practice explanation","answer"],["Independent learning activity","activity"]];
 if(wellbeing&&(lesson.subject!==WELLBEING_SUBJECT||lesson.week!==wellbeing.week||lesson.reviewStatus!=="educator-review-pending"))throw Error("Select the protected, source-linked wellbeing draft.");
 const sections=fields.map(([heading,k])=>{const text=lesson[k];if(typeof text!=="string"||!text.trim()||text.length>4000)throw Error("The linked lesson requires educator editing before publication: "+heading+".");return {heading,text};});
 const body={title:lesson.title,sections};
 if(JSON.stringify(body).length>32000)throw Error("The lesson exceeds the protected lesson format.");
 return {grade:draft.grade,version:draft.version,term,lessonId,sourceCommit:draft.sourceCommit,reviewRef:lessonReviewRef,body};
}
