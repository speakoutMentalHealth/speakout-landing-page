// Reproducible non-identifying review inventory, not a record of educator approval.
import {writeFileSync} from 'node:fs';
import {COURSE_PLANS,WEEKLY_PLANS,getIndependentAssessment,getWeeklyLesson} from '../../../js/community-curriculum-model.js';
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
const headers=['Grade','Subject','Proposed term','Proposed linked teaching objectives','Linked weeks/objectives','Planned weeks/objectives','Independent assessment','Detailed official outcome references','Educator decision','Evidence record (school controlled)'];
const rows=[];
for(const p of WEEKLY_PLANS){
 const count=p.weeks.reduce((n,w)=>n+['M','L'].filter(strand=>getWeeklyLesson(p.grade,p.term,w.week,strand)).length,0);
 rows.push([p.grade,'Core language and numeracy',p.term,p.weeks.map(w=>w.math+' | '+w.language).join('; '),count,20,'Weekly practice only','UNVERIFIED','PENDING','']);
}
for(const p of COURSE_PLANS){
 const draft=getIndependentAssessment(p.grade,p.subject,p.term);
 rows.push([p.grade,p.subject,p.term,p.weeks.filter(w=>w.stage==='Learn').map(w=>w.topic).join('; '),p.weeks.filter(w=>w.lessonId).length,10,draft?(draft.totalMarks===null?'Unscored observation draft':draft.totalMarks+'-mark independent draft'):'No independent assessment authored','UNVERIFIED','PENDING','']);
}
if(rows.length!==702)throw Error('Invalid review inventory count');
writeFileSync(new URL('../../../docs/academy/community-curriculum-review-inventory.csv',import.meta.url),[headers,...rows].map(row=>row.map(quote).join(',')).join('\n')+'\n');
