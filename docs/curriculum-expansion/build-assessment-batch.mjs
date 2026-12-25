/** Compile original independent assessment-only drafts for existing complete courses. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURSE_OUTLINE_ROWS, COURSE_CONCEPT_ROWS } from '../../js/community-course-data.js';

const key = r => r.slice(0,4).join('|');
const allowed = new Set(COURSE_OUTLINE_ROWS.flatMap(([g,s,...terms])=>terms.flatMap((topics,t)=>topics.map((_,c)=>[g,s,t+1,c+1].join('|')))));
const concepts = new Map(COURSE_CONCEPT_ROWS.map(r=>[key(r),r]));
const canonical = s => s.trim().toLowerCase().replace(/\s+/gu,' ');

/** Only historic core science concept rows; never generate or replace lessons. */
export function parseAssessmentBatch(source,{subject}){
 assert(subject && typeof subject==='string','Specify exact existing subject');
 const rows=[],seen=new Set(),questions=new Set(),counts=new Map();
 for(const line of source.split(/\r?\n/u).filter(l=>l.trim()&&!l.startsWith('#'))){
  const fields=line.split('|').map(s=>s.trim());
  assert.equal(fields.length,5,'Expected five fields: grade, term, cluster, question, marking');
  assert(fields.every(Boolean),'Empty item field');
  const [grade,t,c,question,marking]=fields;
  const row=[grade,subject,Number(t),Number(c),question,marking,8],id=key(row);
  assert(allowed.has(id)&&concepts.has(id),'No matching historic course concept '+id);
  assert(!seen.has(id),'Duplicate exact item key '+id);seen.add(id);
  const normalized=canonical(question),concept=concepts.get(id);
  assert(!questions.has(normalized),'Repeated question '+id);questions.add(normalized);
  assert(concept.slice(6,10).every(s=>canonical(s)!==normalized),'Question duplicates weekly activity '+id);
  assert(question.length>=30&&marking.length>=40,'Insufficient question or marking detail '+id);
  const marks=[...marking.matchAll(/\(([1-8])\)/gu)].map(m=>Number(m[1]));
  assert.equal(marks.reduce((sum,m)=>sum+m,0),8,'Marking allocation must sum to eight '+id);
  assert(marks.length>=2,'Marking guide requires separate credit criteria '+id);
  const pair=[grade,subject].join('|');counts.set(pair,(counts.get(pair)||0)+1);
  rows.push(row);
 }
 assert(rows.length>0&&[...counts.values()].every(n=>n===15),'Each class must have 15 items across all three terms');
 return rows;
}
export function assessmentModule(rows,{prefix,sourcePath}){
 assert(/^[A-Z][A-Z0-9_]*$/u.test(prefix),'Unique uppercase export prefix required');
 assert(sourcePath && !/[\r\n]/u.test(sourcePath),'Source path required');
 return '// Original independent assessment draft only; educator review pending. Generated from '+sourcePath+'.\nexport const '+prefix+'_ASSESSMENT_ROWS='+JSON.stringify(rows)+';\n';
}
async function main(){
 const [source,subject,prefix,out]=process.argv.slice(2);
 assert(source&&subject&&prefix&&out,'Usage: node build-assessment-batch.mjs source subject prefix output');
 assert(basename(out).startsWith('community-course-')&&out.endsWith('-data.js'),'Use a distinct curriculum data module');
 const rows=parseAssessmentBatch(await readFile(source,'utf8'),{subject});
 await writeFile(out,assessmentModule(rows,{prefix,sourcePath:relative(process.cwd(),resolve(source))}),{flag:'wx'});
 console.log(JSON.stringify({subject,questions:rows.length,independentTermPapers:rows.length/5,reviewStatus:'educator-review-pending',publicationAllowed:false}));
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) await main();
