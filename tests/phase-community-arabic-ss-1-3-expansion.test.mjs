import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { ARABIC_SS_1_3_CONCEPT_ROWS, ARABIC_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-arabic-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Arabic';
const key = row => row.slice(0, 4).join('|');
const note = 'Original Modern Standard Arabic draft. Fluent qualified Nigerian Arabic educator must verify Arabic forms, diacritics, pronunciation models and age-appropriate local delivery before release.';

test('SS 1–3 Arabic source matches the runtime and every existing outline key for these grades', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/arabic-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, ARABIC_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, ARABIC_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(ARABIC_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(ARABIC_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all SS 1–3 Arabic weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers SS 1–3 Arabic without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});

test('senior Arabic draft preserves syntax, inference and numeracy in its model answers', () => {
  const byKey = new Map(ARABIC_SS_1_3_CONCEPT_ROWS.map(row => [key(row), row]));
  const row = (grade, term, cluster) => byKey.get(key([grade, subject, term, cluster]));
  assert.match(row('SS 1', 1, 1)[4], /أَخَذَ.*سُئِلَ.*سَمَاء/);
  assert.match(row('SS 1', 2, 1)[4], /قَرَأَ الطُّلَّابُ.*الطُّلَّابُ قَرَؤُوا/);
  assert.match(row('SS 2', 1, 3)[4], /دَفَاتِرُ جَدِيدَةٌ.*مُعَلِّمُونَ جُدُدٌ/);
  assert.match(row('SS 3', 2, 5)[8], /فَتَحَ الْحِوَارُ بَابًا جَدِيدًا/);
  const marking = (grade, term, cluster) => ARABIC_SS_1_3_ASSESSMENT_ROWS.find(row => key(row) === key([grade, subject, term, cluster]))[5];
  assert.equal(8 - 5, 3);
  assert.equal(12 - 9, 3);
  assert.match(marking('SS 2', 3, 2), /8 − 5 = 3 remaining/);
  assert.match(marking('SS 3', 3, 1), /12 − 9 = 3/);
  assert.match(marking('SS 3', 3, 5), /proposal rather than completed visit/);
});
