import {STAGING_API,PlatformError,statusMessage} from './platform.ts';
export const ACADEMY_NATIVE_PATH='/v1/academy-workspace/native';
export const ACADEMY_PREVIEW_STATUS='original-draft-teacher-review-pending';
export const ACADEMY_PAGE_SIZE=24;
export type LessonSummary={id:string;level:string;subject:string;title:string;objective:string;durationMinutes?:number};
export type Lesson=LessonSummary&{prerequisites?:string;sections:{heading:string;text:string}[];questions:{prompt:string;choices:string[];answer:number;explanation:string}[]};
export type Catalogue={items:LessonSummary[];total:number;page:number;pageSize:number;levels:string[];subjects:string[]};
export type CatalogueQuery={page:number;search:string;level:string;subject:string};
export type AcademyRequest=({action:'catalogue'}&CatalogueQuery)|{action:'lesson';lessonId:string};
export type AcademyResult=Catalogue|Lesson;
type R=Record<string,unknown>;
const obj=(v:unknown):R=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid Academy response.');return v as R;};
const string=(v:unknown,max:number):string=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('Invalid Academy text.');return v;};
const id=(v:unknown)=>{const s=string(v,120);if(!/^[A-Za-z0-9_-]{1,120}$/.test(s))throw Error('Invalid lesson identifier.');return s;};
const list=(v:unknown,max:number):unknown[]=>{if(!Array.isArray(v)||v.length>max)throw Error('Invalid Academy list.');return v;};
const integer=(v:unknown,max:number):number=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0||v>max)throw Error('Invalid Academy number.');return v;};
function summary(v:unknown):LessonSummary{
  const x=obj(v);
  return {id:id(x.id),level:string(x.level,120),subject:string(x.subject,120),title:string(x.title,240),objective:string(x.objective,2000),
    ...(x.durationMinutes===undefined?{}:{durationMinutes:integer(x.durationMinutes,240)})};
}
function base(raw:unknown):R{
  const v=obj(raw);
  if(v.schemaVersion!==1||v.reviewStatus!==ACADEMY_PREVIEW_STATUS)throw Error('Unsupported Academy preview.');
  return v;
}
export function parseCatalogue(raw:unknown,query:CatalogueQuery):Catalogue{
  const v=base(raw),items=list(v.items,ACADEMY_PAGE_SIZE).map(summary),total=integer(v.total,10000),page=integer(v.page,10000);
  if(page!==query.page||v.pageSize!==ACADEMY_PAGE_SIZE||new Set(items.map(item=>item.id)).size!==items.length||
    items.length!==Math.min(ACADEMY_PAGE_SIZE,Math.max(0,total-page*ACADEMY_PAGE_SIZE)))throw Error('Invalid Academy page.');
  const levels=list(v.levels,1000).map(x=>string(x,120)),subjects=list(v.subjects,1000).map(x=>string(x,120));
  if(items.some(item=>!levels.includes(item.level)||!subjects.includes(item.subject)||(query.level&&query.level!==item.level)||(query.subject&&query.subject!==item.subject)))throw Error('Invalid Academy filter.');
  return {items,total,page,pageSize:ACADEMY_PAGE_SIZE,levels,subjects};
}
export function parseLesson(raw:unknown,lessonId:string):Lesson{
  const v=obj(base(raw).lesson),s=summary(v);
  if(s.id!==lessonId)throw Error('Unexpected lesson returned.');
  const sections=list(v.sections,100).map(item=>{const r=obj(item);return {heading:string(r.heading,240),text:string(r.text,16000)};});
  if(!sections.length)throw Error('Missing lesson content.');
  const questions=list(v.questions,100).map(item=>{
    const r=obj(item),choices=list(r.choices,12).map(x=>string(x,1000));
    if(choices.length<2)throw Error('Invalid self-check.');
    return {prompt:string(r.prompt,2000),choices,answer:integer(r.answer,choices.length-1),explanation:string(r.explanation,4000)};
  });
  return {...s,...(v.prerequisites===undefined?{}:{prerequisites:string(v.prerequisites,3000)}),sections,questions};
}
/** Only this fixed staging endpoint; no arbitrary URL, account ID, or support-school selector. */
export async function readAcademy(tokenProvider:()=>Promise<string>,input:AcademyRequest,request:typeof fetch=fetch):Promise<AcademyResult>{
  let body:AcademyRequest;
  if(input.action==='catalogue'){
    const {page,search,level,subject}=input;
    integer(page,10000);
    for(const value of [search,level,subject])if(typeof value!=='string'||value.length>120||/[\u0000-\u001f\u007f]/.test(value))throw new PlatformError('Invalid Academy filters.',400);
    body={action:'catalogue',page,search,level,subject};
  }else if(input.action==='lesson'){body={action:'lesson',lessonId:id(input.lessonId)};}
  else throw new PlatformError('Invalid Academy request.',400);
  const token=await tokenProvider();
  if(!token||/[\r\n]/.test(token))throw new PlatformError('Sign in first.',401);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    let response:Response;
    try{response=await request(STAGING_API+ACADEMY_NATIVE_PATH,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});}
    catch{throw new PlatformError('Could not connect to Academy. Check your internet connection and try again.');}
    if(!response.ok)throw new PlatformError(response.status===404?'The staging Academy service or lesson is not available.':statusMessage(response.status),response.status);
    try{const raw=await response.json();return body.action==='catalogue'?parseCatalogue(raw,body):parseLesson(raw,body.lessonId);}
    catch{throw new PlatformError('Academy returned unexpected materials. Please try again later.');}
  }finally{clearTimeout(timer);}
}
