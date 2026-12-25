import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { COMPUTER_HARDWARE_SS_1_3_CONCEPT_ROWS, COMPUTER_HARDWARE_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-computer-hardware-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Computer hardware and GSM repairs';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional device systems and service governance only; independent Nigerian educator, qualified hardware safety and digital privacy review required.';

test('senior secondary computer hardware source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/computer-hardware-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, COMPUTER_HARDWARE_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, COMPUTER_HARDWARE_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(COMPUTER_HARDWARE_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(COMPUTER_HARDWARE_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary computer hardware weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary computer hardware without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});

test('senior hardware system concepts, fictional arithmetic, authorization and paper-only evidence gates', () => {
  const concept = (grade, term, cluster) => COMPUTER_HARDWARE_SS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => COMPUTER_HARDWARE_SS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('SS 1',1,1)[4], /data, addresses or control information/);
  assert.match(concept('SS 1',1,3)[4], /Firmware is software associated closely with a hardware device/);
  assert.equal(500-250,250);
  assert.match(exam('SS 1',1,4)[5], /250 GB/);
  assert.deepEqual([8+11+17,(8+11+17)/3,17-8],[36,12,9]);
  assert.match(exam('SS 1',2,2)[5], /36.*12.*range 9/);
  assert.deepEqual([16-8,512-256],[8,256]);
  assert.match(exam('SS 1',3,2)[5], /8 GB.*256 GB/);
  assert.equal(24+16,40);
  assert.equal(24/40*100,60);
  assert.match(exam('SS 1',3,4)[5], /40.*60 percent/);
  assert.deepEqual([15/75*100,18/90*100],[20,20]);
  assert.match(exam('SS 2',1,4)[5], /20 and 20 percent/);
  assert.equal(22+14+4,40);
  assert.equal(Math.round(22/40*100),55);
  assert.match(exam('SS 2',2,2)[5], /40.*55 percent/);
  assert.deepEqual([5*800+2500,5*900+2500,5*(900-800)],[6500,7000,500]);
  assert.match(exam('SS 2',3,1)[5], /₦6,500.*₦7,000.*₦500/);
  assert.equal(6*200+300,1500);
  assert.match(exam('SS 2',3,5)[5], /₦1,500/);
  assert.deepEqual([150-132,200-176,(150-132)/150*100,(200-176)/200*100],[18,24,12,12]);
  assert.match(exam('SS 3',1,2)[5], /18 and 24.*12 and 12/);
  assert.equal(70*3,210);
  assert.match(exam('SS 3',1,4)[5], /210 units/);
  assert.equal(768-512,256);
  assert.match(exam('SS 3',2,2)[5], /256 GB/);
  assert.match(concept('SS 3',2,3)[11], /No real test plans/);
  assert.deepEqual([12000-9600,12-6],[2400,6]);
  assert.match(exam('SS 3',2,5)[5], /₦2,400.*6 months/);
  assert.equal(12+17+21,50);
  assert.equal(53-50,3);
  assert.match(exam('SS 3',3,3)[5], /50.*discrepancy 3/);
  assert.ok(COMPUTER_HARDWARE_SS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified hardware safety and digital privacy review required')));
  assert.ok(COMPUTER_HARDWARE_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
