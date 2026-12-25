import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { PHYSICAL_EDUCATION_SS_1_3_CONCEPT_ROWS, PHYSICAL_EDUCATION_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-physical-education-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Physical Education';
const key = row => row.slice(0, 4).join('|');
const note = 'Fictional paper-only physical education concepts; no exercise prescriptions, tests, nutrition/weight advice, clinical decisions, actual events or body comparisons. Qualified Nigerian PE, health, safeguarding and accessibility reviewers required.';

test('senior secondary physical education source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/physical-education-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, PHYSICAL_EDUCATION_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, PHYSICAL_EDUCATION_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(PHYSICAL_EDUCATION_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(PHYSICAL_EDUCATION_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary physical education weeks link to their actual outline and distinct exam banks', () => {
  for (const grade of ['SS 1', 'SS 2', 'SS 3']) {
    for (const term of [1, 2, 3]) {
      const plan = getSubjectPlan(grade, subject, term);
      assert.equal(plan.weeks.length, 10);
      const byId = new Map();
      for (const week of plan.weeks) {
        const lesson = getSubjectWeeklyLesson(grade, subject, term, week.week);
        assert.equal(lesson.id, week.lessonId);
        assert.equal(lesson.topic, week.topic);
        assert.equal(lesson.reviewStatus, 'educator-review-pending');
        assert.equal(lesson.alignment, 'subject-framework-only');
        assert.ok(lesson.teacherNote.endsWith(note));
        byId.set(lesson.id, lesson);
        if (week.week % 2 === 0) assert.equal(lesson.relatedLesson, plan.weeks[week.week - 2].lessonId);
      }
      const paper = getIndependentAssessment(grade, subject, term);
      assert.equal(paper.questions.length, 5);
      assert.equal(paper.totalMarks, 40);
      assert.equal(paper.reviewStatus, 'educator-review-pending');
      for (const question of paper.questions) {
        assert.notEqual(question.question, byId.get(question.id).practice);
        assert.notEqual(question.question, getSubjectWeeklyLesson(grade, subject, term, question.week + 1).practice);
        assert.match(question.answer, /^8 marks:/);
      }
    }
  }
});

test('curriculum registers senior secondary physical education without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});







test('senior secondary PE object-model and paper case arithmetic and conceptual boundaries', () => {
 const concept=(g,t,c)=>PHYSICAL_EDUCATION_SS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>PHYSICAL_EDUCATION_SS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 assert.equal(6*3+3*2,24); mark('SS 1',1,3,/18, 6 and 24 total/);
 assert.deepEqual([15+9,15-9,24/8],[24,6,3]); mark('SS 1',2,1,/24 m, 6 m right and 3 m\/s/);
 assert.deepEqual([12/20*100,15/20*100,(15-12)/20*100],[60,75,15]); mark('SS 1',3,5,/60 and 75 percent.*15 percentage points/);
 mark('SS 2',1,1,/3 m\/s² and 2\.4 N·m/);
 assert.equal(30*35+8*150,2250); mark('SS 2',3,1,/₦1,050, ₦1,200 and ₦2,250/);
 assert.deepEqual([6*7+5*3,60-(6*7+5*3)],[57,3]); mark('SS 2',3,2,/57 total and 3 remaining/);
 mark('SS 3',1,1,/40 m, 20 m right, 4 m\/s, 2 m\/s right, 3 m\/s²/);
 assert.deepEqual([10+12+14+16,52/4,52/80*100,16-10],[52,13,65,6]); mark('SS 3',2,4,/total 52, mean 13, rate 65 percent, range 6/);
 assert.equal(18/24*100,75); mark('SS 3',2,5,/75 percent and 6 open.*mandatory gates not offset by scores/);
 assert.equal(6*9*20+400,1480); mark('SS 3',3,1,/54 cards, ₦1,080 variable, ₦1,480 total/);
 assert.deepEqual([18/24*100,21/24*100,(21-18)/24*100],[75,87.5,12.5]); mark('SS 3',3,4,/75 and 87\.5 percent.*12\.5 percentage points/);
 assert.match(concept('SS 2',2,2)[4],/ATP/);
 assert.match(concept('SS 1',3,1)[4],/track races, field jumps and throws, and combined events/);
 assert.match(concept('SS 3',2,5)[4],/Unresolved gates cannot be offset/);
 assert.ok(PHYSICAL_EDUCATION_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(PHYSICAL_EDUCATION_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
