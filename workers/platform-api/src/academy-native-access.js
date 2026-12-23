import {canEnterAcademyWorkspace} from "../../../js/academy-workspace-policy.js";

// This is the existing protected Academy preview collection, not formal course assessment.
export const ACADEMY_PREVIEW_STATUS="original-draft-teacher-review-pending";
export const ACADEMY_PAGE_SIZE=24;
const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(id);
const text=(value,max=8000)=>typeof value==="string"&&value.trim()&&value.length<=max?value.trim():null;
const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const only=(value,keys)=>record(value)&&Object.keys(value).every(key=>keys.includes(key));
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"cache-control":"private, no-store","content-type":"application/json; charset=utf-8"}});
const error=(message,status)=>reply({error:message},status);

function summary(lesson){
  if(!record(lesson)||!validId(lesson.id))return null;
  const level=text(lesson.level,120),subject=text(lesson.subject,120),title=text(lesson.title,240),objective=text(lesson.objective,2000);
  if(!level||!subject||!title||!objective)return null;
  return {id:lesson.id,level,subject,title,objective,...(Number.isInteger(lesson.durationMinutes)&&lesson.durationMinutes>0&&lesson.durationMinutes<=240?{durationMinutes:lesson.durationMinutes}:{})};
}
function projectLesson(lesson){
  const base=summary(lesson);
  if(!base||!Array.isArray(lesson.sections)||lesson.sections.length<1||lesson.sections.length>100||
    !Array.isArray(lesson.questions)||lesson.questions.length>100)return null;
  const sections=lesson.sections.map(s=>{
    if(!record(s))return null;
    const heading=text(s.heading,240),body=text(s.text,16000);
    return heading&&body?{heading,text:body}:null;
  });
  const questions=lesson.questions.map(q=>{
    if(!record(q)||!Array.isArray(q.choices)||q.choices.length<2||q.choices.length>12||
      !Number.isInteger(q.answer)||q.answer<0||q.answer>=q.choices.length)return null;
    const prompt=text(q.prompt,2000),choices=q.choices.map(c=>text(c,1000)),explanation=text(q.explanation,4000);
    return prompt&&explanation&&choices.every(Boolean)?{prompt,choices,answer:q.answer,explanation}:null;
  });
  if(sections.some(s=>!s)||questions.some(q=>!q))return null;
  const prerequisites=text(lesson.prerequisites,3000);
  return {...base,...(prerequisites?{prerequisites}:{}),sections,questions};
}
function filters(data){
  if(!only(data,["action","page","search","level","subject"]))return null;
  const page=data.page??0;
  if(!Number.isSafeInteger(page)||page<0||page>10000)return null;
  const result={page};
  for(const key of ["search","level","subject"]){
    const value=data[key]??"";
    if(typeof value!=="string"||value.length>120||/[\u0000-\u001f\u007f]/.test(value))return null;
    result[key]=value.trim();
  }
  return result;
}
function listSummaries(nativeData){
  if(!record(nativeData)||nativeData.schemaVersion!==2||nativeData.status!==ACADEMY_PREVIEW_STATUS||
    !Array.isArray(nativeData.lessons)||nativeData.lessons.length>10000)return null;
  const rows=nativeData.lessons.map(summary);
  if(rows.some(s=>!s)||new Set(rows.map(s=>s.id)).size!==rows.length)return null;
  return rows;
}
const base={schemaVersion:1,reviewStatus:ACADEMY_PREVIEW_STATUS};
const fold=value=>value.toLocaleLowerCase("en");
const facets=(rows,key)=>[...new Set(rows.map(row=>row[key]))].sort((a,b)=>a.localeCompare(b,"en",{numeric:true}));

/** Staging-only, read-only structured view of the same server-bundled protected draft data. */
export function academyNativeWorkspace(user,data,nativeData,stagingEnabled){
  if(stagingEnabled!==true)return error("Native Academy access is not available in this environment.",404);
  if(!canEnterAcademyWorkspace(user?.profile))return error("Approved learning account required.",403);
  if(!record(data)||!["catalogue","lesson"].includes(data.action))return error("Invalid Academy request.",400);
  const rows=listSummaries(nativeData);
  if(!rows)return error("Learning materials unavailable.",503);
  if(data.action==="catalogue"){
    const query=filters(data);
    if(!query)return error("Invalid catalogue filters.",400);
    const matches=rows.filter(row=>(!query.level||row.level===query.level)&&(!query.subject||row.subject===query.subject)&&
      (!query.search||fold(row.title+" "+row.subject+" "+row.level+" "+row.objective).includes(fold(query.search))));
    const offset=query.page*ACADEMY_PAGE_SIZE;
    return reply({...base,items:matches.slice(offset,offset+ACADEMY_PAGE_SIZE),total:matches.length,page:query.page,pageSize:ACADEMY_PAGE_SIZE,
      levels:facets(rows,"level"),subjects:facets(rows,"subject")});
  }
  if(!only(data,["action","lessonId"])||!validId(data.lessonId))return error("Invalid lesson identifier.",400);
  const lesson=nativeData.lessons.find(item=>item.id===data.lessonId);
  if(!lesson)return error("Lesson not found.",404);
  const projected=projectLesson(lesson);
  if(!projected)return error("Learning materials unavailable.",503);
  // The self-check answers are explicitly present in the existing ungraded web preview.
  // Never return external media candidates, reviewer identity, evidence URLs or formal course assessment data.
  return reply({...base,lesson:projected});
}
