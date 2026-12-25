import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { CREATIVE_ARTS_JSS_1_3_CONCEPT_ROWS, CREATIVE_ARTS_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-creative-arts-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Cultural & Creative Arts';
const key = row => row.slice(0, 4).join('|');
const note = 'Original fictional conceptual art, music-literacy and paper drama draft; no composed music, arrangements, protected reproductions, playback, practical stage operations or compulsory performance. Qualified Nigerian arts, music, cultural heritage, accessibility and safeguarding reviewers required.';

test('junior secondary creative arts source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/creative-arts-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, CREATIVE_ARTS_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, CREATIVE_ARTS_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(CREATIVE_ARTS_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(CREATIVE_ARTS_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary creative arts weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers junior secondary creative arts without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});






test('junior secondary creative arts calculations, selected facts, paper drama and review boundaries', () => {
 const concept=(g,t,c)=>CREATIVE_ARTS_JSS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>CREATIVE_ARTS_JSS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 assert.deepEqual([5*1,5*3],[5,15]);
 mark('JSS 1',1,5,/five circles and 15 small shapes/);
 assert.equal(4/0.5,8); mark('JSS 1',2,1,/4 and 1\/2 units.*8:1 ratio/);
 assert.deepEqual([30/6,18/6],[5,3]);
 mark('JSS 2',1,2,/5 by 3 dimensions.*5:3 ratio/);
 assert.deepEqual([5*3,4*4,4*4-5*3],[15,16,1]);
 mark('JSS 2',2,1,/15 and 16 units.*difference one unit/);
 assert.equal(4-3,1); mark('JSS 3',2,2,/three and four units.*one-unit difference/);
 assert.match(concept('JSS 1',3,1)[4],/Yoruba-Nago communities across Benin, Nigeria and Togo.*1994\.328a-c.*wood and pigment/);
 assert.match(concept('JSS 2',3,1)[5],/1991\.17\.13.*Edo peoples.*Nigeria.*1540–70.*brass/);
 assert.match(concept('JSS 2',2,2)[4],/Monophonic texture has one melodic line.*Polyphonic texture involves multiple relatively independent melodic lines/);
 assert.match(concept('JSS 1',3,4)[4],/alternative scene pathway is selected/);
 assert.match(concept('JSS 3',3,2)[4],/not proof of permission to copy, adapt or publish/);
 assert.ok(CREATIVE_ARTS_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(CREATIVE_ARTS_JSS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===5));
});
