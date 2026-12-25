/** Deterministic build of the independently authored selectable pathway drafts.
 * No network, no content generation, no publication or account writes. */
import assert from 'node:assert/strict';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {parseBatch} from './build-subject-batch.mjs';

export const pathwayDefinitions=[
 ['hausa','Hausa','One Nigerian language'],
 ['igbo','Igbo','One Nigerian language'],
 ['yoruba','Yoruba','One Nigerian language'],
 ['christian-religious-studies','Christian Religious Studies','Christian Religious Studies or Islamic Studies (as applicable)'],
 ['islamic-studies','Islamic Studies','Christian Religious Studies or Islamic Studies (as applicable)']
];
const output=new URL('../../js/',import.meta.url);
const sourceRoot=new URL('./pathway-drafts/',import.meta.url);
export async function buildPathwayModules({check=false}={}){
 const modules=new Map(),imports=[],rows=[];
 for(const [id,label,subject] of pathwayDefinitions){
  const dir=new URL(id+'/',sourceRoot),batches=[];
  for(const file of (await readdir(dir)).filter(name=>name.endsWith('.tsv')).sort()){
   assert(/^(primary|jss|ss)-[1-6]-[1-6]\.tsv$/.test(file),'Unexpected pathway filename '+file);
   const source=await readFile(new URL(file,dir),'utf8');
   const {concepts,assessments}=parseBatch(source,{subject,teacherSuffix:'Selectable teaching draft only; independent qualified subject educator review required. No official curriculum alignment or approval is claimed.'});
   const stem='community-course-pathway-'+id+'-'+file.replace(/\.tsv$/,'')+'-data.js',binding='batch'+imports.length;
   const batch={concepts,assessments};
   const text='// Generated from docs/curriculum-expansion/pathway-drafts/'+id+'/'+file+'; educator review pending.\nexport const data={\nconcepts:[\n'+concepts.map(row=>JSON.stringify(row)).join(',\n')+'\n],\nassessments:[\n'+assessments.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n};\n';
   assert.equal(batch.concepts.length,batch.assessments.length);modules.set(stem,text);
   imports.push('import {data as '+binding+'} from "./'+stem+'";');batches.push(binding);
  }
  assert(batches.length,'Missing pathway sources '+id);
  rows.push('{id:'+JSON.stringify(id)+',label:'+JSON.stringify(label)+',subject:'+JSON.stringify(subject)+',concepts:['+batches.map(name=>'...'+name+'.concepts').join(',')+'],assessments:['+batches.map(name=>'...'+name+'.assessments').join(',')+']}');
 }
 modules.set('community-course-pathway-data.js','// Deterministic registry of separate, educator-review-pending pathway drafts.\n'+imports.join('\n')+'\nexport const PATHWAY_DATA=[\n'+rows.join(',\n')+'\n];\n');
 for(const [filename,data] of modules){const path=new URL(filename,output);if(check)assert.equal(await readFile(path,'utf8'),data,'Generated data differs: '+filename);else await writeFile(path,data,{flag:'wx'});}
 return [...modules.keys()];
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const check=process.argv.includes('--check');const keys=await buildPathwayModules({check});console.log((check?'Verified ':'Generated ')+keys.length+' pathway data modules.');
}
