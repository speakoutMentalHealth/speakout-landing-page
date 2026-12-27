import {CORE_STUDY_DATA} from './core-study-data.ts';
export type CoreLesson=Readonly<{id:string;subject:string;title:string;explanation:string;example:string;practice:string;answer:string}>;
export type CorePlan=Readonly<{planId:string;grade:string;term:number;lessons:readonly CoreLesson[]}>;
export const STUDY_MARKER_KIND='unreviewed-study-markers-v1';
export const CORE_PLANS=CORE_STUDY_DATA;
export const CORE_GRADES=[...new Set(CORE_PLANS.map(p=>p.grade))];
const plans=new Map(CORE_PLANS.map(p=>[p.planId,p]));
export function corePlan(planId:string):CorePlan {
  const p=plans.get(planId);
  if(!p)throw new Error('Unsupported core study plan.');
  return p;
}
export function corePlanFor(grade:string,term:number):CorePlan {
  const plan=CORE_PLANS.find(p=>p.grade===grade&&p.term===term);
  if(!plan)throw new Error('Unsupported core study plan.');
  return plan;
}
export function decodeCoreMask(planId:string,data:unknown):number {
  const p=corePlan(planId);
  if(data===undefined)return 0;
  if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid practice record.');
  const value=data as Record<string,unknown>;
  if(Object.keys(value).length!==2||value.kind!==STUDY_MARKER_KIND||typeof value.mask!=='number'||!Number.isSafeInteger(value.mask)||value.mask<0||value.mask>=2**p.lessons.length)throw new Error('Invalid practice record.');
  return value.mask;
}
export function markCoreLesson(planId:string,mask:number,lessonId:string,marked:boolean):number {
  const p=corePlan(planId);
  decodeCoreMask(planId,{kind:STUDY_MARKER_KIND,mask});
  const slot=p.lessons.findIndex(l=>l.id===lessonId);
  if(slot<0||typeof marked!=='boolean')throw new Error('Unsupported study marker.');
  return marked?mask|(1<<slot):mask&~(1<<slot);
}
export function coreMarked(planId:string,mask:number,lessonId:string):boolean {
  const p=corePlan(planId);
  decodeCoreMask(planId,{kind:STUDY_MARKER_KIND,mask});
  const slot=p.lessons.findIndex(l=>l.id===lessonId);
  return slot>=0&&Boolean(mask&(1<<slot));
}
export function coreCount(planId:string,mask:number):number {
  const p=corePlan(planId);
  decodeCoreMask(planId,{kind:STUDY_MARKER_KIND,mask});
  return p.lessons.reduce((count,l)=>count+Number(coreMarked(planId,mask,l.id)),0);
}

/** A transaction must use the latest stored mask, not the stale mask displayed on another device. */
export type CoreMarkerPort={
  verify:()=>Promise<void>;
  read:(planId:string)=>Promise<unknown>;
  transact:(planId:string,compute:(data:unknown)=>number)=>Promise<number>;
  active:()=>boolean;
};
function requireActive(port:CoreMarkerPort){if(!port.active())throw new Error('The session has changed. Reload private practice.');}
export async function loadCorePractice(port:CoreMarkerPort,planId:string):Promise<number>{
  corePlan(planId);requireActive(port);await port.verify();requireActive(port);
  const mask=decodeCoreMask(planId,await port.read(planId));
  requireActive(port);await port.verify();requireActive(port);return mask;
}
export async function updateCorePractice(port:CoreMarkerPort,planId:string,lessonId:string,marked:boolean):Promise<number>{
  markCoreLesson(planId,0,lessonId,marked);
  requireActive(port);await port.verify();requireActive(port);
  const result=await port.transact(planId,data=>{requireActive(port);return markCoreLesson(planId,decodeCoreMask(planId,data),lessonId,marked);});
  requireActive(port);await port.verify();requireActive(port);
  return decodeCoreMask(planId,{kind:STUDY_MARKER_KIND,mask:result});
}
