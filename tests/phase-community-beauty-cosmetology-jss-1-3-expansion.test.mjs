import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { BEAUTY_COSMETOLOGY_JSS_1_3_CONCEPT_ROWS, BEAUTY_COSMETOLOGY_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-beauty-cosmetology-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Beauty and cosmetology';
const key = row => row.slice(0, 4).join('|');
const note = 'Original fictional paper-based cosmetology concepts only; independent Nigerian educator, qualified cosmetology, occupational hygiene, safeguarding, accessibility and relevant health-professional review required before publication.';

test('junior secondary beauty and cosmetology source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/beauty-cosmetology-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, BEAUTY_COSMETOLOGY_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, BEAUTY_COSMETOLOGY_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(BEAUTY_COSMETOLOGY_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(BEAUTY_COSMETOLOGY_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary beauty and cosmetology weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers junior secondary beauty and cosmetology without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});




test('junior cosmetology paper costing, anatomy, consent and qualified-review boundaries', () => {
 const concept=(g,t,c)=>BEAUTY_COSMETOLOGY_JSS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>BEAUTY_COSMETOLOGY_JSS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 assert.deepEqual([12*80,3*300,12*80+3*300+400,3000-12*80-3*300-400],[960,900,2260,740]);
 mark('JSS 2',3,1,/₦960 and ₦900.*₦2,260.*₦740/);
 assert.equal(3000-2400,600); mark('JSS 2',3,5,/₦600/);
 assert.equal(6/8*100,75); mark('JSS 3',2,5,/75 percent/);
 assert.deepEqual([45-24,12-5],[21,7]); mark('JSS 3',3,1,/21 cards and 7 folders/);
 assert.deepEqual([15*120,15*120+450,(15*120+450)/15],[1800,2250,150]);
 mark('JSS 3',3,2,/₦1,800.*₦2,250.*₦150/);
 assert.match(concept('JSS 3',1,3)[4],/outer epidermis and a deeper dermis/);
 assert.match(concept('JSS 1',1,3)[4],/hair grows from structures called follicles/);
 assert.match(concept('JSS 2',2,4)[4],/voluntary, informed agreement/);
 assert.match(concept('JSS 3',1,4)[4],/warning's absence does not guarantee suitability/);
 assert.match(concept('JSS 2',2,1)[5],/blue with orange/);
 assert.ok(BEAUTY_COSMETOLOGY_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(BEAUTY_COSMETOLOGY_JSS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===5));
});
