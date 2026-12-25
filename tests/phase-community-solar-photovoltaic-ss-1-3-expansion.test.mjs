import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { SOLAR_PHOTOVOLTAIC_SS_1_3_CONCEPT_ROWS, SOLAR_PHOTOVOLTAIC_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-solar-photovoltaic-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Solar photovoltaic installation and maintenance';
const key = row => row.slice(0, 4).join('|');
const note = 'Paper-based fictional solar system models only; independent Nigerian educator, qualified electrical and structural safety and relevant environmental review required.';

test('senior secondary solar photovoltaic source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/solar-photovoltaic-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, SOLAR_PHOTOVOLTAIC_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, SOLAR_PHOTOVOLTAIC_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(SOLAR_PHOTOVOLTAIC_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(SOLAR_PHOTOVOLTAIC_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary solar photovoltaic weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary solar photovoltaic without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});

test('senior solar conceptual facts, energy balance, units and safety gates', () => {
  const concept = (grade, term, cluster) => SOLAR_PHOTOVOLTAIC_SS_1_3_CONCEPT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  const exam = (grade, term, cluster) => SOLAR_PHOTOVOLTAIC_SS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]));
  assert.equal(18/90*100,20);
  assert.match(exam('SS 1',1,1)[5], /20 percent/);
  assert.match(concept('SS 1',1,2)[4], /power arriving per unit area/);
  assert.deepEqual([650-500,(650-500)/500*100],[150,30]);
  assert.match(exam('SS 1',1,2)[5], /150 W\/m² and 30 percent/);
  assert.match(concept('SS 1',1,3)[4], /alternating current \(AC\) reverses direction periodically/);
  assert.deepEqual([70*4,70*4/1000,90/120*100],[280,0.28,75]);
  assert.match(exam('SS 1',1,4)[5], /280 Wh.*0.28 kWh.*75 percent/);
  assert.deepEqual([75+110+95+120,(75+110+95+120)/4,120-75],[400,100,45]);
  assert.match(exam('SS 1',2,1)[5], /400 Wh.*100 Wh.*45 Wh/);
  assert.deepEqual([140*2,100*3,100*3-140*2],[280,300,20]);
  assert.match(exam('SS 1',2,2)[5], /280 and 300 Wh.*20 Wh/);
  assert.equal(1800-1250,550);
  assert.match(exam('SS 1',2,3)[5], /1,800 Wh.*550 Wh/);
  assert.deepEqual([240-180,160-120,(240-180)/240*100,(160-120)/160*100],[60,40,25,25]);
  assert.match(exam('SS 1',2,5)[5], /60 and 40 Wh.*25 and 25/);
  assert.deepEqual([240+280+260+220,(240+280+260+220)/4,280-220],[1000,250,60]);
  assert.match(exam('SS 1',3,2)[5], /1,000 Wh.*250 Wh.*60 Wh/);
  assert.deepEqual([14000+4000,12500+6500,12500+6500-(14000+4000)],[18000,19000,1000]);
  assert.match(exam('SS 1',3,4)[5], /₦18,000 and ₦19,000.*₦1,000/);
  assert.equal(240-150-45,45);
  assert.match(exam('SS 2',1,1)[5], /45 tokens/);
  assert.deepEqual([200/250*100,250-200],[80,50]);
  assert.match(exam('SS 2',1,2)[5], /80 percent.*50 tokens/);
  assert.deepEqual([180-162,(180-162)/180*100],[18,10]);
  assert.match(exam('SS 2',1,3)[5], /18 tokens.*10 percent/);
  assert.deepEqual([375/500*100,500-375],[75,125]);
  assert.match(exam('SS 2',1,4)[5], /75 percent.*125 tokens/);
  assert.match(concept('SS 2',1,5)[11], /No protective ratings, settings, bypass/);
  assert.deepEqual([160+200+240,100+250+250,240-160,250-100],[600,600,80,150]);
  assert.match(exam('SS 2',2,1)[5], /600 Wh each.*80 and 150 Wh/);
  assert.deepEqual([480/600*100,525/750*100],[80,70]);
  assert.match(exam('SS 2',2,2)[5], /80 and 70 percent/);
  assert.deepEqual([360-240,(360-240)/240*100],[120,50]);
  assert.match(exam('SS 2',2,5)[5], /120 W.*50 percent/);
  assert.deepEqual([220+260+240,(220+260+240)/3,260-220],[720,240,40]);
  assert.match(exam('SS 2',3,1)[5], /720 Wh.*240 Wh.*40 Wh/);
  assert.deepEqual([36000+9000+5000,40000+6000+3000,50000-49000],[50000,49000,1000]);
  assert.match(exam('SS 2',3,3)[5], /₦50,000 and ₦49,000.*₦1,000/);
  assert.equal(18/60*100,30);
  assert.match(exam('SS 2',3,4)[5], /total 60.*30 percent/);
  assert.deepEqual([120*2,75*4,40*1.5,120*2+75*4+40*1.5],[240,300,60,600]);
  assert.match(exam('SS 3',1,1)[5], /240,300,60 Wh.*600 Wh.*0.6 kWh/);
  assert.deepEqual([1200*0.15,1200*0.25,1200*(0.25-0.15)],[180,300,120]);
  assert.match(exam('SS 3',1,2)[5], /180 and 300 tokens.*120 tokens/);
  assert.deepEqual([800-640,800-600,640/800*100,600/800*100],[160,200,80,75]);
  assert.match(exam('SS 3',1,3)[5], /160 and 200.*80 and 75 percent/);
  assert.deepEqual([720-650,620-650],[70,-30]);
  assert.match(exam('SS 3',2,1)[5], /surplus 70 and shortfall 30 tokens/);
  assert.equal(1.5*1000,1500);
  assert.match(exam('SS 3',2,3)[5], /1,500 Wh/);
  assert.deepEqual([25000+9000,30000+3000,34000-33000,7-4],[34000,33000,1000,3]);
  assert.match(exam('SS 3',2,5)[5], /₦34,000 and ₦33,000.*₦1,000.*index difference 3/);
  assert.deepEqual([900*0.2,Math.round(900*0.28),Math.round(900*(0.28-0.2))],[180,252,72]);
  assert.match(exam('SS 3',3,2)[5], /180 and 252.*72/);
  assert.ok(SOLAR_PHOTOVOLTAIC_SS_1_3_CONCEPT_ROWS.every(r=>r[11].includes('qualified electrical and structural safety and relevant environmental review required')));
  assert.ok(SOLAR_PHOTOVOLTAIC_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
