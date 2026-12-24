import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { AGRICULTURE_SS_1_3_CONCEPT_ROWS, AGRICULTURE_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-agriculture-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Agriculture';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional farm data only; independent Nigerian educator review, qualified agricultural and veterinary oversight required.';

test('senior secondary agriculture source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/agriculture-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, AGRICULTURE_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, AGRICULTURE_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(AGRICULTURE_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(AGRICULTURE_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary agriculture weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary agriculture without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});

test('agriculture concepts, independently recomputed fictional arithmetic and safety boundaries', () => {
  const concept = (grade, term, cluster) => AGRICULTURE_SS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => AGRICULTURE_SS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('SS 1',1,3)[4], /parent material, climate, organisms, topography and time/);
  assert.equal(30*600-(9000+3500),5500);
  assert.match(exam('SS 1',3,4)[5], /₦5,500/);
  assert.match(exam('SS 2',1,2)[5], /means 24 and 24.*ranges 12 and 8/);
  assert.match(exam('SS 2',2,3)[5], /ratio 1:2:1/);
  assert.equal(5000+14000-11000,8000);
  assert.match(exam('SS 2',3,1)[5], /₦8,000/);
  assert.deepEqual([72/18,90/30,14400/72,22500/90],[4,3,200,250]);
  assert.match(exam('SS 2',3,2)[5], /4 and 3 kg\/m².*₦200 and ₦250/);
  assert.deepEqual([6/30*100,12/50*100],[20,24]);
  assert.match(exam('SS 3',1,4)[5], /20 and 24/);
  assert.equal((360+420+480+540)/4,450);
  assert.equal(540-360,180);
  assert.match(exam('SS 3',1,5)[5], /450 and range 180/);
  assert.match(concept('SS 3',2,2)[4], /reduce the introduction and spread of animal disease/);
  assert.match(concept('SS 3',2,3)[11], /No machine operation/);
  assert.equal(800-500,300);
  assert.equal(6000/(800-500),20);
  assert.equal(28*(800-500)-6000,2400);
  assert.match(exam('SS 3',3,1)[5], /₦300.*20 units.*₦2,400/);
  assert.deepEqual([90/30,80/20,18000/90,20000/80],[3,4,200,250]);
  assert.match(exam('SS 3',3,4)[5], /3 and 4.*₦200 and ₦250/);
  assert.ok(AGRICULTURE_SS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified agricultural and veterinary oversight required')));
  assert.ok(AGRICULTURE_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
