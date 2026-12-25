import test from 'node:test';
import assert from 'node:assert/strict';
import { report } from '../docs/curriculum-expansion/audit-pathway-drafts.mjs';
import { getSubjectWeeklyLesson, getIndependentAssessment } from '../js/community-curriculum-model.js';

test('draft pathways have distinct source coverage with separate runtime linkage', () => {
  const hausa = report.byTrack.find(row => row.track === 'hausa');
  assert.equal(report.originalCombinedBaselineKeys, 21);
  assert.equal(report.runtimeLinkedWeeklyUnits,1620);
  assert.equal(report.runtimeLinkedTermPapers,162);
  assert.equal(hausa.plannedCombinations, 12);
  assert.equal(hausa.runtimeLinkedWeeklyUnits,360);
  assert.equal(hausa.runtimeLinkedTermPapers,36);
  assert.ok(['Primary 1', 'Primary 2', 'Primary 3'].every(grade => hausa.grades.includes(grade)));
  assert.equal(hausa.draftTermPapers, hausa.grades.length * 3);
  assert.equal(hausa.draftWeeklyUnitTargets, hausa.grades.length * 30);
  assert.equal(getSubjectWeeklyLesson('Primary 1', 'Hausa', 1, 1), undefined);
  assert.equal(getIndependentAssessment('Primary 1', 'Hausa', 1), null);
});
