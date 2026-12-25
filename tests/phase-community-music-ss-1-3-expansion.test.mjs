import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { MUSIC_SS_1_3_CONCEPT_ROWS, MUSIC_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-music-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Music';
const key = row => row.slice(0, 4).join('|');
const note = 'Original music-theory and non-reproducing conceptual draft only; no composition, arrangements, melody/rhythm sequences, protected music, notation excerpts or playback. Practical and independent qualified Nigerian music educator, cultural, accessibility and safeguarding reviews pending.';

test('senior secondary music source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/music-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, MUSIC_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, MUSIC_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(MUSIC_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(MUSIC_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary music weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary music without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});







test('senior secondary music theory calculations, attributions, and explicit practical gaps', () => {
 const concept=(g,t,c)=>MUSIC_SS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>MUSIC_SS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 assert.deepEqual([6*3,4*4,6*3-4*4],[18,16,2]);
 mark('SS 1',1,2,/18 and 16 capacities.*difference two/);
 assert.deepEqual([60/80,60/120],[0.75,0.5]);
 assert.match(concept('SS 1',1,2)[9],/0\.75 seconds.*0\.5 seconds/);
 assert.deepEqual([3-2,3-4],[1,-1]); mark('SS 1',3,2,/\+1 and -1/);
 assert.equal(2*3,3*2); mark('SS 2',1,1,/six units each.*two threes versus three twos/);
 assert.deepEqual([21-5,28-5,(28-5)-(21-5)],[16,23,7]);
 mark('SS 2',2,1,/16 and 23.*differences seven/);
 assert.equal(2+2/2,3); mark('SS 3',1,1,/F, three units, three units/);
 assert.match(concept('SS 2',1,3)[4],/diminished has minor third and diminished fifth; augmented has major third and augmented fifth/);
 mark('SS 3',3,5,/12 crotchet units.*diminished.*polyphonic/);
 assert.match(concept('SS 2',2,3)[4],/Ghana.*late nineteenth century.*Nigeria.*Fela Anikulapo-Kuti \(1938–1997\)/);
 assert.match(concept('SS 3',1,5)[4],/Trinity Laban.*Oxford Bibliographies.*Fela Anikulapo-Kuti \(1938–1997\)/);
 assert.match(concept('SS 1',2,5)[4],/Yoruba-Nago communities in Benin, Nigeria and Togo/);
 assert.match(concept('SS 2',2,2)[4],/a half cadence ends on the dominant/);
 for(const [grade,t,c] of [['SS 1',3,2],['SS 1',3,3],['SS 2',3,1],['SS 2',3,2],['SS 2',3,3],['SS 3',2,1],['SS 3',2,2],['SS 3',3,1]]) {
   const row=concept(grade,t,c);
   assert.match(row[11],/no.*(composition|melody|pattern|motif|arrangement|score|created music)/i);
 }
 assert.ok(MUSIC_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(MUSIC_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
