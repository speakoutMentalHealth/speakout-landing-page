import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { LIVESTOCK_SS_1_3_CONCEPT_ROWS, LIVESTOCK_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-livestock-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Livestock farming';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional livestock systems only; independent Nigerian educator review and qualified agricultural, veterinary and environmental oversight required.';

test('senior secondary livestock farming source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/livestock-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, LIVESTOCK_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, LIVESTOCK_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(LIVESTOCK_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(LIVESTOCK_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary livestock farming weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary livestock farming without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});

test('senior livestock fictional data, genetics, arithmetic, review states and safety boundaries', () => {
  const concept = (grade, term, cluster) => LIVESTOCK_SS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => LIVESTOCK_SS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('SS 1',1,5)[4], /reduce risks of introducing and spreading animal disease/);
  assert.match(concept('SS 1',3,4)[11], /No animal restraint/);
  assert.equal(28+32+30+26,116);
  assert.equal(116/4,29);
  assert.equal(32-26,6);
  assert.match(exam('SS 1',2,2)[5], /116.*29.*range 6/);
  assert.deepEqual([30*450,30*200+1500,30*450-(30*200+1500)],[13500,7500,6000]);
  assert.match(exam('SS 1',3,1)[5], /₦13,500.*₦7,500.*₦6,000/);
  assert.equal(35+27+38,100);
  assert.equal(104-100,4);
  assert.equal(Math.round(100/3*100)/100,33.33);
  assert.match(exam('SS 1',3,3)[5], /100.*difference 4.*33.33/);
  assert.deepEqual(['B','b'].flatMap(a=>['b','b'].map(b=>a+b)).sort(),['Bb','Bb','bb','bb']);
  assert.match(exam('SS 2',1,2)[5], /Bb,Bb,bb,bb.*50 percent/);
  assert.equal(18+22+40,80);
  assert.equal(Math.round(22/80*1000)/10,27.5);
  assert.match(exam('SS 2',1,3)[5], /80.*27.5 percent/);
  assert.deepEqual([72-60,88-80,(72-60)/60*100,(88-80)/80*100],[12,8,20,10]);
  assert.match(exam('SS 2',2,1)[5], /12 and 8.*20 and 10/);
  assert.deepEqual([105/35,14/70*100],[3,20]);
  assert.match(exam('SS 2',2,4)[5], /3 2.*20 percent/);
  assert.deepEqual([1000-600,6000/(1000-600),25*(1000-600)-6000,25*(960-600)-6000],[400,15,4000,3000]);
  assert.match(exam('SS 2',3,1)[5], /₦400.*15.*₦4,000.*₦3,000/);
  assert.deepEqual([(5+7+4+8)/4,8-4],[6,4]);
  assert.match(exam('SS 2',3,3)[5], /mean 6.*range 4/);
  assert.deepEqual([108/36,100/25],[3,4]);
  assert.match(exam('SS 3',1,1)[5], /ratios 3 and 4/);
  assert.deepEqual([18/30*100,12/30*100],[60,40]);
  assert.match(exam('SS 3',1,3)[5], /60 and 40 percent/);
  assert.deepEqual([144/36,150/50,28800/144,37500/150],[4,3,200,250]);
  assert.match(exam('SS 3',1,4)[5], /4 and 3.*₦200 and ₦250/);
  assert.deepEqual([126/42,112/28,25200/126,28000/112],[3,4,200,250]);
  assert.match(exam('SS 3',2,1)[5], /3 and 4.*₦200 and ₦250/);
  assert.deepEqual([50*400,50*360,50*(400-360)],[20000,18000,2000]);
  assert.match(exam('SS 3',2,5)[5], /₦20,000 and ₦18,000.*₦2,000/);
  assert.equal(32*(600-350)-5000,3000);
  assert.match(exam('SS 3',3,1)[5], /surplus ₦3,000/);
  assert.deepEqual([(150-120)/120*100,40*600,50*480],[25,24000,24000]);
  assert.match(exam('SS 3',3,3)[5], /rise 25 percent.*₦24,000 each/);
  assert.ok(LIVESTOCK_SS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified agricultural, veterinary and environmental oversight required')));
  assert.ok(LIVESTOCK_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
