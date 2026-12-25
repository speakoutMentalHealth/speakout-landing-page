import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { FRENCH_JSS_1_3_CONCEPT_ROWS, FRENCH_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-french-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'French';
const key = row => row.slice(0, 4).join('|');
const note = 'Original fictional French examples; independent fluent French-language Nigerian educator review, including grammar, register, assessment and any spoken models, required before publication.';

test('junior secondary French source matches the runtime and every existing JSS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/french-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 5, teacherSuffix: note });
  assert.deepEqual(draft.concepts, FRENCH_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, FRENCH_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(FRENCH_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(FRENCH_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all junior secondary French weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers junior secondary French without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});



test('junior French selected verb forms, pronouns, agreements, reading and oral limits', () => {
 const concept=(g,t,c)=>FRENCH_JSS_1_3_CONCEPT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const exam=(g,t,c)=>FRENCH_JSS_1_3_ASSESSMENT_ROWS.find(row=>key(row)===key([g,subject,t,c]));
 const mark=(g,t,c,pattern)=>assert.match(exam(g,t,c)[5],pattern);
 mark('JSS 1',1,1,/travaille, choisissons, parlez, finissent/);
 mark('JSS 1',1,2,/une, un, des, l'école, les affiches/);
 mark('JSS 1',1,3,/nouveau, nouvelle, nouveaux, nouvelles/);
 mark('JSS 1',1,4,/suis, as, sont, avez/);
 mark('JSS 1',2,1,/Il n'écoute pas la radio.*Elles n'ont pas d'affiches/);
 mark('JSS 1',2,2,/vas, faisons, fait, allez.*font/);
 mark('JSS 1',2,3,/deux heures et quart.*sept heures moins le quart.*at noon.*30 minutes/);
 assert.equal(10*60+30-10*60,30);
 mark('JSS 1',2,4,/tu vas lire.*elles vont écrire.*je ne vais pas dessiner/);
 mark('JSS 1',3,3,/tu as parlé, nous avons travaillé, elles ont regardé/);
 assert.match(concept('JSS 1',3,3)[4],/passé simple is a separate tense/);
 mark('JSS 2',1,1,/prends, viennent, lisons, prenez/);
 mark('JSS 2',1,2,/nous nous préparons, tu t'appelles, elles se présentent.*il ne se prépare pas/);
 mark('JSS 2',1,3,/Je la vois, Elle l'écoute, Nous les prenons, Tu ne le regardes pas/);
 mark('JSS 2',2,1,/j'ai fini, vous avez parlé, elle a pris, ils ont lu/);
 mark('JSS 2',2,2,/il est allé, elles sont venues, nous sommes parties, elle est allée/);
 mark('JSS 2',2,3,/partis, pris, prises, venues/);
 mark('JSS 2',2,4,/finissais, parlions, étiez, lisaient/);
 mark('JSS 2',2,5,/était, cherchait, a trouvé/);
 mark('JSS 3',1,1,/lisons, sont arrivées, était, parles/);
 mark('JSS 3',1,2,/était, lisais, est entrée, avons parlé/);
 mark('JSS 3',1,3,/parlerai, finirons, seront, iras/);
 mark('JSS 3',1,4,/qui, qu', qui, que/);
 mark('JSS 3',2,1,/Pourriez-vous me donner le texte.*Je voudrais des informations/);
 mark('JSS 3',2,2,/Ils regardent souvent les images.*Tu as bien lu le texte/);
 mark('JSS 3',3,5,/Ils sont venus, Je ne le regarde pas, une règle verte, Elle a écrit les lettres/);
 assert.match(concept('JSS 2',3,5)[11],/No audio or phonetic model/);
 assert.match(concept('JSS 3',3,4)[11],/teacher handles spoken models/);
 assert.ok(FRENCH_JSS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(FRENCH_JSS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===5));
});
