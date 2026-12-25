import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { HORTICULTURE_SS_1_3_CONCEPT_ROWS, HORTICULTURE_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-horticulture-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Horticulture and crop production';
const key = row => row.slice(0, 4).join('|');
const note = 'Fictional data, paper diagrams and observation records only; independent Nigerian educator review and qualified horticultural safety oversight required.';

test('senior secondary horticulture source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/horticulture-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, HORTICULTURE_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, HORTICULTURE_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(HORTICULTURE_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(HORTICULTURE_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary horticulture weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary horticulture without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});

test('plant transport, water/yield data, fictional enterprise arithmetic and safety boundaries', () => {
  const concept = (grade, term, cluster) => HORTICULTURE_SS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => HORTICULTURE_SS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('SS 1',1,1)[4], /Xylem conducts water and dissolved minerals.*phloem distributes sugars/);
  assert.match(concept('SS 2',1,1)[4], /Phototropism.*light.*gravitropism.*gravity/);
  assert.match(concept('SS 2',1,2)[4], /logarithmic scale/);
  assert.match(concept('SS 2',2,2)[11], /No pesticide names/);
  assert.match(concept('SS 3',1,5)[11], /No real fieldwork/);
  assert.match(concept('SS 3',3,5)[11], /must actually review/);
  assert.equal(75-10-15,50);
  assert.equal(9/60*100,15);
  assert.equal((15+17+20+24+24)/5,20);
  assert.equal(24-15,9);
  assert.equal(24*600-(7500+2500),4400);
  assert.equal((420+480+540+560)/4,500);
  assert.equal(560-420,140);
  assert.deepEqual([4/40*100,10/40*100],[10,25]);
  assert.deepEqual([63/21,48/12,16*48/12],[3,4,64]);
  assert.equal((120-102)/120*100,15);
  assert.equal((7+8500/1000)/2,7.75);
  assert.equal(40*450-(40*250+4000),4000);
  assert.equal(Math.round((12-8)/12*1000)/10,33.3);
  assert.equal((150-132)/150*100,12);
  assert.deepEqual([(18+24+30)/3,(20+20+26)/3],[24,22]);
  assert.equal(90-22,68);
  assert.deepEqual([9/60*100,15/75*100],[15,20]);
  assert.equal(90-56-20,14);
  assert.deepEqual([90/30,84/21,18000/90,21000/84],[3,4,200,250]);
  assert.deepEqual([48/24,60/20],[2,3]);
  assert.deepEqual([(80-72)/80*100,9/72*100],[10,12.5]);
  assert.deepEqual([30*600-24000,50*600-24000],[-6000,6000]);
  assert.equal((20-15)/20*100,25);
  assert.equal(38*550-50*400,900);
  assert.match(exam('SS 1',3,2)[5], /₦4,400/);
  assert.match(exam('SS 2',3,1)[5], /₦4,000/);
  assert.match(exam('SS 3',2,4)[5], /12.5 percent/);
  assert.ok(HORTICULTURE_SS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified horticultural safety oversight required')));
  assert.ok(HORTICULTURE_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
