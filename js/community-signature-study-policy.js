import {LESSON_SLOT,PLAN_INDEX} from './community-study-progress-model.js?v=20261223-course6';
import {getLesson} from './community-curriculum-model.js?v=20261225-pathways1';

// Use the existing approved-owner bitmask contract only. No pathway, faith,
// free-text data or device-only practice is copied into the account.
export function eligibleMarker(id){
 const slot=LESSON_SLOT.get(id),lesson=slot&&getLesson(id);
 return Boolean(slot&&lesson&&!lesson.pathway&&!/religious|islamic|christian|nigerian-language/i.test(slot.planId));
}
export const eligibleMarkers=ids=>[...new Set(ids)].filter(eligibleMarker);
export const studyPlanIds=planId=>PLAN_INDEX.get(planId)||[];
