import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { ARABIC_LANGUAGE_JSS_1_3_CONCEPT_ROWS, ARABIC_LANGUAGE_JSS_1_3_ASSESSMENT_ROWS } from '../js/community-course-arabic-language-jss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Arabic Language';
const key = row => row.slice(0, 4).join('|');
const note = 'Original Modern Standard Arabic draft. Fluent qualified Nigerian Arabic educator must verify Arabic forms, diacritics, pronunciation models and age-appropriate local delivery before release.';

test('JSS 1–3 Arabic Language source matches the runtime and every existing outline key for these grades', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/arabic-language-jss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, ARABIC_LANGUAGE_JSS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, ARABIC_LANGUAGE_JSS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(ARABIC_LANGUAGE_JSS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(ARABIC_LANGUAGE_JSS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all JSS 1–3 Arabic Language weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers JSS 1–3 Arabic Language without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['JSS 1', 'JSS 2', 'JSS 3'].includes(row.grade)).length, 90);
});

test('JSS Arabic examples retain context, dual forms and independent editing stimuli', () => {
  const byKey = new Map(ARABIC_LANGUAGE_JSS_1_3_CONCEPT_ROWS.map(row => [key(row), row]));
  const row = (grade, term, cluster) => byKey.get(key([grade, subject, term, cluster]));
  assert.match(row('JSS 1', 1, 3)[4], /proper name.*possessive suffix.*iḍāfa/);
  assert.match(row('JSS 1', 2, 3)[5], /لَمْ أَزُرِ/);
  assert.match(row('JSS 2', 1, 3)[4], /ـانِ.*ـيْنِ/);
  assert.match(row('JSS 2', 2, 1)[4], /لِأَنَّ.*بَيْنَمَا.*لِذَلِكَ/);
  assert.match(row('JSS 3', 1, 1)[4], /كَتَبَ.*كُتُب/);
  assert.match(row('JSS 3', 1, 4)[4], /عَيْن.*eye.*natural spring/);
  assert.match(ARABIC_LANGUAGE_JSS_1_3_ASSESSMENT_ROWS.at(-1)[4], /نُورٍ صَبَاحًا/);
});
