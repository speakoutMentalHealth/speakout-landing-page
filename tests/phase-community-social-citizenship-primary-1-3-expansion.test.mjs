import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { SOCIAL_CITIZENSHIP_PRIMARY_1_3_CONCEPT_ROWS, SOCIAL_CITIZENSHIP_PRIMARY_1_3_ASSESSMENT_ROWS } from '../js/community-course-social-citizenship-primary-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Social and Citizenship Studies';
const key = row => row.slice(0, 4).join('|');
const note = 'Fictional age-appropriate paper and picture activities; independent Nigerian educator review required.';

test('primary social and citizenship source matches the runtime and every existing Primary 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/social-citizenship-primary-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, SOCIAL_CITIZENSHIP_PRIMARY_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, SOCIAL_CITIZENSHIP_PRIMARY_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(SOCIAL_CITIZENSHIP_PRIMARY_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(SOCIAL_CITIZENSHIP_PRIMARY_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all primary social and citizenship weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers primary social and citizenship without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row.grade)).length, 90);
});

test('approved symbol facts, fictional arithmetic and age-appropriate safeguards', () => {
  const concept = (grade, term, cluster) => SOCIAL_CITIZENSHIP_PRIMARY_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const answer = (grade, term, cluster) => SOCIAL_CITIZENSHIP_PRIMARY_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]))[5];
  assert.match(concept('Primary 1', 3, 3)[4], /green on the left and right and white in the middle/);
  assert.match(concept('Primary 3', 3, 1)[4], /36 states and the Federal Capital Territory/);
  assert.ok(answer('Primary 2', 3, 4).includes(`total ${1 + 3 + 2}`));
  assert.ok(answer('Primary 3', 3, 3).includes(`total ${5 + 3 + 4}`));
  assert.match(concept('Primary 1', 2, 3)[11], /Do not create actual route maps/);
  assert.match(concept('Primary 3', 2, 3)[9], /Do not send the information/);
});
