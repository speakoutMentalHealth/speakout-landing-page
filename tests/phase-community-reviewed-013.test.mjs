import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {getLesson,LESSONS} from '../js/community-curriculum-model.js';
import {reviewedLessonIds,isReviewedLesson,loadReviewedLesson,renderReviewedLesson} from '../js/community-reviewed-lessons-013.js';
const expectedFields=['title','objective','starter','notes','nigerianExample','illustration','workedSteps','misconceptionAndCorrection','guidedPractice','independentPractice','revisionAndHomework','safety','visuals','rows','tables'];
test('735 reviewed learner editions map to existing unique curriculum IDs',async()=>{
 assert.equal(LESSONS.length,9422);
 assert.equal(reviewedLessonIds.length,735);
 assert.equal(new Set(reviewedLessonIds).size,735);
 assert.equal(await loadReviewedLesson('__proto__'),null);
 const files=readdirSync(new URL('../js/community-reviewed-013/',import.meta.url));
 assert.equal(files.length,82);
 let seen=0,visuals=0,tables=0;
 for(const id of reviewedLessonIds){
  assert.ok(getLesson(id),id);
  const lesson=await loadReviewedLesson(id);
  assert.deepEqual(Object.keys(lesson).sort(),[...expectedFields].sort(),id);
  for(const field of expectedFields.slice(0,11))assert.ok(lesson[field].trim(),id+' '+field);
  for(const name of expectedFields.slice(11))assert.ok(Array.isArray(lesson[name]),id+' '+name);
  if(lesson.rows.length)assert.equal(lesson.rows.reduce((n,r)=>n+r.count,0),lesson.visuals.length,id);
  for(const img of lesson.visuals){
   assert.match(img.svg,/<svg\b/);assert.doesNotMatch(img.svg,/<(?:script|foreignObject|iframe|image)\b|\s(?:on\w+|href|src)\s*=|url\s*\(/i);visuals++;
  }
  for(const table of lesson.tables){assert.ok(table.rows.length);tables++;}
  seen++;
 }
 assert.equal(seen,735);assert.equal(visuals,1540);assert.equal(tables,70);
 const unrelated=LESSONS.find(item=>!isReviewedLesson(item.id));assert.ok(unrelated);assert.equal(await loadReviewedLesson(unrelated.id),null);
});
test('reviewed modules are explicitly available to the opt-in public offline download',()=>{
 const sw=readFileSync(new URL('../community-sw.js',import.meta.url),'utf8');
 assert.match(sw,/js\/community-reviewed-lessons-013\.js/);
 for(const file of readdirSync(new URL('../js/community-reviewed-013/',import.meta.url)))assert.ok(sw.includes('js/community-reviewed-013/'+file),file);
 assert.match(sw,/REVIEWED_QUERY='\?v=20261230-reviewed013'/);
 for(const file of ['community-classroom','community-curriculum']){
  const js=readFileSync(new URL('../js/'+file+'.js',import.meta.url),'utf8');
  assert.match(js,/isReviewedLesson\(item.id\)/);assert.match(js,/loadReviewedLesson\(item.id\)/);assert.match(js,/renderReviewedLesson\(/);
 }
});
test('rendering is text-safe and stages keep independent work separate', async()=>{
 const old=globalThis.document;
 const make=tag=>({tag,children:[],textContent:'',append(...nodes){this.children.push(...nodes);}});
 globalThis.document={createElement:make};
 try{
  for(const id of reviewedLessonIds){
   const lesson=await loadReviewedLesson(id),all=make('article');
   renderReviewedLesson(all,lesson);
   const flatten=n=>[n,...n.children.flatMap(flatten)];
   const headings=flatten(all).filter(n=>n.tag==='h2').map(n=>n.textContent);
   for(const heading of ['Learning objective','Before you begin','Understand the idea','Nigerian example','Illustration or diagram','Work through the reasoning','Common mistake and correction','Guided practice','Independent practice','Revision and homework'])assert.ok(headings.includes(heading),id+' '+heading);
   const practice=make('article');renderReviewedLesson(practice,lesson,2);
   assert.ok(flatten(practice).some(n=>n.textContent===lesson.independentPractice||lesson.independentPractice.includes(n.textContent)&&n.textContent.length>30));
   assert.ok(!flatten(practice).some(n=>n.textContent==='Work through the reasoning'));
  }
 }finally{globalThis.document=old;}
});
