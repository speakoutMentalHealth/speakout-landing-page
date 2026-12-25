import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { FRENCH_SS_1_3_CONCEPT_ROWS, FRENCH_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-french-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'French';
const key = row => row.slice(0, 4).join('|');
const note = 'Original fictional French examples; independent fluent French-language Nigerian educator review, including grammar, register, assessment and any spoken models, required before publication.';

test('senior secondary French source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/french-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, FRENCH_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, FRENCH_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(FRENCH_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(FRENCH_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary French weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary French without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});




test('senior French selected grammar, text evidence and spoken validation boundaries', () => {
 const concept=(g,t,c)=>FRENCH_SS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>FRENCH_SS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 mark('SS 1',1,1,/écrivons, faites, choisissent, vient, suis/);
 mark('SS 1',1,2,/était, lisaient, est arrivée, a ouvert/);
 mark('SS 1',1,3,/ira, finirez, lirions, expliquer/);
 mark('SS 1',1,4,/elle l'ouvre, nous lui parlons, ils leur écrivent, tu vas les lire/);
 mark('SS 1',1,5,/qui, qu', où, dont/);
 mark('SS 1',2,1,/elle les a prises.*il ne l'a pas écrite.*parties/);
 mark('SS 1',2,2,/elle ne travaille plus, il n'a rien compris, nous ne parlons jamais ici, tu n'aimes pas le dessin/);
 mark('SS 1',3,5,/sont parties, elle n'a pas lu, le dessin que tu regardes, je vais le lire/);
 mark('SS 2',1,1,/soient, fasses, ayons, lit/);
 mark('SS 2',1,2,/lirons, parlerait, auriez présenté/);
 mark('SS 2',1,3,/elle lisait, il avait écrit, elle parlerait le lendemain/);
 mark('SS 2',1,4,/soit and comprenne/);
 mark('SS 2',2,1,/attendait\/imparfait, avait terminé\/plus-que-parfait, sont arrivés\/passé composé/);
 mark('SS 2',3,5,/fasse, écrites, avais, sont/);
 mark('SS 3',1,1,/est, soit, lirait, est arrivée/);
 mark('SS 3',1,2,/soient and explique subjunctive/);
 mark('SS 3',1,3,/elle la lui montre.*nous allons les leur expliquer.*il les lui a données/);
 mark('SS 3',1,4,/prises and vertes.*à and Où/);
 mark('SS 3',2,5,/four drawings.*unknown time/);
 assert.match(concept('SS 2',2,4)[5],/huit des douze lecteurs.*d'autres formats n'ont pas été testés/);
 assert.match(concept('SS 3',2,5)[11],/No audio or phonetic approximations/);
 assert.equal(50-8-10-22,10); mark('SS 3',3,2,/10 minutes calculation/);
 assert.ok(FRENCH_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(FRENCH_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
