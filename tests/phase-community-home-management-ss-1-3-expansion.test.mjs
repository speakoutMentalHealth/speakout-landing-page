import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { HOME_MANAGEMENT_SS_1_3_CONCEPT_ROWS, HOME_MANAGEMENT_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-home-management-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Home Management';
const key = row => row.slice(0, 4).join('|');
const note = 'Fictional paper-based household scenarios only; independent Nigerian educator and relevant safeguarding, food hygiene, consumer and accessibility specialists must review before publication.';

test('senior secondary home management source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/home-management-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, HOME_MANAGEMENT_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, HOME_MANAGEMENT_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(HOME_MANAGEMENT_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(HOME_MANAGEMENT_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary home management weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary home management without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});


test('home management paper calculations, evidence and safeguarding boundaries', () => {
 const concept = (g,t,c) => HOME_MANAGEMENT_SS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam = (g,t,c) => HOME_MANAGEMENT_SS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark = (g,t,c,pattern) => assert.match(exam(g,t,c)[5],pattern);
 assert.equal(80-25-20-15-10,10); mark('SS 1',1,3,/buffer 10 min/);
 assert.deepEqual([1000/5,1080/6],[200,180]); mark('SS 1',1,5,/₦200 and ₦180/);
 assert.deepEqual([4500+3000+2750,12000-4500-3000-2750],[10250,1750]); mark('SS 1',2,1,/₦10,250.*₦1,750/);
 assert.deepEqual([40-30,(40-30)/40*100],[10,25]); mark('SS 1',2,2,/10 sheets.*25 percent/);
 assert.deepEqual([16*5,20,16*5-20],[80,20,60]); mark('SS 1',3,3,/80 and 20 items.*difference 60/);
 assert.deepEqual([4*2+3,2*2+5],[11,9]); mark('SS 2',1,1,/A 11 and B 9/);
 assert.equal(15000+2000-3600-1400-900,11100); mark('SS 2',1,2,/₦17,000.*₦5,900.*₦11,100/);
 assert.equal(100-18-27-25-15,15); mark('SS 2',1,4,/buffer 15/);
 assert.deepEqual([7500+1300+1200,6900+2000+1400],[10000,10300]); mark('SS 2',3,1,/₦10,000 and ₦10,300.*₦300.*₦2,000 and ₦1,700/);
 assert.deepEqual([120-90,(120-90)/120*100],[30,25]); mark('SS 2',3,2,/30 units.*25 percent/);
 assert.equal(3800+700-4000,500); mark('SS 2',3,3,/₦4,500 and ₦4,000.*₦500/);
 assert.equal(48-15-21,12); mark('SS 3',1,1,/12 items/);
 assert.deepEqual([5500-5000,5500-4500],[500,1000]); mark('SS 3',1,2,/₦500 and ₦1,000/);
 assert.deepEqual([4000+2500+3000,4300+2100+3400,4300+2100+3400-4000-2500-3000],[9500,9800,300]); mark('SS 3',2,1,/₦9,500 and ₦9,800.*₦300/);
 assert.deepEqual([160-120,(160-120)/160*100],[40,25]); mark('SS 3',2,2,/40 units.*25 percent/);
 assert.deepEqual([10000-9400,10000-9000,9000+650,10000-9650],[600,1000,9650,350]); mark('SS 3',3,2,/₦600 and ₦1,000.*₦9,650.*₦350/);
 assert.equal(15/20*100,75); mark('SS 3',3,3,/75 percent/);
 assert.match(concept('SS 1',2,4)[4],/cannot be detected by appearance or smell/);
 assert.match(concept('SS 1',2,3)[4],/fibre name alone is insufficient/);
 assert.match(concept('SS 2',2,5)[4],/not substitutes for trained caregivers/);
 assert.match(concept('SS 3',2,3)[4],/does not authorize action/);
 assert.ok(HOME_MANAGEMENT_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(HOME_MANAGEMENT_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
