import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { COURSE_OUTLINE_ROWS } from '../../js/community-course-data.js';
import {getSubjectWeeklyLesson,getIndependentAssessment} from '../../js/community-curriculum-model.js';
import { parseBatch } from './build-subject-batch.mjs';

const languages = 'One Nigerian language';
const religion = 'Christian Religious Studies or Islamic Studies (as applicable)';
const tracks = new Map([
  ['hausa', languages],
  ['igbo', languages],
  ['yoruba', languages],
  ['christian-religious-studies', religion],
  ['islamic-studies', religion],
]);
const directory = new URL('./pathway-drafts/', import.meta.url);
const coverage = new Map();
const explanations = new Set();
const exams = new Set();

for (const [track, subject] of tracks) {
  const folder = new URL(track + '/', directory);
  let names;
  try {
    names = await readdir(folder);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    names = [];
  }

  const grades = new Set();
  for (const name of names.filter(name => name.endsWith('.tsv')).sort()) {
    const references = new URL(name.replace(/\.tsv$/, '-references.md'), folder);
    assert((await stat(references)).size > 0, 'Empty reference notes: ' + references.pathname);
    const text = await readFile(new URL(name, folder), 'utf8');
    const { concepts, assessments } = parseBatch(text, { subject });
    for (const grade of new Set(concepts.map(row => row[0]))) {
      assert(!grades.has(grade), 'Duplicate draft combination: ' + track + ' ' + grade);
      grades.add(grade);
    }
    for (const row of concepts) {
      assert(!explanations.has(row[4]), 'Repeated teaching text: ' + track + ' ' + row.slice(0, 4));
      explanations.add(row[4]);
    }
    for (const row of assessments) {
      assert(!exams.has(row[4]), 'Repeated independent question: ' + track + ' ' + row.slice(0, 4));
      exams.add(row[4]);
      assert.match(row[5], /^8 marks:/, 'Expected marked independent answer');
    }
  }
  coverage.set(track, grades);
}

const baselineKeys = COURSE_OUTLINE_ROWS.filter(([, subject]) => [...tracks.values()].includes(subject));
const allTracksAuthored = baselineKeys.filter(([grade, subject]) =>
  [...tracks].filter(([, parent]) => parent === subject).every(([track]) => coverage.get(track).has(grade)),
);
const byTrack = [...tracks].map(([track, subject]) => {
  const grades = [...coverage.get(track)];
  let runtimeLinkedWeeklyUnits=0,runtimeLinkedTermPapers=0;
  for(const grade of grades)for(let term=1;term<=3;term++){
    for(let week=1;week<=10;week++)if(getSubjectWeeklyLesson(grade,subject,term,week,track))runtimeLinkedWeeklyUnits++;
    if(getIndependentAssessment(grade,subject,term,track))runtimeLinkedTermPapers++;
  }
  return {
    track, subject, grades,runtimeLinkedWeeklyUnits,runtimeLinkedTermPapers,
    authoredCombinations: grades.length,
    plannedCombinations: baselineKeys.filter(row => row[1] === subject).length,
    draftWeeklyUnitTargets: grades.length * 30,
    draftTermPapers: grades.length * 3,
  };
});
const report = {
  originalCombinedBaselineKeys: baselineKeys.length,
  baselineKeysWithAllAlternativeDrafts: allTracksAuthored.length,
  runtimeLinkedWeeklyUnits: byTrack.reduce((n,row)=>n+row.runtimeLinkedWeeklyUnits,0),
  runtimeLinkedTermPapers: byTrack.reduce((n,row)=>n+row.runtimeLinkedTermPapers,0),
  byTrack,
};
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(report, null, 2));
export { report };
