import {GRADES,COURSE_PLANS,PATHWAY_COURSE_PLANS,getLesson,getSubjectPathways,getAssessmentDraft,getIndependentAssessment} from '../js/community-curriculum-model.js';
export const courses=[];
for(const grade of GRADES)for(let term=1;term<=3;term++){
 const core=getAssessmentDraft(grade,'core',term).questions;
 for(const subject of new Set(core.map(q=>q.subject)))courses.push({grade,term,subject,units:core.filter(q=>q.subject===subject).map(q=>getLesson(q.id)),paper:[]});
}
for(const p of [...COURSE_PLANS.filter(c=>!getSubjectPathways(c.grade,c.subject).length),...PATHWAY_COURSE_PLANS]){
 const {grade,term,subject,pathway,pathwayLabel}=p;
 courses.push({grade,term,subject:pathwayLabel||subject,units:p.weeks.map(w=>getLesson(w.lessonId)),paper:getIndependentAssessment(grade,subject,term,pathway).questions});
}
