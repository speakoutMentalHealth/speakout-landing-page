import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {WELLBEING_GRADES,WELLBEING_SUBJECT,WELLBEING_SUBJECT_ID,wellbeingMeta,wellbeingMetaById,withWellbeingCurriculum} from "../js/wellbeing-strand.js";
import {buildWellbeingLesson,wellbeingLessonSections} from "../workers/platform-api/src/wellbeing-curriculum.js";
import {buildPolicyDraft,buildLessonProposal,curriculumCoverage} from "../js/structured-curriculum-manifest.js";
const grades=WELLBEING_GRADES,ids=new Set();
test("450 unique linked drafts across all 15 grades and 30 weeks; ten sections, fictional assessment, no personal disclosure",()=>{
 for(const grade of grades)for(const term of [1,2,3])for(let week=1;week<=10;week++){
  const meta=wellbeingMeta(grade,term,week),lesson=buildWellbeingLesson(grade,term,week);
  assert.equal(lesson.id,meta.id);assert.deepEqual(wellbeingMetaById(meta.id),meta);assert.equal(lesson.reviewStatus,"educator-review-pending");assert.equal(meta.subject,WELLBEING_SUBJECT);assert.ok(!ids.has(lesson.id));ids.add(lesson.id);
  const sections=wellbeingLessonSections(lesson);assert.equal(sections.length,10);
  assert.ok(sections.every(s=>s.text.length>35&&s.text.length<=4000));assert.ok(JSON.stringify(sections).length<32000);
  assert.match(lesson.practice,/fictional|personal details/i);assert.match(lesson.assessment,/No disclosure or emotional-state rating/);
 }
 assert.equal(ids.size,450);assert.equal(wellbeingMetaById("wb-ss-4-t1-w01"),null);assert.equal(buildWellbeingLesson("SS 1",0,1),null);
 assert.notEqual(buildWellbeingLesson("Nursery 1",1,1).example,buildWellbeingLesson("SS 3",1,1).example);
 assert.notEqual(buildWellbeingLesson("SS 1",1,1).objectives,buildWellbeingLesson("SS 3",1,1).objectives);
 assert.match(readFileSync(new URL("../firebase.json",import.meta.url),"utf8"),/"workers\/\*\*"/);assert.match(readFileSync(new URL("../_config.yml",import.meta.url),"utf8"),/- workers/);
});
const mock={
 GRADES:grades,offerings:()=>[{name:"Core",subjects:["Mathematics","English Studies"]}],getSubjectPathways:()=>[],
 getWeeklyLesson:(g,t,w,s)=>({id:s+"-"+t+"-"+w,grade:g,subject:s==="M"?"Mathematics":"English Studies",term:t,week:w}),getSubjectWeeklyLesson:()=>null,getIndependentAssessment:()=>null,getLesson:()=>null
};
test("review adapter adds compulsory institutional strand without mutating the national framework or copying the draft body into public metadata",()=>{
 const model=withWellbeingCurriculum(mock),grade="Primary 1";assert.deepEqual(mock.offerings(grade)[0].subjects,["Mathematics","English Studies"]);assert.equal(model.offerings(grade)[0].subjects[2],WELLBEING_SUBJECT);
 const meta=model.getLesson("wb-primary-1-t1-w01");assert.equal(meta.explanation,undefined);assert.equal(meta.answer,undefined);
 const coverage=curriculumCoverage(model).find(c=>c.grade===grade);assert.equal(coverage.offerings.find(o=>o.subject===WELLBEING_SUBJECT).terms[0].linkedWeeks,10);
 const args={grade,version:"review-v1",sourceCommit:"a".repeat(40),reviewRef:"educator-reference",subjects:["Mathematics","English Studies",WELLBEING_SUBJECT].map(subject=>({subject,pathway:null})),assignments:{1:["a1"],2:["a2"],3:["a3"]}};
 assert.throws(()=>buildPolicyDraft(model,{...args,subjects:args.subjects.slice(0,2)}),/All core subjects/);
 const draft=buildPolicyDraft(model,args);assert.equal(draft.status,"draft-review-required");assert.ok(draft.policy.terms.every(t=>t.subjects.includes(WELLBEING_SUBJECT_ID)&&t.lessons.filter(id=>id.startsWith("wb-")).length===10));
 assert.throws(()=>buildLessonProposal(model,draft,1,meta.id,"review"),/requires educator editing/);
 const protectedModel={...model,getLesson:id=>id===meta.id?buildWellbeingLesson(grade,1,1):model.getLesson(id)};
 const proposal=buildLessonProposal(protectedModel,draft,1,meta.id,"review");assert.equal(proposal.body.sections.length,10);assert.equal(proposal.sourceCommit,args.sourceCommit);
 assert.throws(()=>buildLessonProposal(protectedModel,draft,2,meta.id,"review"),/pinned lesson/);
});

test("real pinned curriculum model retains its existing subjects and links the entire 15-class wellbeing strand",async()=>{
 const source=await import("../js/community-curriculum-model.js");
 const model=withWellbeingCurriculum(source),coverage=curriculumCoverage(model);
 assert.equal(coverage.length,15);
 for(const c of coverage){
  const grade=c.grade,groups=model.offerings(grade),original=source.offerings(grade);
  assert.deepEqual(groups[0].subjects, [...original[0].subjects,WELLBEING_SUBJECT]);
  assert.ok(c.offerings.find(o=>o.subject===WELLBEING_SUBJECT).terms.every(t=>t.linkedWeeks===10&&t.draftAssessment===false));
  const picked=groups[0].subjects.filter(s=>s!=="One trade subject");
  if(grade.startsWith("SS "))picked.push(groups.find(g=>g.name.includes("Science pathway")).subjects[0]);
  if(!grade.startsWith("Primary")&&!grade.startsWith("Nursery"))picked.push(groups.find(g=>g.name==="Trade choices (choose one)").subjects[0]);
  const subjects=[...new Set(picked)].map(subject=>({subject,pathway:model.getSubjectPathways(grade,subject)[0]?.id??null}));
  const draft=buildPolicyDraft(model,{grade,version:"fixture-v1",sourceCommit:"a".repeat(40),reviewRef:"synthetic-review",subjects,assignments:{1:["fixture-a"],2:["fixture-b"],3:["fixture-c"]}});
  assert.ok(draft.policy.terms.every(t=>t.subjects.includes(WELLBEING_SUBJECT_ID)&&t.lessons.filter(id=>id.startsWith("wb-")).length===10));
  assert.equal(draft.status,"draft-review-required");
 }
});
