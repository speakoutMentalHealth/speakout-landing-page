// Stable per-term bit positions. Only linked weekly objectives can be stored;
// no answers, scores, arbitrary strings, or identity fields are accepted.
import {WEEKLY_PLANS,COURSE_PLANS,getWeeklyLesson,gradeSlug} from './community-curriculum-model.js?v=20261223-course6';
export const studyPlanKey=(grade,subject,term)=>gradeSlug(grade)+'-'+subject.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/-$/,'')+'-t'+term;
export const PLAN_INDEX=new Map();
export const LESSON_SLOT=new Map();
function appendPlan(grade,subject,term,ids){
 const id=studyPlanKey(grade,subject,term);
 if(PLAN_INDEX.has(id)||ids.length!==(subject==='core'?20:10))throw Error('Invalid study plan '+id);
 PLAN_INDEX.set(id,Object.freeze(ids));
 ids.forEach((lessonId,slot)=>{if(!lessonId)return;if(LESSON_SLOT.has(lessonId))throw Error('Duplicate study lesson '+lessonId);LESSON_SLOT.set(lessonId,Object.freeze({planId:id,slot}));});
}
for(const p of WEEKLY_PLANS)appendPlan(p.grade,'core',p.term,p.weeks.flatMap(w=>['M','L'].map(strand=>getWeeklyLesson(p.grade,p.term,w.week,strand)?.id||null)));
for(const p of COURSE_PLANS)appendPlan(p.grade,p.subject,p.term,p.weeks.map(w=>w.lessonId||null));
export const maxMask=planId=>PLAN_INDEX.has(planId)?2**PLAN_INDEX.get(planId).length-1:0;
export const validMask=(planId,mask)=>PLAN_INDEX.has(planId)&&Number.isSafeInteger(mask)&&mask>=0&&mask<=maxMask(planId);
export function setMarker(mask,planId,slot,marked){
 if(!validMask(planId,mask)||!Number.isInteger(slot)||!PLAN_INDEX.get(planId)?.[slot]||typeof marked!=='boolean')throw Error('Invalid study marker');
 return marked?mask|(1<<slot):mask&~(1<<slot);
}
export function idsForMask(planId,mask){
 if(!validMask(planId,mask))return [];
 return PLAN_INDEX.get(planId).filter((id,i)=>id&&Boolean(mask&(1<<i)));
}
export const idsForMasks=masks=>[...masks].flatMap(([planId,mask])=>idsForMask(planId,mask));
