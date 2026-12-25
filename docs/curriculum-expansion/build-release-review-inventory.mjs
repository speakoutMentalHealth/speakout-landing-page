// Non-identifying review index for the frozen 25 December curriculum snapshot.
// This generator never imports or publishes records, or changes review flags.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  COURSE_PLANS, PATHWAY_COURSE_PLANS, WEEKLY_PLANS, getSubjectPathways,
  getSubjectWeeklyLesson, getIndependentAssessment, getWeeklyLesson
} from '../../js/community-curriculum-model.js';

export const reviewedRevision = 'f154188d7efca26504afb2aab2f59245d07d18b5';
const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
const headers = ['Grade', 'Subject', 'Pathway', 'Term', 'Linked weeks/objectives',
  'Independent questions', 'Independent marks', 'Official outcome mapping',
  'Protected educator record reference', 'Public release authorization'];
const rows = [];
const keys = new Set();
function add(plan, pathway, linked, questions, marks) {
  const key = JSON.stringify([plan.grade, plan.subject, pathway, plan.term]);
  assert.ok(!keys.has(key), 'Duplicate review key: ' + key);
  keys.add(key);
  rows.push([plan.grade, plan.subject, pathway, plan.term, linked, questions, marks,
    'UNVERIFIED', '', 'NOT RELEASED']);
}
for (const p of WEEKLY_PLANS) {
  const linked = p.weeks.reduce((sum, w) =>
    sum + ['M','L'].filter(strand => getWeeklyLesson(p.grade, p.term, w.week, strand)).length, 0);
  assert.equal(linked, 20);
  add({...p, subject: 'Core language and numeracy'}, '', linked, 'weekly practice', '');
}
const ordinary = COURSE_PLANS.filter(p => !getSubjectPathways(p.grade,p.subject).length);
assert.equal(COURSE_PLANS.length, 657);
assert.equal(ordinary.length, 594);
assert.equal(PATHWAY_COURSE_PLANS.length, 162);
for (const p of [...ordinary, ...PATHWAY_COURSE_PLANS]) {
  const pathway = p.pathway || null;
  const linked = p.weeks.filter(w => {
    const unit = getSubjectWeeklyLesson(p.grade,p.subject,p.term,w.week,pathway);
    assert.ok(unit && unit.id === w.lessonId, 'Missing or mismatched linked lesson');
    assert.equal(unit.pathway || null, pathway);
    return !!unit;
  }).length;
  const paper = getIndependentAssessment(p.grade,p.subject,p.term,pathway);
  assert.equal(linked, 10);
  assert.equal(paper.questions.length, 5);
  add(p, pathway || '', linked, paper.questions.length, paper.totalMarks ?? 'unscored observation');
}
assert.equal(rows.length, 801); // 45 core + 594 ordinary + 162 selectable terms.
assert.equal(rows.filter(r => r[2]).length, 162);
assert.equal(rows.filter(r => r[5] === 5).length, 756);
assert.equal(rows.reduce((sum, r) => sum + r[4], 0), 8460); // 900 core + 7560 non-core
const csv = [headers, ...rows].map(row => row.map(quote).join(',')).join('\n') + '\n';
const destination = new URL('./release-review-inventory-20261225.csv', import.meta.url);
if (process.argv.includes('--check')) {
  assert.equal(readFileSync(destination, 'utf8'), csv, 'Review inventory is stale');
} else {
  // Never silently overwrite an existing evidence template.
  writeFileSync(destination, csv, {flag: 'wx'});
}
console.log(JSON.stringify({reviewedRevision,rows: rows.length,coreTermPlans: 45,
  ordinaryNonCoreTermPlans: 594, selectableTermPlans: 162, independentPapers: 756,
  linkedWeeksAndCoreObjectives: 8460, releaseStatus: 'not released'}));
