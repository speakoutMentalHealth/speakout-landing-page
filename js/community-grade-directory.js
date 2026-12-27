export const GRADE_GROUPS=[
 {label:'Early years',note:'Proposed readiness stages, not national age bands',grades:['Nursery 1','Nursery 2','Nursery 3']},
 {label:'Lower primary',note:'Primary 1–3',grades:['Primary 1','Primary 2','Primary 3']},
 {label:'Upper primary',note:'Primary 4–6',grades:['Primary 4','Primary 5','Primary 6']},
 {label:'Junior secondary',note:'JSS 1–3',grades:['JSS 1','JSS 2','JSS 3']},
 {label:'Senior secondary',note:'SS 1–3 · pathways',grades:['SS 1','SS 2','SS 3']}
];
export const GRADES=GRADE_GROUPS.flatMap(g=>g.grades);
export const gradeSlug=grade=>grade.toLowerCase().replaceAll(' ','-');
