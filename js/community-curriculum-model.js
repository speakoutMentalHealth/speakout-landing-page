import {WEEKLY_PLANS,EXTENDED_UNITS} from './community-weekly-data.js?v=20261223-weekly2';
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
export const LESSONS=[...ORIGINAL_UNITS.map(p=>({...p,kind:'lesson'})),...EXTENDED_UNITS.map(p=>({...p,kind:'lesson'})),...existing];
export { WEEKLY_PLANS, EXTENDED_UNITS };
export const getTermPlan=(grade,term)=>WEEKLY_PLANS.find(p=>p.grade===grade&&p.term===Number(term));
export const getWeeklyLesson=(grade,term,week,strand)=>EXTENDED_UNITS.find(p=>p.grade===grade&&p.term===Number(term)&&p.week===Number(week)&&p.strand===strand);
export function getTermReview(grade,term){
 const anchors=EXTENDED_UNITS.filter(p=>p.grade===grade&&p.term===Number(term)&&p.week!==null);
 const originals=ORIGINAL_UNITS.filter(p=>p.grade===grade&&p.term===Number(term)&&anchors.some(a=>a.subject===p.subject));
 return [...anchors.flatMap(p=>p.checks.map(check=>({...check,subject:p.subject,title:p.title,id:p.id}))),...originals.map(p=>({question:p.practice,answer:p.answer,subject:p.subject,title:p.title,id:p.id}))];
}
export function filterLessons({grade,subject='all',term='all',query=''}) {
 const words=normalize(query).split(/\s+/).filter(Boolean);
 return LESSONS.filter(item=>item.grade===grade&&(subject==='all'||item.subject===subject)&&(term==='all'||(term==='supplementary'?item.term===null:item.term===Number(term)))&&words.every(word=>normalize([item.title,item.subject,item.explanation??'',item.checks?.map(c=>c.question).join(' ')??'',item.sections?.flatMap(s=>[s.title,...s.blocks.flatMap(b=>b.items)]).join(' ')??''].join(' ')).includes(word)));
}
export function countSubject(grade,subject){return LESSONS.filter(p=>p.grade===grade&&p.subject===subject).length;}
export function getLesson(id){return LESSONS.find(item=>item.id===id);}
