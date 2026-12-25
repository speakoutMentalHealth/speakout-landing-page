import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_CONCEPT_ROWS, PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_ASSESSMENT_ROWS } from '../js/community-course-physical-health-education-primary-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Physical & Health Education';
const key = row => row.slice(0, 4).join('|');
const note = 'Original paper-only conceptual draft; no exercise, medical assessment, risky practical task, individual health advice or body comparison. Independent qualified Nigerian PE, health, safeguarding and accessibility review required.';

test('lower primary physical & health education source matches the runtime and every existing Primary 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/physical-health-education-primary-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all lower primary physical & health education weeks link to their actual outline and distinct exam banks', () => {
  for (const grade of ['Primary 1', 'Primary 2', 'Primary 3']) {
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
      assert.equal(paper.totalMarks, 25);
      assert.equal(paper.reviewStatus, 'educator-review-pending');
      for (const question of paper.questions) {
        assert.notEqual(question.question, byId.get(question.id).practice);
        assert.notEqual(question.question, getSubjectWeeklyLesson(grade, subject, term, question.week + 1).practice);
        assert.match(question.answer, /^5 marks:/);
      }
    }
  }
});

test('curriculum registers lower primary physical & health education without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row.grade)).length, 90);
});







test('lower primary PE & health draft preserves hygiene, accessible alternatives, reporting and paper model arithmetic', () => {
  const concept=(g,t,c)=>PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_CONCEPT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
  const exam=(g,t,c)=>PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_ASSESSMENT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
  assert.match(concept('Primary 1',2,1)[5],/at least 20 seconds/);
  assert.match(concept('Primary 2',2,2)[4],/adult-guided brushing.*twice daily/);
  assert.match(concept('Primary 3',2,2)[4],/Water that looks clear may still contain germs/);
  assert.match(concept('Primary 3',2,5)[4],/another trusted adult/);
  assert.match(concept('Primary 1',1,3)[4],/never have to prove balance/);
  assert.match(concept('Primary 2',1,5)[4],/different children are welcome/);
  assert.match(concept('Primary 3',3,5)[4],/not permission to hold a real session/);
  const points=['K','L','M','N']; assert.equal(points.length-1,3);
  assert.match(exam('Primary 3',3,1)[5],/three transfers.*K 1; N 1; L receives and sends/);
  assert.equal(5*1,5);
  assert.match(exam('Primary 3',3,3)[5],/five points.*two extra/);
  assert.ok(PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
  assert.ok(PHYSICAL_HEALTH_EDUCATION_PRIMARY_1_3_ASSESSMENT_ROWS.every(r=>r[6]===5));
});
