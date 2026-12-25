import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../js/community-course-data.js';
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from '../js/community-course-expansion-data.js';
import { CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_CONCEPT_ROWS, CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_ASSESSMENT_ROWS } from '../js/community-course-christian-religious-studies-ss-1-3-data.js';
import { getSubjectPlan, getSubjectWeeklyLesson, getIndependentAssessment, SUBJECT_WEEKLY_UNITS } from '../js/community-curriculum-model.js';
import { parseBatch } from '../docs/curriculum-expansion/build-subject-batch.mjs';

const subject = 'Christian Religious Studies';
const key = row => row.slice(0, 4).join('|');
const note = 'Original paraphrase and candidate passage analysis only; no protected quotations, compulsory devotion, doctrine certification, personal belief assessment or claims of teacher approval. Independent qualified Nigerian Christian Religious Studies educator, cultural and accessibility/safeguarding review required.';

test('senior secondary Christian Religious Studies source matches the runtime and every existing SS 1–3 outline key', async () => {
  const source = await readFile(new URL('../docs/curriculum-expansion/christian-religious-studies-ss-1-3.tsv', import.meta.url), 'utf8');
  const draft = parseBatch(source, { subject, marks: 8, teacherSuffix: note });
  assert.deepEqual(draft.concepts, CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_CONCEPT_ROWS);
  assert.deepEqual(draft.assessments, CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_ASSESSMENT_ROWS);
  const expected = COURSE_OUTLINE_ROWS.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0]))
    .flatMap(([grade, label, ...terms]) => terms.flatMap((topics, t) => topics.map((_, c) => key([grade, label, t + 1, c + 1]))));
  assert.equal(expected.length, 45);
  assert.deepEqual(CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_CONCEPT_ROWS.map(key), expected);
  assert.deepEqual(CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_ASSESSMENT_ROWS.map(key), expected);
});

test('all senior secondary Christian Religious Studies weeks link to their actual outline and distinct exam banks', () => {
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

test('curriculum registers senior secondary Christian Religious Studies without duplicating global lesson, cluster or assessment keys', () => {
  const concepts = [...COURSE_CONCEPT_ROWS, ...EXPANSION_CONCEPT_ROWS];
  assert.equal(concepts.filter(row => row[1] === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row[0])).length, 45);
  assert.equal(new Set(concepts.map(key)).size, concepts.length);
  assert.equal(new Set(EXPANSION_ASSESSMENT_ROWS.map(key)).size, EXPANSION_ASSESSMENT_ROWS.length);
  assert.equal(new Set(SUBJECT_WEEKLY_UNITS.map(row => row.id)).size, SUBJECT_WEEKLY_UNITS.length);
  assert.equal(SUBJECT_WEEKLY_UNITS.filter(row => row.subject === subject && ['SS 1', 'SS 2', 'SS 3'].includes(row.grade)).length, 90);
});







test('CRS source distinctions, fictional review counts and qualified contextual boundaries', () => {
 const concept=(g,t,c)=>CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_CONCEPT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
 const exam=(g,t,c)=>CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_ASSESSMENT_ROWS.find(r=>key(r)===key([g,subject,t,c]));
 assert.match(concept('SS 1',1,1)[4],/Christian traditions differ in some Old Testament books/);
 assert.match(concept('SS 1',1,3)[4],/Luke 10:25–37.*Samaritan/);
 assert.match(concept('SS 1',3,1)[4],/Acts 2:42–47.*Acts 4:32–35/);
 assert.match(concept('SS 1',3,3)[4],/1 Corinthians 12:12–27.*Acts 2:42–47/);
 assert.match(exam('SS 1',3,4)[5],/1 Corinthians 12:12–27 reference/);
 assert.deepEqual([16/20*100,20-16],[80,4]); assert.match(exam('SS 1',3,5)[5],/80 percent and four open/);
 assert.match(concept('SS 2',1,4)[4],/Mark 4:1–20.*sower.*explanation/);
 assert.match(concept('SS 2',1,1)[4],/Jewish communities interpret their scriptures on their own terms/);
 assert.match(concept('SS 2',2,3)[4],/should not be inferred from an isolated reader/);
 assert.match(concept('SS 3',1,3)[4],/Translation represents meaning.*edition/);
 assert.match(concept('SS 3',1,5)[4],/body metaphor in 1 Corinthians 12:12–27/);
 assert.match(exam('SS 3',3,4)[5],/1 Corinthians 12:12–27/);
 assert.deepEqual([30/40*100,40-30],[75,10]); assert.match(exam('SS 3',3,5)[5],/75 percent and ten open/);
 assert.ok(CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_CONCEPT_ROWS.every(r=>r[11].endsWith(note)));
 assert.ok(CHRISTIAN_RELIGIOUS_STUDIES_SS_1_3_ASSESSMENT_ROWS.every(r=>r[6]===8));
});
