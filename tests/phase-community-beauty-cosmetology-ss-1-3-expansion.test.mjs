import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { BEAUTY_COSMETOLOGY_SS_1_3_CONCEPT_ROWS, BEAUTY_COSMETOLOGY_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-beauty-cosmetology-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Beauty and cosmetology';
const key = row => row.slice(0, 4).join('|');
const note = 'Original fictional paper-based cosmetology concepts only; independent Nigerian educator, qualified cosmetology, occupational hygiene, safeguarding, accessibility and relevant health-professional review required before publication.';

test('senior secondary beauty and cosmetology source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/beauty-cosmetology-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, BEAUTY_COSMETOLOGY_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, BEAUTY_COSMETOLOGY_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(BEAUTY_COSMETOLOGY_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(BEAUTY_COSMETOLOGY_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary beauty and cosmetology weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary beauty and cosmetology without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});





test('senior cosmetology paper calculations, anatomy and review boundaries', () => {
 const concept=(g,t,c)=>BEAUTY_COSMETOLOGY_SS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>BEAUTY_COSMETOLOGY_SS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 assert.deepEqual([80-35,25*110,8*180,25*110+8*180,5000-25*110-8*180],[45,2750,1440,4190,810]);
 mark('SS 1',3,3,/45 stock.*₦2,750 and ₦1,440.*₦4,190.*₦810/);
 assert.deepEqual([160-120,(160-120)/160*100],[40,25]);
 mark('SS 2',2,5,/40 items.*25 percent/);
 assert.deepEqual([24*150,10*220,24*150+10*220+1000,Math.round((24*150+10*220+1000)/24*100)/100],[3600,2200,6800,283.33]);
 mark('SS 2',3,1,/₦3,600 and ₦2,200.*₦6,800.*₦283.33/);
 assert.equal(9/12*100,75); mark('SS 2',3,5,/75 percent/);
 assert.deepEqual([18+27+22,75-18-27-22],[67,8]); mark('SS 3',2,2,/67 needed.*8 remaining/);
 assert.equal(21/28*100,75); mark('SS 3',2,3,/75 percent/);
 assert.deepEqual([240-180,(240-180)/240*100],[60,25]); mark('SS 3',2,5,/60 items.*25 percent/);
 assert.deepEqual([12000+7500,6*3600,6*3600-12000-7500],[19500,21600,2100]);
 mark('SS 3',3,2,/₦19,500 cost.*₦21,600 revenue.*₦2,100 surplus/);
 assert.match(concept('SS 1',1,2)[4],/epidermis is the outer skin layer, with the dermis beneath/);
 assert.match(concept('SS 1',1,4)[4],/does not establish genuine registration or suitability/);
 assert.match(concept('SS 3',2,3)[4],/Mandatory consent, safety and professional reviews are not optional scores/);
 assert.match(concept('SS 2',2,5)[4],/never learner experiments or reuse/);
 assert.ok(BEAUTY_COSMETOLOGY_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(BEAUTY_COSMETOLOGY_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
