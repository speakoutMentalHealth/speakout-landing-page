import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { PHYSICAL_HEALTH_EDUCATION_JSS_1_3_CONCEPT_ROWS, PHYSICAL_HEALTH_EDUCATION_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-physical-health-education-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Physical & Health Education';
const key = row => row.slice(0, 4).join('|');
const note = 'Original paper-only conceptual draft; no exercise, health assessment, risky practical task, individual health advice, diet or body comparison. Independent qualified Nigerian PE, health, safeguarding and accessibility review required.';

test('junior secondary physical & health education source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/physical-health-education-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, PHYSICAL_HEALTH_EDUCATION_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, PHYSICAL_HEALTH_EDUCATION_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(PHYSICAL_HEALTH_EDUCATION_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(PHYSICAL_HEALTH_EDUCATION_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary physical & health education weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers junior secondary physical & health education without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});







test('junior secondary PE and health factual concepts, model arithmetic, and review gates', () => {
  const concept=(g,t,c)=>PHYSICAL_HEALTH_EDUCATION_JSS_1_3_CONCEPT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
  const exam=(g,t,c)=>PHYSICAL_HEALTH_EDUCATION_JSS_1_3_ASSESSMENT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
  const mark=(g,t,c,re)=>assert.match(exam(g,t,c)[5],re);
  assert.equal(7*3+4,25); mark('JSS 1',1,4,/21 plus 4 = 25/);
  assert.equal(8-6,2); mark('JSS 1',2,1,/gap two/);
  assert.equal(12/15*100,80); mark('JSS 1',2,5,/three open and 80 percent/);
  assert.deepEqual([5+4+2+1,4+2],[12,6]); mark('JSS 1',3,1,/total 12 and field 6/);
  assert.equal(9/12*100,75); mark('JSS 1',3,5,/75 percent and three open/);
  assert.deepEqual([3*7,24-3*7],[21,3]); mark('JSS 2',1,5,/21 and 3 excess/);
  assert.equal(12/16*100,75); mark('JSS 2',2,1,/75 percent and four/);
  assert.deepEqual([8*3,(8+2)*3],[24,30]); mark('JSS 2',3,2,/24 and 30/);
  assert.equal(7*5+5,40); mark('JSS 2',3,3,/35 plus 5 = 40/);
  assert.equal(18/30*100,60); mark('JSS 2',3,5,/60 percent/);
  assert.deepEqual([12+9,7+8+9,(7+8+9)-(12+9)],[21,24,3]); mark('JSS 3',1,1,/21 and 24 totals.*difference 3/);
  assert.deepEqual([15/20*100,20-15],[75,5]); mark('JSS 3',1,4,/75 percent and five open/);
  assert.deepEqual([30/40*100,24/40*100,(30-24)/40*100],[75,60,15]); mark('JSS 3',2,1,/75 and 60 percent.*15 percentage points/);
  assert.equal(7*8+12,68); mark('JSS 3',3,1,/56 \+ 12 = 68/);
  assert.deepEqual([7+5,3+2+4],[12,9]); mark('JSS 3',3,2,/totals 12 and 9/);
  assert.equal(8*3+6,30); mark('JSS 3',3,4,/24 plus 6 = 30/);
  assert.deepEqual([24/40*100,30/40*100,15],[60,75,15]); mark('JSS 3',3,5,/60 and 75 percent.*15 percentage points/);
  assert.match(concept('JSS 1',2,2)[4],/Carbohydrates and fats.*proteins.*vitamins and minerals.*water/);
  assert.match(concept('JSS 2',2,2)[4],/respiratory particles, contaminated food or water, contact, or vectors/);
  assert.match(concept('JSS 3',2,3)[4],/protective|supportive families and schools/);
  assert.match(concept('JSS 3',1,4)[4],/Critical unresolved issues cannot be outweighed/);
  assert.ok(PHYSICAL_HEALTH_EDUCATION_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
  assert.ok(PHYSICAL_HEALTH_EDUCATION_JSS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
