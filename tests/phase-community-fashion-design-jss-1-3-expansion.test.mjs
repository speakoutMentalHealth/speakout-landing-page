import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { FASHION_DESIGN_JSS_1_3_CONCEPT_ROWS, FASHION_DESIGN_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-fashion-design-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Fashion design and garment making';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional design and costing tasks only; independent Nigerian educator review and qualified practical supervision required.';

test('junior secondary fashion design source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/fashion-design-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, FASHION_DESIGN_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, FASHION_DESIGN_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(FASHION_DESIGN_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(FASHION_DESIGN_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary fashion design weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers junior secondary fashion design without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});

test('paper geometry, fictional costing, quality tolerance, textile vocabulary and safety', () => {
  const concept = (grade, term, cluster) => FASHION_DESIGN_JSS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => FASHION_DESIGN_JSS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('JSS 1',1,3)[11], /No body measurements/);
  assert.match(concept('JSS 1',1,5)[11], /No machine operation/);
  assert.match(concept('JSS 2',1,1)[4], /lengthwise warp and crosswise weft/);
  assert.match(concept('JSS 2',1,5)[11], /No live equipment/);
  assert.match(concept('JSS 3',2,3)[11], /No real bodies/);
  assert.match(concept('JSS 3',2,4)[11], /no real laundering/);
  assert.equal(2*28,56);
  assert.equal(2*6*8,96);
  assert.equal(2.5*800+250,2250);
  assert.equal(50/5,10);
  assert.equal(75/5,15);
  assert.equal(12*8-2*5*8,16);
  assert.equal((0.75*2+0.25)*1000,1750);
  assert.equal((2400+600+200)*1.25,4000);
  assert.equal(4*6*2**2,96);
  assert.equal((30-24)-(30-27),3);
  assert.equal(94-90,4);
  assert.equal(100-90,10);
  assert.deepEqual([8.8,10.5,11].map(x=>x>=9&&x<=11),[false,true,true]);
  assert.equal((5*1.2+0.5)*1200,7800);
  assert.match(exam('JSS 2',3,3)[5], /₦4,000 price/);
  assert.match(exam('JSS 3',3,2)[5], /₦7,800 cost/);
  assert.ok(FASHION_DESIGN_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified practical supervision required')));
});
