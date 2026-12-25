import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { HEALTH_EDUCATION_SS_1_3_CONCEPT_ROWS, HEALTH_EDUCATION_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-health-education-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Health Education';
const key = row => row.slice(0, 4).join('|');
const note = 'Original educational concepts and fictional paper data only; no diagnosis, treatment, testing, individual medical or dietary advice, body comparison, sensitive disclosure or actual clinical/public-health action. Qualified Nigerian health educators, health professionals and safeguarding/accessibility reviewers required.';

test('senior secondary health education source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/health-education-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, HEALTH_EDUCATION_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, HEALTH_EDUCATION_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(HEALTH_EDUCATION_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(HEALTH_EDUCATION_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary health education weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary health education without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});







test('senior secondary Health Education fictional aggregate calculations, factual distinctions, ethical boundaries', () => {
 const concept=(g,t,c)=>HEALTH_EDUCATION_SS_1_3_CONCEPT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
 const exam=(g,t,c)=>HEALTH_EDUCATION_SS_1_3_ASSESSMENT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
 const mark=(g,t,c,re)=>assert.match(exam(g,t,c)[5],re);
 assert.equal(12/16*100,75); mark('SS 1',1,3,/75 percent and four missing/);
 assert.equal(6/10*100,60); mark('SS 1',1,5,/60 percent/);
 assert.deepEqual([16/20*100,20-16],[80,4]); mark('SS 1',2,4,/80 percent and four open/);
 assert.equal(14/20*100,70); mark('SS 1',3,4,/70 percent/);
 assert.deepEqual([42-30,(42-30)/30*100],[12,40]); mark('SS 2',1,2,/change 12 and 40 percent/);
 assert.deepEqual([32/40*100,28/40*100,(32-28)/40*100],[80,70,10]); mark('SS 2',1,3,/80 and 70 percent.*10 percentage points/);
 assert.deepEqual([30/40*100,45/60*100],[75,75]); mark('SS 2',1,5,/both 75 percent/);
 assert.equal(24/60*100,40); mark('SS 2',3,1,/40 percent/);
 assert.deepEqual([14/20*100,18/24*100],[70,75]); mark('SS 2',3,2,/70 and 75 percent.*5 percentage points/);
 assert.equal(20/50*100,40); mark('SS 2',3,3,/40 percent/);
 assert.deepEqual([18/20*100,20-18],[90,2]); mark('SS 2',3,5,/90 percent and two open/);
 assert.equal(30/50*100,60); mark('SS 3',1,2,/60 percent/);
 assert.deepEqual([18/24*100,30/48*100,75-62.5],[75,62.5,12.5]); mark('SS 3',1,4,/75 and 62\.5 percent.*12\.5 percentage points/);
 assert.deepEqual([15/500*100,60/500*100],[3,12]); mark('SS 3',2,2,/3 and 12 percent/);
 assert.deepEqual([27/36*100,18/36*100,25],[75,50,25]); mark('SS 3',2,5,/75 and 50 percent.*25 percentage points/);
 assert.equal(9*5+15,60); mark('SS 3',3,1,/45 \+ 15 = 60/);
 assert.deepEqual([28/40*100,32/40*100,10],[70,80,10]); mark('SS 3',3,2,/70 and 80 percent.*10 percentage points/);
 assert.deepEqual([12/16*100,10/16*100,12.5],[75,62.5,12.5]); mark('SS 3',3,4,/75 and 62\.5 percent.*12\.5 percentage points/);
 assert.deepEqual([24/30*100,30-24],[80,6]); mark('SS 3',3,5,/80 percent and six open/);
 assert.match(concept('SS 1',1,1)[4],/physical, mental and social/);
 assert.match(concept('SS 1',2,1)[4],/cardiovascular diseases, cancers, chronic respiratory diseases and diabetes/);
 assert.match(concept('SS 2',1,2)[4],/systematic ongoing collection and analysis/);
 assert.match(concept('SS 2',2,3)[4],/not be pressured to compare or disclose/);
 assert.match(concept('SS 2',2,4)[4],/voluntary, informed and specific/);
 assert.match(concept('SS 3',2,2)[4],/Incidence describes new events.*prevalence describes existing cases/);
 assert.match(concept('SS 3',3,5)[4],/not independent professional approval/);
 assert.ok(HEALTH_EDUCATION_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(HEALTH_EDUCATION_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
