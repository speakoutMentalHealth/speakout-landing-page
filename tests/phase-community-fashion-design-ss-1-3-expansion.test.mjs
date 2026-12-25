import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { FASHION_DESIGN_SS_1_3_CONCEPT_ROWS, FASHION_DESIGN_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-fashion-design-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Fashion design and garment making';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional design and costing tasks only; independent Nigerian educator review and qualified practical supervision required.';

test('senior secondary fashion design source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/fashion-design-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, FASHION_DESIGN_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, FASHION_DESIGN_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(FASHION_DESIGN_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(FASHION_DESIGN_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary fashion design weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary fashion design without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});

test('senior fashion drawing proportions, grade concepts, estimates, costing, quality and review boundaries', () => {
  const concept = (grade, term, cluster) => FASHION_DESIGN_SS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => FASHION_DESIGN_SS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('SS 1',1,2)[4], /interlacing warp and weft/);
  assert.match(concept('SS 1',1,5)[11], /No live machine/);
  assert.match(concept('SS 1',2,2)[11], /No collection of body dimensions/);
  assert.match(concept('SS 2',1,3)[4], /not necessarily a uniform scaling/);
  assert.match(concept('SS 2',2,5)[11], /No operational setup/);
  assert.match(concept('SS 3',2,5)[11], /No live equipment/);
  assert.match(concept('SS 3',3,5)[11], /Actual qualified educator review/);
  assert.deepEqual([50,70,20,15].map(n=>n/5),[10,14,4,3]);
  assert.deepEqual([100,104,110].map(n=>n-96),[4,8,14]);
  assert.equal((2.25*1200+500+900+400)*1.1,4950);
  assert.deepEqual(Array.from({length:3},(_,i)=>[45+2*(i+1),60+1.5*(i+1)]),[[47,61.5],[49,63],[51,64.5]]);
  assert.equal(Math.floor(1.4/0.6),2);
  assert.equal(Math.ceil(5/Math.floor(1.4/0.6))*0.75+0.25,2.5);
  assert.deepEqual([19.3,19.4,20.5,20.8].map(x=>x>=19.4&&x<=20.6),[false,true,true,false]);
  assert.equal(5*900+600,5100);
  assert.equal(5*1050+100,5350);
  assert.equal((2800+800+400)*1.3,5200);
  assert.equal(Math.round(1200/5200*10000)/100,23.08);
  assert.deepEqual([90,94,98].map(n=>n-86),[4,8,12]);
  assert.equal(Math.round(12*0.75*1.08*1250),12150);
  assert.equal(8*2200+3200,20800);
  assert.equal(8*2420+3200,22560);
  assert.equal((8*2420+3200)/8,2820);
  assert.equal(7.5*1050+1400-(8*900+1800),275);
  assert.match(exam('SS 1',3,2)[5], /₦4,950/);
  assert.match(exam('SS 2',3,2)[5], /23.08 percent/);
  assert.match(exam('SS 3',2,1)[5], /₦12,150/);
  assert.match(exam('SS 3',2,3)[5], /₦22,560/);
  assert.ok(FASHION_DESIGN_SS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified practical supervision required')));
  assert.ok(FASHION_DESIGN_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
