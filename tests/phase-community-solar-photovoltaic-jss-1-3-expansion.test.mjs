import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { SOLAR_PHOTOVOLTAIC_JSS_1_3_CONCEPT_ROWS, SOLAR_PHOTOVOLTAIC_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-solar-photovoltaic-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Solar photovoltaic installation and maintenance';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional solar-energy education only; independent Nigerian educator, qualified electrical safety and relevant environmental review required.';

test('junior secondary solar photovoltaic source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/solar-photovoltaic-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, SOLAR_PHOTOVOLTAIC_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, SOLAR_PHOTOVOLTAIC_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(SOLAR_PHOTOVOLTAIC_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(SOLAR_PHOTOVOLTAIC_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary solar photovoltaic weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers junior secondary solar photovoltaic without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});

test('solar concepts, fictional arithmetic, units and paper-only electrical safety', () => {
  const concept = (grade, term, cluster) => SOLAR_PHOTOVOLTAIC_JSS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => SOLAR_PHOTOVOLTAIC_JSS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.match(concept('JSS 1',1,2)[4], /light-sensitive semiconductor material.*converts part of incoming light energy/);
  assert.match(concept('JSS 1',1,5)[11], /No electricity experiments/);
  assert.equal(14+11+8,33);
  assert.match(exam('JSS 1',1,4)[5], /total 33/);
  assert.equal(18*5,90);
  assert.match(exam('JSS 1',2,1)[5], /90 Wh/);
  assert.deepEqual([30*2,20*4,20*4-30*2],[60,80,20]);
  assert.match(exam('JSS 1',2,2)[5], /60 Wh and 80 Wh.*20 Wh/);
  assert.equal(12*4,16*3);
  assert.match(exam('JSS 1',3,2)[5], /48 Wh and 48 Wh/);
  assert.equal(125-75,50);
  assert.match(exam('JSS 1',3,3)[5], /50 W/);
  assert.equal(24/120*100,20);
  assert.match(exam('JSS 2',1,1)[5], /20 percent/);
  assert.match(concept('JSS 2',1,2)[4], /same current.*parallel model.*same voltage/);
  assert.deepEqual([8*2,4*4],[16,16]);
  assert.match(exam('JSS 2',1,3)[5], /16 W and 16 W/);
  assert.equal(90-72,18);
  assert.match(exam('JSS 2',1,4)[5], /18 tokens/);
  assert.match(concept('JSS 2',1,5)[11], /No isolation procedure/);
  assert.deepEqual([15*4,30*2,10*5,15*4+30*2+10*5],[60,60,50,170]);
  assert.match(exam('JSS 2',2,1)[5], /60,60,50 Wh.*170 Wh/);
  assert.deepEqual([240-160,(240-160)/160*100],[80,50]);
  assert.match(exam('JSS 2',2,2)[5], /80 W.*50 percent/);
  assert.deepEqual([140+160+120,(140+160+120)/3,160-120],[420,140,40]);
  assert.match(exam('JSS 2',3,1)[5], /420 Wh.*140 Wh.*40 Wh/);
  assert.deepEqual([4*650,4*650+1400],[2600,4000]);
  assert.match(exam('JSS 2',3,3)[5], /₦2,600.*₦4,000/);
  assert.deepEqual([300-240,(300-240)/240*100],[60,25]);
  assert.match(exam('JSS 3',1,2)[5], /60 W.*25 percent/);
  assert.deepEqual([60*3,40*2,60*3+40*2,(60*3+40*2)/1000],[180,80,260,0.26]);
  assert.match(exam('JSS 3',1,3)[5], /180 Wh and 80 Wh.*260 Wh.*0.26 kWh/);
  assert.equal(125-100,25);
  assert.match(exam('JSS 3',1,4)[5], /25 tokens/);
  assert.equal(90+120+70,280);
  assert.match(exam('JSS 3',2,1)[5], /280 Wh.*120 Wh/);
  assert.equal(1500-900,600);
  assert.match(exam('JSS 3',2,2)[5], /1,500 Wh.*600 Wh/);
  assert.deepEqual([200-170,120-102,(200-170)/200*100,(120-102)/120*100],[30,18,15,15]);
  assert.match(exam('JSS 3',3,1)[5], /30 and 18 Wh.*15 and 15/);
  assert.ok(SOLAR_PHOTOVOLTAIC_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified electrical safety and relevant environmental review required')));
  assert.ok(SOLAR_PHOTOVOLTAIC_JSS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
