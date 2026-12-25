import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { COMPUTER_HARDWARE_JSS_1_3_CONCEPT_ROWS, COMPUTER_HARDWARE_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-computer-hardware-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Computer hardware and GSM repairs';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional computing and service scenarios only; independent Nigerian educator, qualified hardware safety and digital privacy review required.';

test('junior secondary computer hardware source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/computer-hardware-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, COMPUTER_HARDWARE_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, COMPUTER_HARDWARE_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(COMPUTER_HARDWARE_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(COMPUTER_HARDWARE_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary computer hardware weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers junior secondary computer hardware without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});

test('hardware concepts, fictional arithmetic, independent evidence gates and safety/privacy boundaries', () => {
  const concept = (grade, term, cluster) => COMPUTER_HARDWARE_JSS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => COMPUTER_HARDWARE_JSS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('JSS 1',1,2)[4], /touchscreen can display information and detect touches/);
  assert.match(concept('JSS 1',1,5)[11], /No charging, disassembly/);
  assert.deepEqual([12-8,256-128],[4,128]);
  assert.match(exam('JSS 1',3,2)[5], /4 GB and 128 GB/);
  assert.equal(3*450,1350);
  assert.equal(3*450+900,2250);
  assert.match(exam('JSS 1',3,4)[5], /₦1,350.*₦2,250/);
  assert.match(concept('JSS 2',1,2)[4], /usually volatile.*do not persist without power/);
  assert.deepEqual([8-4,256-128],[4,128]);
  assert.match(exam('JSS 2',1,2)[5], /4 GB.*128 GB/);
  assert.match(concept('JSS 2',1,4)[4], /does not automatically authorize viewing messages or copying files/);
  assert.match(concept('JSS 2',2,3)[11], /No diagnostic sequence/);
  assert.equal(256-128,128);
  assert.match(exam('JSS 2',3,1)[5], /128 GB/);
  assert.equal(4*350,1400);
  assert.equal(4*350+800+450,2650);
  assert.match(exam('JSS 2',3,4)[5], /₦1,400.*₦2,650/);
  assert.match(concept('JSS 3',1,2)[4], /router generally connects networks.*switch may connect devices within a local network/);
  assert.equal(35*3,105);
  assert.match(exam('JSS 3',1,3)[5], /105 units/);
  assert.match(concept('JSS 3',1,4)[4], /Authentication checks identity and authorization limits permitted actions/);
  assert.equal(72-66,6);
  assert.equal(Math.round((72-66)/72*10000)/100,8.33);
  assert.match(exam('JSS 3',2,3)[5], /difference 6.*8.33 percent/);
  assert.deepEqual([8400-7200,8-4],[1200,4]);
  assert.match(exam('JSS 3',3,3)[5], /₦1,200.*4 months/);
  assert.equal(14+21,35);
  assert.equal(14/35*100,40);
  assert.match(exam('JSS 3',3,4)[5], /total 35.*40 percent/);
  assert.ok(COMPUTER_HARDWARE_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified hardware safety and digital privacy review required')));
  assert.ok(COMPUTER_HARDWARE_JSS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
