import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { FRENCH_PRIMARY_4_6_CONCEPT_ROWS, FRENCH_PRIMARY_4_6_ASSESSMENT_ROWS } from '../js/community-course-french-primary-4-6-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'French';
const key = row => row.slice(0, 4).join('|');
const note = 'Original fictional French examples; independent fluent French-language Nigerian educator review, including grammar, register, assessment and any spoken models, required before publication.';

test('primary French source matches the runtime and every existing Primary 4–6 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/french-primary-4-6.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, FRENCH_PRIMARY_4_6_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, FRENCH_PRIMARY_4_6_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(FRENCH_PRIMARY_4_6_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(FRENCH_PRIMARY_4_6_ASSESSMENT_ROWS.map(key), expected);
});

test('all primary French weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers primary French without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['Primary 4', 'Primary 5', 'Primary 6'].includes(row.grade)).length, 90);
});


test('primary French selected forms, agreement, original comprehension and listening limits', () => {
 const concept=(g,t,c)=>FRENCH_PRIMARY_4_6_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>FRENCH_PRIMARY_4_6_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 mark('Primary 4',1,3,/trois, six, dix.*huit.*livres/);
 mark('Primary 4',1,4,/un, une, le, la/);
 mark('Primary 4',2,1,/bleu, bleue, verte, rouge/);
 mark('Primary 4',2,3,/es, a, ai, est/);
 mark('Primary 4',3,1,/mardi, vendredi, dimanche/);
 mark('Primary 4',3,3,/Nabil, Mia, park, two, trees/);
 mark('Primary 5',1,2,/une, l', une, le/);
 mark('Primary 5',1,3,/des cahiers, des chaises, les livres, les fenêtres/);
 mark('Primary 5',1,5,/chante, chantes, chantons, chantent/);
 mark('Primary 5',2,1,/joli, jolie, jolis, jolies/);
 mark('Primary 5',2,2,/Je ne parle pas.*Elle n'écoute pas la radio.*Tu ne regardes pas la carte/);
 assert.match(concept('Primary 5',2,3)[9],/Est-ce que vous dessinez.*Est-ce qu'il regarde/);
 mark('Primary 5',2,5,/library, four, blue, table, window/);
 mark('Primary 6',1,2,/finissons, parles, finit, dessinez/);
 mark('Primary 6',1,3,/suis, ont, êtes, avons/);
 mark('Primary 6',1,4,/mes livres, ta règle, son cahier, mon école/);
 mark('Primary 6',2,1,/Nous n'avons pas de cahiers/);
 mark('Primary 6',2,2,/une heure.*quatre heures et demie.*neuf heures/);
 mark('Primary 6',2,3,/je vais dessiner, vous allez lire, elle va écrire, ils vont parler/);
 mark('Primary 6',3,2,/as dessiné, avons parlé, a regardé/);
 mark('Primary 6',3,5,/Vous parlez, des crayons, Elle a regardé, mon école/);
 assert.match(concept('Primary 4',1,5)[11],/no audio is included/);
 assert.match(concept('Primary 6',3,5)[11],/No phonetic rendering or generated audio/);
 assert.ok(FRENCH_PRIMARY_4_6_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(FRENCH_PRIMARY_4_6_ASSESSMENT_ROWS.every(r=>r[6]===5));
});
