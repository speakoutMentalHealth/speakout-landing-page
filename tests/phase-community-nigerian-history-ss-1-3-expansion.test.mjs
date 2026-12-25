import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { NIGERIAN_HISTORY_SS_1_3_CONCEPT_ROWS, NIGERIAN_HISTORY_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-nigerian-history-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Nigerian History';
const key = row => row.slice(0, 4).join('|');
const note = 'Source-labelled fictional cases and paper research activities; independent Nigerian educator review required.';

test('senior secondary Nigerian history source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/nigerian-history-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, NIGERIAN_HISTORY_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, NIGERIAN_HISTORY_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(NIGERIAN_HISTORY_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(NIGERIAN_HISTORY_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary Nigerian history weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary Nigerian history without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});

test('verified historical milestones, quantitative comparisons and safe contextual treatment', () => {
  const concept = (grade, term, cluster) => NIGERIAN_HISTORY_SS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => NIGERIAN_HISTORY_SS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('SS 1', 1, 2)[4], /without a year zero/);
  assert.match(concept('SS 1', 2, 3)[11], /No graphic content, reenactment/);
  assert.match(concept('SS 2', 1, 1)[4], /Lagos Legislative Council dates to 1862/);
  assert.match(concept('SS 2', 2, 1)[4], /1922.*1946.*1951.*1954/);
  assert.match(concept('SS 2', 2, 3)[4], /1 October 1960.*1 October 1963/);
  assert.match(concept('SS 2', 3, 2)[4], /1967–1970/);
  assert.match(concept('SS 2', 3, 2)[11], /No casualty counts, tactical details/);
  assert.match(concept('SS 2', 3, 4)[4], /7 October 1960.*28 May 1975/);
  assert.match(concept('SS 3', 2, 1)[4], /29 May 1999.*Fourth Republic/);
  assert.match(concept('SS 3', 2, 3)[4], /OAU was established in 1963.*2002/);
  assert.equal((150-120)/120*100,25);
  assert.equal((300-240)/240*100,25);
  assert.equal(160/125*100,128);
  assert.equal((120/120)/(80/100),1.25);
  assert.equal(180/150*100,120);
  assert.equal(2002-1975,27);
  assert.equal(1963-1954,9);
  assert.equal(1960-1914,46);
  assert.match(exam('SS 2', 3, 3)[5], /index 128/);
  assert.match(exam('SS 3', 1, 3)[5], /index 120/);
  for (const row of NIGERIAN_HISTORY_SS_1_3_ASSESSMENT_ROWS) assert.equal(row[6],8);
});
