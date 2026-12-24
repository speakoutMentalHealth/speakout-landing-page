import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { CITIZENSHIP_HERITAGE_CONCEPT_ROWS, CITIZENSHIP_HERITAGE_ASSESSMENT_ROWS } from '../js/community-course-citizenship-heritage-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Citizenship and Heritage Studies';
const key = row => row.slice(0, 4).join('|');
const note = 'Fictional civic and heritage cases; independent Nigerian educator review required.';

test('citizenship and heritage source matches the runtime and every existing SS outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/citizenship-heritage.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, CITIZENSHIP_HERITAGE_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, CITIZENSHIP_HERITAGE_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject)
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(CITIZENSHIP_HERITAGE_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(CITIZENSHIP_HERITAGE_ASSESSMENT_ROWS.map(key), expected);
});

test('all citizenship and heritage weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers citizenship and heritage without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject).length, 90);
});

test('representative service access, budgets, weighted options and heritage safeguards', () => {
  const answer = (grade, term, cluster) => CITIZENSHIP_HERITAGE_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]))[5];
  assert.ok(answer('SS 1', 2, 2).includes(`${42 / 50 * 100}%`));
  assert.ok(answer('SS 2', 2, 1).includes(`${1280 / 1600 * 100}%`));
  assert.ok(answer('SS 2', 3, 2).includes(`weighted ${4 * 2 + 3} and ${2 * 2 + 5}`));
  assert.ok(answer('SS 3', 2, 2).includes(`${84 / 120 * 100}% and ${60 / 100 * 100}%`));
  assert.ok(answer('SS 3', 2, 4).includes(`${200 + 15 * 6} and ${55 * 6}`));
  const heritage = CITIZENSHIP_HERITAGE_CONCEPT_ROWS.find(row => key(row) === key(['SS 1', subject, 3, 2]));
  assert.match(heritage[4], /permission/);
  assert.match(heritage[11], /Do not instruct handling/);
});
