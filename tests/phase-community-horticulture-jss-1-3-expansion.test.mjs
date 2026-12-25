import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { HORTICULTURE_JSS_1_3_CONCEPT_ROWS, HORTICULTURE_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-horticulture-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Horticulture and crop production';
const key = row => row.slice(0, 4).join('|');
const note = 'Fictional data, paper diagrams and observation records only; independent Nigerian educator review and qualified horticultural safety oversight required.';

test('junior secondary horticulture source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/horticulture-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, HORTICULTURE_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, HORTICULTURE_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(HORTICULTURE_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(HORTICULTURE_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary horticulture weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers junior secondary horticulture without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});

test('plant concepts, fictional crop calculations and horticultural safety boundaries', () => {
  const concept = (grade, term, cluster) => HORTICULTURE_JSS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => HORTICULTURE_JSS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('JSS 1',1,1)[4], /Roots usually anchor/);
  assert.match(concept('JSS 1',1,3)[4], /moisture, oxygen and temperature/);
  assert.match(concept('JSS 1',2,4)[11], /No compost manufacture/);
  assert.match(concept('JSS 2',1,2)[4], /texture describes.*structure describes/);
  assert.match(concept('JSS 2',2,1)[4], /carbon dioxide and water/);
  assert.match(concept('JSS 2',2,2)[11], /No catching, trapping/);
  assert.match(concept('JSS 3',2,4)[11], /No pesticides, chemical names, recipes, dosing/);
  assert.match(concept('JSS 3',2,5)[11], /No actual tasting/);
  assert.equal(4*2+3,11);
  assert.equal(5*5-2*2*3,13);
  assert.equal(18-14,4);
  assert.equal(50-8-7,35);
  assert.equal((11+13+15+17)/4,14);
  assert.equal(17-11,6);
  assert.equal(7*6-2*3*4,18);
  assert.equal(6*200+2*450+400,2500);
  assert.deepEqual([24/8,20/5],[3,4]);
  assert.deepEqual([36/45*100,42/60*100],[80,70]);
  assert.deepEqual([28/40*100,18/24*100],[70,75]);
  assert.deepEqual([(15-6)/3,(25-15)/5],[3,2]);
  assert.equal(7/35*100,20);
  assert.equal((4*650+2*400+600)*1.1,4400);
  assert.deepEqual([60-44,60-40],[16,20]);
  assert.match(exam('JSS 2',3,2)[5], /₦2,500/);
  assert.match(exam('JSS 3',2,1)[5], /70 and 75 percent/);
  assert.match(exam('JSS 3',3,2)[5], /₦4,400/);
  assert.ok(HORTICULTURE_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified horticultural safety oversight required')));
});
