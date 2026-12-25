import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { FOODS_NUTRITION_SS_1_3_CONCEPT_ROWS, FOODS_NUTRITION_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-foods-nutrition-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Foods & Nutrition';
const key = row => row.slice(0, 4).join('|');
const note = 'Original conceptual food science, documentation and fictional arithmetic only; no practical food handling, diets, nutrition prescriptions, restriction, calories, body comparison, allergy clearance or safety procedures. Qualified Nigerian food studies, nutrition, food-safety and safeguarding/accessibility reviewers required.';

test('senior secondary foods and nutrition source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/foods-nutrition-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, FOODS_NUTRITION_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, FOODS_NUTRITION_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(FOODS_NUTRITION_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(FOODS_NUTRITION_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary foods and nutrition weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary foods and nutrition without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});







test('senior secondary food science concepts, fictional cost and record arithmetic and practical boundaries', () => {
 const concept=(g,t,c)=>FOODS_NUTRITION_SS_1_3_CONCEPT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
 const exam=(g,t,c)=>FOODS_NUTRITION_SS_1_3_ASSESSMENT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
 const mark=(g,t,c,re)=>assert.match(exam(g,t,c)[5],re);
 assert.deepEqual([16/20*100,20-16],[80,4]); mark('SS 1',1,4,/80 percent and four open/);
 assert.deepEqual([5/25*100,8/40*100],[20,20]); mark('SS 1',2,1,/both 20 percent/);
 assert.deepEqual([8*120,6*90,8*120+6*90],[960,540,1500]); mark('SS 1',2,5,/₦960 and ₦540, total ₦1,500/);
 assert.deepEqual([12*75,5*140,12*75+5*140+200,2000-(12*75+5*140+200)],[900,700,1800,200]); mark('SS 1',3,3,/₦900 and ₦700.*₦1,800 total.*₦200 balance/);
 assert.deepEqual([18/20*100,20-18],[90,2]); mark('SS 1',3,5,/90 percent and two open/);
 assert.deepEqual([18/24*100,24-18],[75,6]); mark('SS 2',1,5,/75 percent and six open/);
 assert.deepEqual([20-7,13*120,6*85,13*120+6*85,2500-(13*120+6*85)],[13,1560,510,2070,430]); mark('SS 2',2,4,/13 A.*₦1,560 and ₦510.*₦2,070 total.*₦430 balance/);
 assert.deepEqual([8/40*100,9/30*100,10],[20,30,10]); mark('SS 2',2,5,/20 and 30 percent.*10 percentage points/);
 assert.deepEqual([12+7*4,12+7*4-29],[40,11]); mark('SS 2',3,2,/12 \+ 28 = 40 total and 11 gap/);
 assert.deepEqual([30/40*100,36/40*100,15],[75,90,15]); mark('SS 3',1,2,/75 and 90 percent.*15 percentage points/);
 assert.equal(21/30*100,70); mark('SS 3',1,3,/70 percent/);
 assert.deepEqual([12*75+150,12*80+70,20],[1050,1030,20]); mark('SS 3',2,2,/₦1,050 and ₦1,030.*₦20 difference/);
 assert.deepEqual([8*5+10],[50]); mark('SS 3',2,4,/40 plus 10 = 50/);
 assert.deepEqual([16*45,8*85,16*45+8*85,1600-(16*45+8*85)],[720,680,1400,200]); mark('SS 3',3,1,/₦720 and ₦680.*₦1,400 total.*₦200 balance/);
 assert.deepEqual([42/60*100,48/60*100,10],[70,80,10]); mark('SS 3',3,3,/70 and 80 percent.*10 percentage points/);
 assert.deepEqual([40/50*100,50-40],[80,10]); mark('SS 3',3,5,/80 percent and ten open/);
 assert.match(concept('SS 1',1,1)[4],/Carbohydrates and fats.*proteins.*vitamins and minerals.*water/);
 assert.match(concept('SS 2',1,1)[4],/Mechanical processes.*chemical processes.*Absorption/);
 assert.match(concept('SS 2',2,1)[4],/freezing does not necessarily destroy microbes/);
 assert.match(concept('SS 2',2,5)[4],/food loss before retail.*food waste at retail/);
 assert.match(concept('SS 3',1,4)[4],/Cross-contact means unintended allergen transfer/);
 assert.match(concept('SS 3',3,4)[4],/unknown field must not be labelled safe or allergen-free/);
 assert.ok(FOODS_NUTRITION_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(FOODS_NUTRITION_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
