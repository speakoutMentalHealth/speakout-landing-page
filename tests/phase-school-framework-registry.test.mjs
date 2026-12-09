import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SCHOOL_FRAMEWORK_REGISTRY as registry,summarizeHomeLearningCatalogue as summarize} from '../js/school-framework-registry.js';
test('separate frameworks and unresolved academic approvals',()=>{
 assert.deepEqual(registry.frameworks.map(f=>f.id),['ng','en']);
 assert.equal(registry.approval,'not-granted');
 const stages=registry.frameworks.flatMap(f=>f.stages);
 assert.equal(new Set(stages.map(s=>s.id)).size,stages.length);
 for(const s of stages){
  assert.equal(s.coverage,'not-audited');
  for(const id of s.sourceIds)assert.ok(registry.sources[id]);
 }
 assert.equal(stages.find(s=>s.id==='ng-primary').levels.length,6);
 assert.equal(stages.find(s=>s.id==='en-ks2').levels.length,4);
 for(const s of stages.filter(s=>s.id.endsWith('tertiary')))assert.deepEqual(s.levels,[]);
});
test('counts actual catalogue entries, not academic coverage',()=>{
 const catalog=JSON.parse(readFileSync(new URL('../data/home-learning-catalog.json',import.meta.url),'utf8'));
 const result=summarize(catalog);
 assert.equal(result.entries,catalog.resources.length);
 assert.equal(result.uniqueResourceUrls,new Set(catalog.resources.map(x=>x.resource_url)).size);
 assert.equal(Object.values(result.byReview).reduce((a,b)=>a+b,0),result.entries);
 assert.equal(result.curriculumCoverage,'not-audited');
});
test('rejects duplicate and malformed resources',()=>{
 const row={id:'one',resource_url:'test.html',review_status:'unreviewed'};
 assert.throws(()=>summarize({resources:[row,row]}));
 assert.throws(()=>summarize({resources:[{id:'x'}]}));
 assert.throws(()=>summarize({}));
});
