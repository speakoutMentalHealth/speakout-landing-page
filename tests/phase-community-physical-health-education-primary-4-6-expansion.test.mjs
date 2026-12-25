import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_CONCEPT_ROWS, PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_ASSESSMENT_ROWS } from '../js/community-course-physical-health-education-primary-4-6-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Physical & Health Education';
const key = row => row.slice(0, 4).join('|');
const note = 'Original paper-only conceptual draft; no exercise, medical assessment, risky practical task, individual health advice or body comparison. Independent qualified Nigerian PE, health, safeguarding and accessibility review required.';

test('upper primary physical & health education source matches the runtime and every existing Primary 4–6 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/physical-health-education-primary-4-6.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 6, teacherSuffix: note });
  assert.deepEqual(draft.concepts, PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_ASSESSMENT_ROWS.map(key), expected);
});

test('all upper primary physical & health education weeks link to their actual outline and distinct exam banks', () => {
  for (const grade of ['Primary 4', 'Primary 5', 'Primary 6']) {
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
      assert.equal(paper.totalMarks, 30);
      assert.equal(paper.reviewStatus, 'educator-review-pending');
      for (const question of paper.questions) {
        assert.notEqual(question.question, byId.get(question.id).practice);
        assert.notEqual(question.question, getSubjectWeeklyLesson(grade, subject, term, question.week + 1).practice);
        assert.match(question.answer, /^6 marks:/);
      }
    }
  }
});

test('curriculum registers upper primary physical & health education without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row.grade)).length, 90);
});







test('upper primary PE & health model arithmetic and conceptual safety boundaries', () => {
  const concept=(g,t,c)=>PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_CONCEPT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
  const exam=(g,t,c)=>PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_ASSESSMENT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
  const mark=(g,t,c,re)=>assert.match(exam(g,t,c)[5],re);
  assert.equal(3*5,15); mark('Primary 4',1,5,/15 points/);
  assert.equal(2*4,8); mark('Primary 5',3,4,/eight points.*two excess points/);
  assert.equal(8-5,3); mark('Primary 6',1,2,/three open/);
  assert.deepEqual([3*6,21-3*6],[18,3]); mark('Primary 6',1,3,/18 points and 3 excess/);
  assert.equal(12-9,3); mark('Primary 6',2,1,/three gaps/);
  assert.equal(10-8,2); mark('Primary 6',2,5,/two open/);
  assert.deepEqual([3+2+4+1,2+4],[10,6]); mark('Primary 6',3,1,/total 10.*field 6/);
  assert.deepEqual(['P','Q','S'].length-1,2); assert.equal(['P','R','T','S'].length-1,3); mark('Primary 6',3,2,/transfer counts 2 and 3/);
  assert.equal(24+16,40); mark('Primary 6',3,3,/total 40/);
  assert.deepEqual([16/20*100,20-16],[80,4]); mark('Primary 6',3,5,/80 percent and four open.*unresolved safeguarding/);
  assert.match(concept('Primary 4',2,2)[4],/invisible/);
  assert.match(concept('Primary 5',2,2)[4],/no single habit prevents every illness/);
  assert.match(concept('Primary 6',2,3)[4],/should not attempt treatment, move an injured person/);
  assert.match(concept('Primary 6',3,5)[4],/mandatory safety or safeguarding questions cannot be cancelled out/);
  assert.ok(PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
  assert.ok(PHYSICAL_HEALTH_EDUCATION_PRIMARY_4_6_ASSESSMENT_ROWS.every(r=>r[6]===6));
});
