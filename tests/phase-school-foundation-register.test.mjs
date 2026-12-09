import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const registry=JSON.parse(readFileSync(new URL('../docs/school-foundation-register.json',import.meta.url),'utf8'));
const modules=registry.modules;
const ids=new Set(modules.map(m=>m.id));
test('covers all agreed foundation domains with distinct stable IDs',()=>{
 assert.equal(registry.version,1);
 assert.equal(registry.status,'architecture-register-only');
 assert.equal(registry.defaultCurriculum,'ng');
 assert.deepEqual(registry.optionalCurricula,['en']);
 assert.equal(ids.size,modules.length);
 for(const id of ["identity","institutions","curriculum","content","records","digital-school","academy","library","exams","playground","volunteers","offline","community","textbooks","tv","kiddies-tv","wellbeing","labs","ai","opportunities","finance","partnerships","admin"])assert.ok(ids.has(id),id);
});
test('dependency graph is resolvable and acyclic',()=>{
 const map=new Map(modules.map(m=>[m.id,m]));
 function visit(id,ancestors=new Set()){
  assert.ok(map.has(id),id);
  assert.ok(!ancestors.has(id),'Circular dependency: '+id);
  for(const dep of map.get(id).dependencies)visit(dep,new Set([...ancestors,id]));
 }
 for(const id of ids)visit(id);
});
test('baseline paths exist and no readiness is implied',()=>{
 for(const m of modules){
  assert.ok(m.next.trim(),m.id);
  assert.equal(m.status,m.evidence.length?'source-identified':'planned');
  for(const p of m.evidence){
   assert.ok(!p.startsWith('/')&&!p.includes('..'),p);
   assert.ok(existsSync(new URL('../'+p,import.meta.url)),p);
  }
  assert.deepEqual(m.acceptance,{contract:false,integrated:false,testsVerified:false,stagingVerified:false,operationallyApproved:false});
 }
});
