import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { GOVERNMENT_CONCEPT_ROWS, GOVERNMENT_ASSESSMENT_ROWS } from '../js/community-course-government-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Government';
const key = row => row.slice(0, 4).join('|');
const note = 'Fictional non-partisan classroom cases; independent Nigerian educator review required.';

test('government source matches the runtime and every existing SS outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/government.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, GOVERNMENT_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, GOVERNMENT_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject)
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(GOVERNMENT_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(GOVERNMENT_ASSESSMENT_ROWS.map(key), expected);
});

test('all government weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers government without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject).length, 90);
});

test('representative vote, budget, historical sequence and evaluation answers reconcile', () => {
  const answer = (grade, term, cluster) => GOVERNMENT_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]))[5];
  assert.ok(answer('SS 1', 2, 4).includes(`total ${82 + 67 + 51}`));
  assert.ok(answer('SS 1', 3, 4).includes(`${900 - 760} balance`));
  assert.ok(answer('SS 2', 2, 4).includes(`${12000 / 15000 * 100}% and ${180 / 240 * 100}%`));
  assert.match(GOVERNMENT_CONCEPT_ROWS.find(row => key(row) === key(['SS 2', subject, 1, 2]))[4], /1954.*1960.*1963.*1999/);
  assert.ok(answer('SS 3', 2, 5).includes(`${36 / 48 * 100}%`));
  assert.ok(answer('SS 3', 3, 3).includes(`C=${5 * 2 + 2 + 3}`));
  assert.ok(answer('SS 3', 3, 3).includes(`D=${3 * 2 + 4 + 4}`));
});
