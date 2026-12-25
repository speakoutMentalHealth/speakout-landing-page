import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseBatch,makeModule } from './build-subject-batch.mjs';
const original=await readFile(new URL('./visual-arts.tsv',import.meta.url),'utf8');
const options={subject:'Visual Arts',marks:8,teacherSuffix:'Paper-only original concept studies; independent educator review required.'};
test('builder verifies 45 authored clusters, 90 weeks and 9 independent papers',()=>{
 const p=parseBatch(original,options);assert.equal(p.report.completeCombinations,3);assert.equal(p.report.linkedWeekTarget,90);assert.equal(p.report.independentTermPaperTarget,9);assert.equal(p.report.publicationAllowed,false);
 assert.equal(p.concepts.length,45);assert.equal(p.assessments.length,45);
});
test('builder rejects incomplete classes and duplicate rows',()=>{
 const rows=original.trim().split('\n');assert.throws(()=>parseBatch(rows.slice(0,-1).join('\n'),options),/all 15/);
 assert.throws(()=>parseBatch([...rows,rows[1]].join('\n'),options),/Duplicate/);
});
test('builder rejects formulaic duplicate explanations and identical exam/practice',()=>{
 const rows=original.trim().split('\n'),r1=rows[1].split('|'),r2=rows[2].split('|');r2[3]=r1[3];
 const repeated=[...rows];repeated[2]=r2.join('|');assert.throws(()=>parseBatch(repeated.join('\n'),options),/Repeated explanation/);
 const same=[...rows];r1[9]=r1[5];same[1]=r1.join('|');assert.throws(()=>parseBatch(same.join('\n'),options),/Independent assessment/);
});
test('builder refuses unknown grade or outline and short teaching text',()=>{
 const rows=original.trim().split('\n'),r=rows[1].split('|');r[0]='SS 9';rows[1]=r.join('|');assert.throws(()=>parseBatch(rows.join('\n'),options),/Unknown/);
 const short=original.trim().split('\n'),s=short[1].split('|');s[3]='Too short';short[1]=s.join('|');assert.throws(()=>parseBatch(short.join('\n'),options),/Thin/);
});
test('deterministic generated module contains authored arrays and no publication behavior',()=>{
 const p=parseBatch(original,options);
 const content=makeModule(p,{prefix:'VISUAL_ARTS',sourcePath:'docs/curriculum-expansion/visual-arts.tsv'});
 assert.match(content,/export const VISUAL_ARTS_CONCEPT_ROWS=/);assert.match(content,/export const VISUAL_ARTS_ASSESSMENT_ROWS=/);
 assert.throws(()=>makeModule(p,{prefix:'bad prefix',sourcePath:'file'}),/prefix/);
});
