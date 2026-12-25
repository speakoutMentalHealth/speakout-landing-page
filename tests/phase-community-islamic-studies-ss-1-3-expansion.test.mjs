import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { ISLAMIC_STUDIES_SS_1_3_CONCEPT_ROWS, ISLAMIC_STUDIES_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-islamic-studies-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Islamic Studies';
const key = row => row.slice(0, 4).join('|');
const note = 'Original paraphrases and candidate Islamic Studies source analysis only; no protected quotations, ritual instructions, rulings, forced devotion, personal belief assessment or claims of teacher approval. Independent qualified Nigerian Islamic Studies educator, fluent language specialist and cultural/accessibility/safeguarding review required.';

test('senior secondary Islamic Studies source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/islamic-studies-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, ISLAMIC_STUDIES_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, ISLAMIC_STUDIES_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(ISLAMIC_STUDIES_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(ISLAMIC_STUDIES_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary Islamic Studies weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary Islamic Studies without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});







test('Islamic Studies source-specific factual distinctions, review arithmetic and boundaries', () => {
 const concept=(g,t,c)=>ISLAMIC_STUDIES_SS_1_3_CONCEPT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
 const exam=(g,t,c)=>ISLAMIC_STUDIES_SS_1_3_ASSESSMENT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
 assert.match(concept('SS 1',1,1)[4],/Hadith are reports attributed to the Prophet/);
 assert.match(concept('SS 1',2,1)[4],/shahadah.*salat.*zakat.*sawm.*hajj.*Hadith of Gabriel.*Sahih Muslim/);
 assert.match(concept('SS 1',2,2)[4],/4:135.*5:8/);
 assert.match(concept('SS 1',3,1)[4],/Mecca to Yathrib, later known as Medina, in 622 CE/);
 assert.match(concept('SS 2',1,3)[4],/text \(matn\).*chain of transmission \(isnad\)/);
 assert.match(concept('SS 2',2,5)[4],/avoid issuing binding directions/);
 assert.match(concept('SS 3',2,5)[4],/4:135, 5:8 and 16:90/);
 assert.match(exam('SS 3',3,4)[5],/Hadith report in Sahih Muslim/);
 assert.deepEqual([20/25*100,25-20],[80,5]); assert.match(exam('SS 1',3,5)[5],/80 percent and five open/);
 assert.deepEqual([15/20*100,20-15],[75,5]); assert.match(exam('SS 2',3,5)[5],/75 percent and five open/);
 assert.deepEqual([54/60*100,60-54],[90,6]); assert.match(exam('SS 3',3,5)[5],/90 percent and six open/);
 assert.ok(ISLAMIC_STUDIES_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(ISLAMIC_STUDIES_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
