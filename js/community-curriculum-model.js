import {WEEKLY_PLANS,EXTENDED_UNITS} from './community-weekly-data.js?v=20261223-course6';
import {CORE_PRACTICE_ROWS} from './community-core-practice-data.js?v=20261223-course6';
import {SUBJECT_BANK} from './community-subject-bank.js?v=20261223-course6';
import {COURSE_OUTLINE_ROWS,COURSE_CONCEPT_ROWS} from './community-course-data.js?v=20261223-course6';
import {EXPANSION_CONCEPT_ROWS,EXPANSION_ASSESSMENT_ROWS} from './community-course-expansion-data.js?v=20261223-course6';
import {PATHWAY_DATA} from './community-course-pathway-data.js?v=20261225-pathways1';
import {ORIGINAL_UNITS} from './community-curriculum-data.js';
import {PUBLIC_LEARNING_COLLECTIONS} from './community-access-packs.js';

export const SOURCES={
 early:'https://www.nerdc.gov.ng/content_manager/spc_achievements.html',
 basic:'https://www.nerdc.gov.ng/content_manager/new_curriculum_home.html',
 senior:'https://www.nerdc.gov.ng/content_manager/new_senior_curriculum_home.html',
 subjects:'https://www.nerdc.gov.ng/content_manager/Press%20Release%20On%20New%20FG%20Curriculum.pdf',
 ministry:'https://nerdc.gov.ng/content_manager/pdf_files/Press%20Release%20On%20New%20FG%20Curriculum.pdf'
};
const coreBasic=['English Studies','Mathematics','One Nigerian language','Physical & Health Education','Christian Religious Studies or Islamic Studies (as applicable)','Nigerian History','Social and Citizenship Studies','Cultural & Creative Arts'];
const nursery=['Language and communication','Early numeracy','Health and social habits','Creative and physical development','Nature and observation'];
export const TRADE=['Solar photovoltaic installation and maintenance','Fashion design and garment making','Livestock farming','Beauty and cosmetology','Computer hardware and GSM repairs','Horticulture and crop production'];
export const PATHWAYS={
 Science:['Biology','Chemistry','Physics','Agriculture','Further Mathematics','Physical Education','Health Education','Foods & Nutrition','Geography','Technical Drawing'],
 Humanities:['Nigerian History','Government','Christian Religious Studies','Islamic Studies','One Nigerian language','French','Arabic','Visual Arts','Music','Literature in English','Home Management','Catering craft'],
 Business:['Accounting','Commerce','Marketing','Economics']
};
export const GRADE_GROUPS=[
 {label:'Early years',note:'Proposed readiness stages, not national age bands',grades:['Nursery 1','Nursery 2','Nursery 3']},
 {label:'Lower primary',note:'Primary 1–3',grades:['Primary 1','Primary 2','Primary 3']},
 {label:'Upper primary',note:'Primary 4–6',grades:['Primary 4','Primary 5','Primary 6']},
 {label:'Junior secondary',note:'JSS 1–3',grades:['JSS 1','JSS 2','JSS 3']},
 {label:'Senior secondary',note:'SS 1–3 · pathways',grades:['SS 1','SS 2','SS 3']}
];
export const GRADES=GRADE_GROUPS.flatMap(g=>g.grades);
export const gradeSlug=grade=>grade.toLowerCase().replaceAll(' ','-');
export function offerings(grade){
 if(grade.startsWith('Nursery'))return [{name:'Developmental domains',subjects:nursery}];
 if(grade.startsWith('Primary')){
  const upper=Number(grade.split(' ')[1])>=4;
  return [{name:'Core subject framework',subjects:[...coreBasic,upper?'Basic Science and Technology':'Basic Science',...(upper?['Basic Digital Literacy','Pre-vocational Studies']:[])]},{name:'Optional offerings',subjects:[...(upper?['French']:[]),'Arabic Language']}];
 }
 if(grade.startsWith('JSS'))return [{name:'Core subject framework',subjects:[...coreBasic,'Intermediate Science','Digital Technologies','Business Studies','One trade subject']},{name:'Trade choices (choose one)',subjects:TRADE},{name:'Optional offerings',subjects:['French','Arabic Language']}];
 if(grade.startsWith('SS '))return [{name:'Core subject framework',subjects:['English Language','General Mathematics','Citizenship and Heritage Studies','Digital Technologies','One trade subject']},...Object.entries(PATHWAYS).map(([name,subjects])=>({name:name+' pathway offerings',subjects})),{name:'Trade choices (choose one)',subjects:TRADE}];
 return [];
}
const normalize=value=>String(value).normalize('NFKC').toLowerCase().trim();
function subjectOf(p,grade){
 if(grade.startsWith('Nursery'))return p.subject==='Numeracy'?'Early numeracy':p.subject;
 if(p.subject==='English Language'&&!grade.startsWith('SS '))return 'English Studies';
 if(p.subject==='Mathematics'&&grade.startsWith('SS '))return 'General Mathematics';
 if(p.subject==='Social Studies'||p.subject==='Civic Education')return 'Social and Citizenship Studies';
 if(p.subject==='Basic Science'&&grade.startsWith('JSS'))return 'Intermediate Science';
 if(p.subject==='Basic Science'&&/^Primary [456]$/.test(grade))return 'Basic Science and Technology';
 return p.subject;
}
const existing=PUBLIC_LEARNING_COLLECTIONS.flatMap(collection=>collection.packs.map(p=>{
 const grade=p.className==='Nursery'?'Nursery 1':p.className;
 return {...p,id:'pack-'+p.id,grade,subject:subjectOf(p,grade),originalSubject:p.subject,term:null,kind:'pack',reviewStatus:'educator-review-pending',source:collection.source,notice:collection.notice};
}));
const codeGrades={N:'Nursery',P:'Primary',J:'JSS',S:'SS'};
const gradeFor=code=>codeGrades[code[0]]+' '+code.slice(1);
const levelCode=grade=>Object.keys(codeGrades).find(k=>grade.startsWith(codeGrades[k]+' '));
const coreSubject=(grade,strand)=>grade.startsWith('Nursery')?(strand==='M'?'Early numeracy':'Language and communication'):grade.startsWith('SS ')?(strand==='M'?'General Mathematics':'English Language'):(strand==='M'?'Mathematics':'English Studies');
const plans=new Map(WEEKLY_PLANS.map(p=>[p.grade+'|'+p.term,p]));
const miniNote=(grade)=>grade.startsWith('Nursery')?'With a trusted adult, use safe pictures or accessible gestures; participation is voluntary.':grade.startsWith('Primary')?'Try on paper, then explain or show how your answer follows the example. Ask an educator for help if needed.':'Show your reasoning, including units, evidence or qualifications where relevant. Ask an educator to check your explanation.';
export const CORE_PRACTICE_UNITS=CORE_PRACTICE_ROWS.map(([code,term,strand,week,explanation,example,practice,answer])=>{
 const grade=gradeFor(code),plan=plans.get(grade+'|'+term),objective=plan.weeks[week-1][strand==='M'?'math':'language'];
 const checks=[{question:practice,answer},{question:'Explain the key idea from the worked example in your own words, using the picture, calculation or sentence if useful.',answer:'Compare your explanation with this model: '+example+' Key idea: '+explanation}];
 return {id:'weekly-'+code.toLowerCase()+'-t'+term+'-'+strand.toLowerCase()+'-w'+week,grade,term,strand,week,subject:coreSubject(grade,strand),title:objective,explanation,example,practice,answer,checks,activity:miniNote(grade),kind:'lesson',format:'focused-practice',reviewStatus:'educator-review-pending',alignment:'subject-framework-only'};
});
const coreSubjects=new Set(['Early numeracy','Language and communication','Mathematics','English Studies','English Language','General Mathematics','One trade subject']);
const bankIndex=new Map(SUBJECT_BANK.map(row=>[[row[0],row[1],row[2]].join('|'),row]));
const subjectSlug=s=>normalize(s).replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const bandActivity=grade=>{
 const level=Number(grade.split(' ').at(-1));
 if(grade.startsWith('Nursery'))return 'Adult-guided: use drawings or safe familiar materials, model the example, and allow a choice, sign or gesture instead of spoken answers.';
 if(grade.startsWith('Primary'))return level<=3?'Draw or label a simple example and explain it in one sentence with teacher support.':'Apply the concept to a different fictional example and compare it with the model in two sentences.';
 if(grade.startsWith('JSS'))return 'Create an original diagram, table or short response using fictional information, then explain your method and what evidence supports it.';
 return 'Develop an original application using supplied or fictional data. State assumptions, compare with the worked model, explain limitations and ask your subject teacher for feedback.';
};
export const SUBJECT_STARTERS=GRADES.flatMap(grade=>[...new Set(offerings(grade).flatMap(x=>x.subjects))].filter(s=>!coreSubjects.has(s)).flatMap(subject=>[1,2,3].map(term=>{
 const band=levelCode(grade),row=bankIndex.get([subject,band,term].join('|'))||bankIndex.get([subject,'*',term].join('|'));
 if(!row)throw new Error('Missing subject starter: '+grade+' '+subject+' '+term);
 const [,scope,,title,explanation,example,practice,answer]=row;
 return {id:'starter-'+gradeSlug(grade)+'-t'+term+'-'+subjectSlug(subject),grade,subject,term,title,explanation,example,practice,answer,checks:[{question:practice,answer},{question:'Apply the central idea to a second fictional example. Explain why your result or interpretation fits.',answer:'Use the key idea and worked example as your rubric. '+explanation+' '+example}],activity:bandActivity(grade),kind:'lesson',format:'subject-starter',sourceModule:subjectSlug(subject)+'-'+scope.toLowerCase()+'-t'+term,week:null,strand:null,reviewStatus:'educator-review-pending',alignment:'subject-framework-only'};
})));
// Class-specific original subject outlines: five concept/application pairs per term.
const courseKey=(grade,subject,term)=>[grade,subject,Number(term)].join('|');
const outlineByKey=new Map();
const allCourseConcepts=[...COURSE_CONCEPT_ROWS,...EXPANSION_CONCEPT_ROWS];
const conceptByKey=new Map(allCourseConcepts.map(row=>[courseKey(row[0],row[1],row[2])+'|'+row[3],row]));
const subjectWeekId=(grade,subject,term,week,pathway=null)=>'course-'+gradeSlug(grade)+'-'+subjectSlug(subject)+(pathway?'-path-'+pathway:'')+'-t'+term+'-w'+week;
const pathwayKey=(grade,subject,term,pathway)=>courseKey(grade,subject,term)+'|'+pathway;
const pathwayById=new Map(PATHWAY_DATA.map(entry=>[entry.id,entry]));
if(pathwayById.size!==PATHWAY_DATA.length)throw Error('Duplicate pathway ID');
const pathwayChoices=new Map();
for(const [grade,subject] of COURSE_OUTLINE_ROWS){
 const choices=PATHWAY_DATA.filter(entry=>entry.subject===subject).map(({id,label})=>Object.freeze({id,label}));
 if(choices.length)pathwayChoices.set([grade,subject].join('|'),Object.freeze(choices));
}
export const getSubjectPathways=(grade,subject)=>pathwayChoices.get([grade,subject].join('|'))||[];
export const getPathwayLabel=pathway=>pathwayById.get(pathway)?.label||'';
const isPathway=(grade,subject,pathway)=>getSubjectPathways(grade,subject).some(choice=>choice.id===pathway);
const pathwayPlanByKey=new Map();
const conceptObjective=(grade,topic,row)=>row?.[10]||(grade.startsWith('Nursery')?'With adult support, explore the idea “'+topic+'” and show understanding through an accessible picture, gesture, words or observation.':grade.startsWith('Primary')?'Describe the key idea in “'+topic+'” using a familiar example and explain a response.':grade.startsWith('JSS')?'Explain the key idea in “'+topic+'” and illustrate it with a reasoned example.':'Explain the principles behind “'+topic+'” and analyse a worked example with supporting reasoning.');
const practiceObjective=(grade,topic)=>grade.startsWith('Nursery')?'Use a safe adult-guided activity to show understanding of “'+topic+'”.':grade.startsWith('Primary')?'Use a new example to apply the idea “'+topic+'” and explain the response.':grade.startsWith('JSS')?'Apply the idea “'+topic+'” using evidence or a worked example.':'Analyse a new case related to “'+topic+'”, justify the reasoning and consider limitations.';
export const COURSE_PLANS=COURSE_OUTLINE_ROWS.flatMap(([grade,subject,...terms])=>terms.map((topics,t)=>{
 const term=t+1,key=courseKey(grade,subject,term);
 if(outlineByKey.has(key)||!offerings(grade).some(g=>g.subjects.includes(subject))||coreSubjects.has(subject))throw Error('Invalid course outline '+key);
 const weeks=topics.flatMap((topic,i)=>{
  const row=conceptByKey.get(key+'|'+(i+1));
  return [{week:i*2+1,topic,stage:'Learn',objective:conceptObjective(grade,topic,row),lessonId:row?subjectWeekId(grade,subject,term,i*2+1):null},
   {week:i*2+2,topic,stage:'Apply',objective:row?row[8]:practiceObjective(grade,topic),lessonId:row?subjectWeekId(grade,subject,term,i*2+2):null}];
 });
 const plan={grade,subject,term,weeks,reviewStatus:'educator-review-pending',alignment:'subject-framework-only'};
 outlineByKey.set(key,plan);return plan;
}));
// Choice-specific plans are separate from the 657 baseline term outlines.
// A missing or invalid choice never falls back to another language or religion.
const pathwayConcepts=new Map();
for(const data of PATHWAY_DATA){
 for(const row of data.concepts){
  const [grade,subject,term,cluster]=row,key=pathwayKey(grade,subject,term,data.id)+'|'+cluster;
  if(subject!==data.subject||!isPathway(grade,subject,data.id)||!outlineByKey.has(courseKey(grade,subject,term))||!Number.isInteger(cluster)||cluster<1||cluster>5||pathwayConcepts.has(key))throw Error('Invalid pathway concept '+key);
  pathwayConcepts.set(key,row);
 }
}
export const PATHWAY_COURSE_PLANS=COURSE_PLANS.flatMap(plan=>getSubjectPathways(plan.grade,plan.subject).map(choice=>{
 const {grade,subject,term}=plan,pathway=choice.id,key=pathwayKey(grade,subject,term,pathway);
 const weeks=plan.weeks.map(w=>{
  const row=pathwayConcepts.get(key+'|'+Math.ceil(w.week/2));
  if(!row)throw Error('Missing pathway concept '+key+' week '+w.week);
  return {...w,objective:w.stage==='Learn'?conceptObjective(grade,w.topic,row):row[8],lessonId:subjectWeekId(grade,subject,term,w.week,pathway)};
 });
 const result={...plan,pathway,pathwayLabel:choice.label,weeks};
 pathwayPlanByKey.set(key,result);return result;
}));
export const getSubjectPlan=(grade,subject,term,pathway=null)=>pathway?(isPathway(grade,subject,pathway)?pathwayPlanByKey.get(pathwayKey(grade,subject,term,pathway)):undefined):outlineByKey.get(courseKey(grade,subject,term));
function buildSubjectWeeklyUnits(rows,pathway=null){return rows.flatMap(([grade,subject,term,cluster,explanation,example,practice,answer,application,response,authoredObjective,teacherNote])=>{
 const plan=getSubjectPlan(grade,subject,term,pathway);if(!plan)throw Error('Invalid linked concept');
 const topic=plan.weeks[cluster*2-2].topic;
 const base={grade,subject,term,topic,cluster,...(pathway?{pathway,pathwayLabel:getPathwayLabel(pathway)}:{}),kind:'lesson',format:'subject-weekly',reviewStatus:'educator-review-pending',alignment:'subject-framework-only',strand:null,teacherNote:teacherNote||null,conceptId:(pathway?pathwayKey(grade,subject,term,pathway):courseKey(grade,subject,term))+'|'+cluster};
 const teach=cluster*2-1,apply=cluster*2;
 return [{...base,id:subjectWeekId(grade,subject,term,teach,pathway),week:teach,stage:'Learn',title:topic,objective:plan.weeks[teach-1].objective,explanation,example,practice,answer,checks:[{question:practice,answer}],activity:grade.startsWith('Nursery')?'Invite a comfortable picture, gesture or spoken response with adult support. Repeat the model with a different safe illustration before the application week.':'Prepare for the application week by explaining the model and noting one question. Use only safe paper-based activities, labelled diagrams or approved simulations.'},
 {...base,id:subjectWeekId(grade,subject,term,apply,pathway),week:apply,stage:'Apply',title:'Apply: '+topic,objective:plan.weeks[apply-1].objective,explanation:'Revisit the concept: '+explanation,example,practice:application,answer:response,checks:[{question:application,answer:response}],activity:grade.startsWith('Nursery')?'Invite the child to show what they noticed or tried in a way that feels comfortable. Accept a gesture, picture, verbal answer or quiet observation; do not require disclosure or compare children.':'Compare your reasoning with the model response. Identify one supporting observation, calculation or diagram and one limitation where relevant. Ask your teacher for feedback.',relatedLesson:subjectWeekId(grade,subject,term,teach,pathway)}];
});}
export const SUBJECT_WEEKLY_UNITS=buildSubjectWeeklyUnits(allCourseConcepts);
export const PATHWAY_WEEKLY_UNITS=PATHWAY_DATA.flatMap(entry=>buildSubjectWeeklyUnits(entry.concepts,entry.id));
export const WEEKLY_UNITS=[...EXTENDED_UNITS.filter(u=>u.week!==null),...CORE_PRACTICE_UNITS];
export const LESSONS=[...ORIGINAL_UNITS.map(p=>({...p,kind:'lesson'})),...EXTENDED_UNITS.map(p=>({...p,kind:'lesson'})),...CORE_PRACTICE_UNITS,...SUBJECT_WEEKLY_UNITS,...PATHWAY_WEEKLY_UNITS,...SUBJECT_STARTERS,...existing];
const lessonById=new Map(LESSONS.map(item=>[item.id,item]));
const weeklyByKey=new Map(WEEKLY_UNITS.map(p=>[[p.grade,p.term,p.week,p.strand].join('|'),p]));
const lessonsByGrade=new Map(GRADES.map(g=>[g,LESSONS.filter(item=>item.grade===g)]));
export const getSubjectTerm=(grade,subject,term,pathway=null)=>LESSONS.filter(item=>item.grade===grade&&item.subject===subject&&item.term===Number(term)&&(item.pathway||null)===(pathway||null));
export { WEEKLY_PLANS, EXTENDED_UNITS };
export const getTermPlan=(grade,term)=>plans.get(grade+'|'+Number(term));
export const getWeeklyLesson=(grade,term,week,strand)=>weeklyByKey.get([grade,Number(term),Number(week),strand].join('|'));
export function getTermReview(grade,term){
 // One objective-specific check for each of the twenty planned goals, in weekly order.
 const plan=getTermPlan(grade,term);if(!plan)return [];
 return plan.weeks.flatMap(({week})=>['M','L'].map(strand=>getWeeklyLesson(grade,term,week,strand)).filter(Boolean).map(unit=>({...unit.checks[0],week:unit.week,subject:unit.subject,title:unit.title,id:unit.id})));
}
export function getSubjectWeeklyLesson(grade,subject,term,week,pathway=null){
 const plan=getSubjectPlan(grade,subject,term,pathway),id=plan?.weeks.find(x=>x.week===Number(week))?.lessonId;
 return id?lessonById.get(id):undefined;
}
export function getSubjectReview(grade,subject,term,pathway=null){
 const plan=getSubjectPlan(grade,subject,term,pathway);
 if(!plan)return [];
 return plan.weeks.map(w=>getSubjectWeeklyLesson(grade,subject,term,w.week,pathway)).filter(Boolean).map(u=>({...u.checks[0],id:u.id,week:u.week,subject:u.subject,title:u.title,...(pathway?{pathway,pathwayLabel:getPathwayLabel(pathway)}:{})}));
}
// Independent authored assessment bank, separate from the weekly self-check papers.
const assessmentRowsByTerm=new Map();
function registerAssessment(rows,pathway=null){
for(const [grade,subject,term,cluster,question,answer,marks=4] of rows){
 const key=pathway?pathwayKey(grade,subject,term,pathway):courseKey(grade,subject,term);
 const unit=getSubjectWeeklyLesson(grade,subject,term,cluster*2-1,pathway);
 if(!unit||question===unit.practice||question===getSubjectWeeklyLesson(grade,subject,term,cluster*2,pathway).practice)throw Error('Invalid independent assessment '+key);
 const list=assessmentRowsByTerm.get(key)||[];
 if(list.some(q=>q.number===cluster))throw Error('Duplicate independent assessment '+key+'|'+cluster);
 list.push({id:unit.id,week:unit.week,subject,title:unit.title,question,answer,number:cluster,marks:grade.startsWith('Nursery')?null:marks,...(pathway?{pathway,pathwayLabel:getPathwayLabel(pathway)}:{})});
 assessmentRowsByTerm.set(key,list);
}}
registerAssessment(EXPANSION_ASSESSMENT_ROWS);
for(const entry of PATHWAY_DATA)registerAssessment(entry.assessments,entry.id);
export function getIndependentAssessment(grade,subject,term,pathway=null){
 if(pathway&&!isPathway(grade,subject,pathway))return null;
 const questions=assessmentRowsByTerm.get(pathway?pathwayKey(grade,subject,term,pathway):courseKey(grade,subject,term));
 if(!questions||questions.length!==5)return null;
 const observation=grade.startsWith('Nursery'),totalMarks=observation?null:questions.reduce((sum,q)=>sum+q.marks,0);
 return {grade,subject,term:Number(term),...(pathway?{pathway,pathwayLabel:getPathwayLabel(pathway)}:{}),kind:observation?'observation':'independent-draft',questions,totalMarks,duration:observation?'Adult-guided, flexible and unscored':totalMarks===40?'Suggested 50–60 min, educator adapts timing':'Suggested 30–40 min, educator adapts timing',reviewStatus:'educator-review-pending'};
}
// Preserve the existing weekly self-check paper; the independent bank is a separate route.
export function getAssessmentDraft(grade,subject,term,pathway=null){
 if(pathway&&!isPathway(grade,subject,pathway))return null;
 const checks=subject==='core'?getTermReview(grade,term):getSubjectReview(grade,subject,term,pathway);
 if(checks.length!==(subject==='core'?20:10))return null;
 const early=grade.startsWith('Nursery');
 const questions=checks.map((c,i)=>({...c,number:i+1,marks:early?null:2}));
 return {grade,subject,term:Number(term),...(pathway?{pathway,pathwayLabel:getPathwayLabel(pathway)}:{}),kind:'practice',questions,totalMarks:early?null:questions.length*2,duration:early?'Adult-guided, flexible and unscored':subject==='core'?'Suggested 30–45 min, flexible pace':'Suggested 25–35 min, flexible pace',reviewStatus:'educator-review-pending'};
}
export function filterLessons({grade,subject='all',term='all',query='',pathway=null}) {
 if(pathway&&!isPathway(grade,subject,pathway))return [];
 const words=normalize(query).split(/\s+/).filter(Boolean);
 return (lessonsByGrade.get(grade)||[]).filter(item=>(item.pathway||null)===(pathway||null)&&(subject==='all'||item.subject===subject)&&(term==='all'||(term==='supplementary'?item.term===null:item.term===Number(term)))&&words.every(word=>normalize([item.title,item.subject,item.explanation??'',item.checks?.map(c=>c.question).join(' ')??'',item.sections?.flatMap(s=>[s.title,...s.blocks.flatMap(b=>b.items)]).join(' ')??''].join(' ')).includes(word)));
}
export function countSubject(grade,subject,pathway=null){return (lessonsByGrade.get(grade)||[]).filter(p=>p.subject===subject&&(p.pathway||null)===(pathway||null)).length;}
export function getLesson(id){return lessonById.get(id);}
