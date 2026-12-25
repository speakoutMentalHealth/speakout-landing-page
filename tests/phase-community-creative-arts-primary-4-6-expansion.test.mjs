import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { CREATIVE_ARTS_PRIMARY_4_6_CONCEPT_ROWS, CREATIVE_ARTS_PRIMARY_4_6_ASSESSMENT_ROWS } from '../js/community-course-creative-arts-primary-4-6-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Cultural & Creative Arts';
const key = row => row.slice(0, 4).join('|');
const note = 'Original fictional paper-only arts and music-literacy draft; no music composition, notation sequences, playback, copied artwork or compulsory performance. Qualified Nigerian primary educator, cultural arts, music, accessibility and safeguarding review pending.';

test('upper primary creative arts source matches the runtime and every existing Primary 4–6 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/creative-arts-primary-4-6.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, CREATIVE_ARTS_PRIMARY_4_6_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, CREATIVE_ARTS_PRIMARY_4_6_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(CREATIVE_ARTS_PRIMARY_4_6_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(CREATIVE_ARTS_PRIMARY_4_6_ASSESSMENT_ROWS.map(key), expected);
});

test('all upper primary creative arts weeks link to their actual outline and distinct exam banks', () => {
  for (const grade of ['Primary 4', 'Primary 5', 'Primary 6']) {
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

test('curriculum registers upper primary creative arts without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row.grade)).length, 90);
});






test('upper primary creative arts arithmetic, music-literacy limits, and catalogue attribution', () => {
 const concept=(g,t,c)=>CREATIVE_ARTS_PRIMARY_4_6_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>CREATIVE_ARTS_PRIMARY_4_6_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 assert.deepEqual([5*1,5*3],[5,15]);
 mark('Primary 4',3,2,/five diamonds and fifteen marks/);
 assert.deepEqual([5/5,10/5],[1,2]);
 mark('Primary 4',2,1,/1 and 2 counts\/second/);
 assert.deepEqual([8/4,12/6],[2,2]);
 mark('Primary 5',1,4,/factor 2.*same ratio/);
 assert.equal(2/0.5,4);
 mark('Primary 5',2,1,/2 and 1\/2 beats.*ratio 4:1/);
 assert.deepEqual([18/3,12/3],[6,4]);
 mark('Primary 6',1,3,/6 by 4 dimensions.*3:2 ratio/);
 assert.deepEqual([7*2,7*1],[14,7]);
 mark('Primary 6',3,2,/14 squares and 7 diamonds/);
 assert.deepEqual([3-2,3-4],[1,-1]);
 mark('Primary 6',3,3,/\+1 shorter and -1 too long/);
 assert.match(concept('Primary 5',3,1)[4],/1981\.422\.2.*Arobatan of Fobe.*Yoruba.*Nigeria.*wood and pigment/);
 assert.match(concept('Primary 6',3,1)[4],/1999\.47\.80.*cotton textile.*1994\.328a-c.*wood and pigment/);
 assert.match(concept('Primary 6',2,1)[4],/3\/4 means three crotchet beat units.*4\/4 means four/);
 assert.match(concept('Primary 6',1,5)[11],/Actual image-based practical review still needed/);
 for(const grade of ['Primary 5','Primary 6']) assert.match(concept(grade,3,3)[11],/Conceptual substitut/);
 assert.ok(CREATIVE_ARTS_PRIMARY_4_6_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(CREATIVE_ARTS_PRIMARY_4_6_ASSESSMENT_ROWS.every(r=>r[6]===5));
});
