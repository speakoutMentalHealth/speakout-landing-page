import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { CATERING_CRAFT_SS_1_3_CONCEPT_ROWS, CATERING_CRAFT_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-catering-craft-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Catering craft';
const key = row => row.slice(0, 4).join('|');
const note = 'Fictional paper-based catering concepts only; independent Nigerian educator, qualified food-service, food hygiene, allergen, safeguarding and accessibility review required before publication.';

test('senior secondary catering craft source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/catering-craft-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, CATERING_CRAFT_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, CATERING_CRAFT_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(CATERING_CRAFT_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(CATERING_CRAFT_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary catering craft weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary catering craft without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});


test('catering craft paper arithmetic, food hygiene, evidence, allergen and dietary boundaries', () => {
 const concept = (g,t,c) => CATERING_CRAFT_SS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam = (g,t,c) => CATERING_CRAFT_SS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark = (g,t,c,pattern) => assert.match(exam(g,t,c)[5],pattern);
 assert.equal(24/6,4); mark('SS 1',2,5,/four tables/);
 assert.deepEqual([6*350,4*200,6*350+4*200+600],[2100,800,3500]); mark('SS 1',3,2,/₦2,100 and ₦800.*₦3,500/);
 assert.deepEqual([80-60,(80-60)/80*100],[20,25]); mark('SS 1',3,4,/20 labels.*25 percent/);
 assert.deepEqual([64/80*100,80-64,9600/64],[80,16,150]); mark('SS 2',2,3,/80 percent.*16 tokens.*₦150/);
 assert.equal(100-20-35-25-10,10); mark('SS 2',2,4,/buffer 10/);
 assert.deepEqual([25*180,12*150,25*180+12*150+900,8000-25*180-12*150-900],[4500,1800,7200,800]); mark('SS 2',3,2,/₦4,500 and ₦1,800.*₦7,200.*₦800/);
 assert.equal(6*4,24); mark('SS 2',3,3,/24 places/);
 assert.equal((100-75)/100*100,25); mark('SS 2',3,4,/25 percent/);
 assert.deepEqual([4+3,5+4],[7,9]); mark('SS 3',1,5,/scores 7 and 9/);
 assert.deepEqual([18+24+30,90-18-24-30-8],[72,10]); mark('SS 3',2,1,/72 minutes.*ten-minute buffer/);
 assert.deepEqual([14000+9500,7*3800,7*3800-14000-9500],[23500,26600,3100]); mark('SS 3',2,2,/₦23,500.*₦26,600.*₦3,100/);
 assert.deepEqual([200-150,(200-150)/200*100],[50,25]); mark('SS 3',2,4,/50 and 25 percent/);
 assert.deepEqual([4*2+2,3*2+4],[10,10]); mark('SS 3',3,2,/scores 10 and 10/);
 assert.deepEqual([8200+7600+6100,8200+7600+6100-21000,8200+7600+6100+400-21000],[21900,900,1300]); mark('SS 3',3,3,/₦21,900.*₦900.*₦1,300/);
 assert.equal(27/30*100,90); mark('SS 3',3,4,/90 percent/);
 assert.match(concept('SS 1',2,4)[4],/unintended transfer/);
 assert.match(concept('SS 2',2,1)[4],/not a diet prescription/);
 assert.match(concept('SS 2',2,5)[4],/insufficient to establish safety/);
 assert.match(concept('SS 3',2,4)[4],/never justifies unsafe use of food or reducing adequate service/);
 assert.ok(CATERING_CRAFT_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(CATERING_CRAFT_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
