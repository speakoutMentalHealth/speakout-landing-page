import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { CREATIVE_ARTS_PRIMARY_1_3_CONCEPT_ROWS, CREATIVE_ARTS_PRIMARY_1_3_ASSESSMENT_ROWS } from '../js/community-course-creative-arts-primary-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Cultural & Creative Arts';
const key = row => row.slice(0, 4).join('|');
const note = 'Original fictional art and paper-only music-literacy/drama education; no music composition, playback, reproduced protected material or compulsory performance. Qualified Nigerian primary educator, cultural arts and accessibility/safeguarding review pending.';

test('lower primary creative arts source matches the runtime and every existing Primary 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/creative-arts-primary-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, CREATIVE_ARTS_PRIMARY_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, CREATIVE_ARTS_PRIMARY_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(CREATIVE_ARTS_PRIMARY_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(CREATIVE_ARTS_PRIMARY_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all lower primary creative arts weeks link to their actual outline and distinct exam banks', () => {
  for (const grade of ['Primary 1', 'Primary 2', 'Primary 3']) {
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

test('curriculum registers lower primary creative arts without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['Primary 1', 'Primary 2', 'Primary 3'].includes(row.grade)).length, 90);
});





test('lower primary creative arts independent arithmetic, source-specific attribution, concepts and safe presentation', () => {
 const concept=(g,t,c)=>CREATIVE_ARTS_PRIMARY_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>CREATIVE_ARTS_PRIMARY_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 assert.deepEqual([3*1,3*2],[3,6]); mark('Primary 1',3,4,/three ovals.*six dots/);
 assert.deepEqual([4*1,4*2],[4,8]); mark('Primary 2',3,1,/four triangles.*eight circles/);
 assert.equal(12/3,4); mark('Primary 3',2,1,/four groups.*three counts per group/);
 mark('Primary 3',1,3,/distances differ.*matching opposite distance/);
 mark('Primary 3',3,2,/four squares.*eight dots/);
 assert.match(concept('Primary 3',1,2)[4],/red, yellow and blue.*orange, green and violet.*Actual paint mixtures vary/);
 assert.match(concept('Primary 3',2,2)[4],/Pitch.*high or low.*loudness.*how strong.*vibration frequency/);
 assert.match(concept('Primary 3',3,1)[4],/Wrapper \(Adire\).*Yoruba artist.*Nigeria.*twentieth century.*cotton.*1999\.47\.80/);
 assert.match(concept('Primary 2',1,3)[4],/we do not assign|no one should assume/);
 assert.match(concept('Primary 3',2,1)[4],/Meter groups steady beat counts/);
 assert.match(concept('Primary 3',3,4)[11],/no soundtrack, audio generation, notes, rhythm composition, existing music/);
 assert.ok(CREATIVE_ARTS_PRIMARY_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(CREATIVE_ARTS_PRIMARY_1_3_ASSESSMENT_ROWS.every(r=>r[6]===5));
});
