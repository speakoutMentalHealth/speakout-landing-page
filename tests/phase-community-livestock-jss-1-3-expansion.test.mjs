import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { LIVESTOCK_JSS_1_3_CONCEPT_ROWS, LIVESTOCK_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-livestock-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Livestock farming';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional livestock scenarios only; independent Nigerian educator review and qualified agricultural and veterinary oversight required.';

test('junior secondary livestock farming source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/livestock-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, LIVESTOCK_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, LIVESTOCK_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(LIVESTOCK_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(LIVESTOCK_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary livestock farming weeks link to their actual outline and distinct exam banks', () => {
  for (const grade of ['JSS 1', 'JSS 2', 'JSS 3']) {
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

test('curriculum registers junior secondary livestock farming without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});

test('livestock concepts, representative independently recomputed fictional arithmetic and safety boundaries', () => {
  const concept = (grade, term, cluster) => LIVESTOCK_JSS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => LIVESTOCK_JSS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('JSS 1',1,1)[4], /goats, sheep and cattle.*chickens belong to poultry/);
  assert.match(concept('JSS 1',2,5)[11], /do not examine, move, restrain or medicate animals/);
  assert.equal(8+6,14);
  assert.match(exam('JSS 1',2,4)[5], /total 14/);
  assert.equal(17-14,3);
  assert.match(exam('JSS 1',3,3)[5], /increase 3/);
  assert.equal(39-26,13);
  assert.match(exam('JSS 1',3,4)[5], /difference 13/);
  assert.equal(15+18+21,54);
  assert.equal((15+18+21)/3,18);
  assert.equal(21-15,6);
  assert.match(exam('JSS 2',2,1)[5], /total 54.*mean 18.*range 6/);
  assert.equal(2300+1200,3500);
  assert.equal(4000-3500,500);
  assert.match(exam('JSS 2',3,1)[5], /₦3,500.*₦500/);
  assert.deepEqual([42/14,48/12],[3,4]);
  assert.match(exam('JSS 2',3,3)[5], /ratios 3 and 4/);
  const combos=['A','a'].flatMap(a=>['a','a'].map(b=>a+b));
  assert.deepEqual(combos.sort(),['Aa','Aa','aa','aa']);
  assert.match(exam('JSS 3',2,2)[5], /Aa,Aa,aa,aa.*1:1 ratio/);
  assert.equal(14+17+22,53);
  assert.equal(54-53,1);
  assert.match(exam('JSS 3',2,3)[5], /total 53.*discrepancy 1/);
  assert.equal(100-34-26-15,25);
  assert.match(exam('JSS 3',2,4)[5], /balance 25/);
  assert.equal(800-500,300);
  assert.equal(3600/(800-500),12);
  assert.equal(15*(800-500)-3600,900);
  assert.match(exam('JSS 3',3,1)[5], /₦300.*break-even 12.*₦900/);
  assert.deepEqual([72/24,75/15,14400/72,18750/75],[3,5,200,250]);
  assert.match(exam('JSS 3',3,2)[5], /3 and 5.*₦200 and ₦250/);
  assert.ok(LIVESTOCK_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified agricultural and veterinary oversight required')));
  assert.ok(LIVESTOCK_JSS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
