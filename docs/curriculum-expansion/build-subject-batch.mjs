/**
 * Build a subject-specific data module from distinctly authored pipe-delimited
 * source. No prose generation, registration, database access or publication.
 * Supports SS/JSS/Primary/Nursery classes; numerical labels mean SS only.
 */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURSE_OUTLINE_ROWS } from '../../js/community-course-data.js';

const key = r => r.slice(0,4).join('|');
const normalizeGrade = input => /^\d$/.test(input) ? 'SS '+input : input;
const allowed = new Set(COURSE_OUTLINE_ROWS.flatMap(([g,s,...terms])=>terms.flatMap((topics,t)=>topics.map((_,c)=>[g,s,t+1,c+1].join('|')))));

export function parseBatch(source,{subject,marks=8,teacherSuffix='All scenarios are fictional teaching examples; independent educator review required.'}){
 assert(typeof subject==='string'&&subject.trim(),'Specify exact subject from existing outline');
 assert(Number.isInteger(marks)&&marks>0&&marks<=20,'Specify positive, suitable assessment item marks');
 assert(typeof teacherSuffix==='string'&&teacherSuffix.trim(),'Explicit draft safety suffix required');
 const lines=source.split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#'));
 assert(lines.length,'No authored rows');
 const concepts=[],assessments=[],seen=new Set(),groups=new Map(),texts={explanation:new Set(),practice:new Set(),application:new Set(),assessment:new Set()};
 for(let i=0;i<lines.length;i++){
  const fields=lines[i].split('|').map(s=>s.trim());assert.equal(fields.length,13,'Expected 13 fields on data row '+(i+1));
  assert(fields.every(Boolean),'Blank field on data row '+(i+1));
  const [g,t,c,ex,eg,q,a,app,res,exam,mark,obj,note]=fields,prefix=[normalizeGrade(g),subject,Number(t),Number(c)],id=key(prefix);
  assert(allowed.has(id),'Unknown class/subject/term/cluster '+id);
  assert(!seen.has(id),'Duplicate class/subject/term/cluster '+id);seen.add(id);
  assert(ex.length>=150,'Thin concept explanation '+id);
  assert(q!==app&&exam!==q&&exam!==app,'Independent assessment/application must differ from practice '+id);
  for(const [n,value] of Object.entries({explanation:ex,practice:q,application:app,assessment:exam})){
   const normalized=value.toLowerCase().replace(/\s+/g,' ');
   assert(!texts[n].has(normalized),'Repeated '+n+' in '+id);texts[n].add(normalized);
  }
  const k=prefix.slice(0,2).join('|'),count=groups.get(k)||0;groups.set(k,count+1);
  concepts.push([...prefix,ex,eg,q,a,app,res,obj,note+' '+teacherSuffix]);
  assessments.push([...prefix,exam,mark,marks]);
 }
 assert([...groups.values()].every(n=>n===15),'Each included class–subject must have all 15 distinct concept clusters');
 return {concepts,assessments,report:{subject,completeCombinations:groups.size,conceptClusters:concepts.length,linkedWeekTarget:concepts.length*2,independentTermPaperTarget:groups.size*3,questions:assessments.length,reviewStatus:'educator-review-pending',publicationAllowed:false}};
}

export function makeModule(parsed,{prefix,sourcePath}){
 assert(/^[A-Z][A-Z0-9_]*$/.test(prefix),'Use an uppercase unique module export prefix');
 assert(sourcePath&&!sourcePath.includes('\n')&&!sourcePath.includes('\r'),'Source path required');
 return '// Original subject teaching and independent assessment draft; educator review pending. Generated from '+sourcePath+'.\n'+
 'export const '+prefix+'_CONCEPT_ROWS='+JSON.stringify(parsed.concepts)+';\n'+
 'export const '+prefix+'_ASSESSMENT_ROWS='+JSON.stringify(parsed.assessments)+';\n';
}
async function main(){
 const args=process.argv.slice(2), options={};
 while(args.length){const k=args.shift();assert(k.startsWith('--'),'Unexpected argument '+k);const v=args.shift();assert(v&&!v.startsWith('--'),'Missing value '+k);options[k.slice(2)]=v;}
 for(const k of ['source','subject','prefix','out'])assert(options[k],'Missing --'+k);
 const source=await readFile(resolve(options.source),'utf8');
 const parsed=parseBatch(source,{subject:options.subject,marks:options.marks?Number(options.marks):8,teacherSuffix:options.note||'All scenarios are fictional teaching examples; independent educator review required.'});
 const out=resolve(options.out);
 assert(basename(out).startsWith('community-course-')&&out.endsWith('-data.js'),'Use a distinct curriculum subject module filename');
 const contents=makeModule(parsed,{prefix:options.prefix,sourcePath:relative(process.cwd(),resolve(options.source))});
 await writeFile(out,contents,{flag:'wx'});
 console.log(JSON.stringify(parsed.report,null,2));
 console.log('Registration is deliberately separate. Inspect current branch and register this module only after content and offline tests pass.');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
