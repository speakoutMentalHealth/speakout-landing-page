import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePack,sectionMarkdown } from './validate.mjs';
const source=JSON.parse(readFileSync(new URL('./resources.json',import.meta.url),'utf8'));
const mutate=fn=>{const p=structuredClone(source);fn(p);return p;};
test('all six sections, 24 unique resources and 72 paired checks',()=>{const r=validatePack(source);assert.equal(r.resources,24);assert.equal(r.formativeChecks,72);assert.equal(r.publicationAllowed,false);});
test('rejects public state, approved review, or publication permission at either level',()=>{
 for(const fn of [p=>p.status='published',p=>p.publicationAllowed=true,p=>p.reviewStatus='approved',p=>p.sections[0].resources[0].status='active',p=>p.sections[0].resources[0].publicationAllowed=true])assert.throws(()=>validatePack(mutate(fn)));
});
test('rejects missing content, duplicate identity, wrong section, unknown refs, unsafe markup and hidden fields',()=>{
 for(const fn of [p=>p.sections.pop(),p=>p.sections[0].resources.pop(),p=>p.sections[0].resources[1].id=p.sections[0].resources[0].id,p=>p.sections[0].resources[0].kind='course',p=>p.sections[0].referenceIds.push('unknown'),p=>p.sections[0].resources[0].body[0]='<script>alert(1)</script>',p=>p.sections[0].resources[0].price=100,p=>p.sections[0].resources[0].checks.pop(),p=>p.references.nerdc.url='https://example.com'])assert.throws(()=>validatePack(mutate(fn)));
});
test('all printable section copies retain draft notices, content, activities and answer keys',()=>{
 for(const s of source.sections){const md=sectionMarkdown(s,source);assert.match(md,/DRAFT — NOT APPROVED FOR PUBLICATION/);for(const r of s.resources){assert(md.includes(r.id));assert(md.includes(r.activity));for(const q of r.checks)assert(md.includes(q.answer));}}
});
test('independently recalculates numerical examples and answer keys',()=>{
 assert.equal(4+3,7);assert.equal(12-7,5);assert.equal(5*120,600);assert.equal(8*120+300,1260);
 const planned=[2500,3000,1000,500].reduce((a,b)=>a+b,0);const actual=[2700,2800,1200,500].reduce((a,b)=>a+b,0);
 assert.equal(planned,7000);assert.equal(actual,7200);assert.equal(10000-actual,2800);
 const find=id=>source.sections.flatMap(s=>s.resources).find(r=>r.id.endsWith(id+'-v1'));
 const fractions=find('fraction-market').checks.map(x=>x.answer);assert.match(fractions[0],/7\/12/);assert.match(fractions[1],/5\/12/);
 const rates=find('ratio-and-rate').checks.map(x=>x.answer);assert.match(rates[1],/600/);assert.match(rates[2],/1,260/);
 const budget=find('spreadsheet-budget').checks.map(x=>x.answer);assert.match(budget[0],/7,000/);assert.match(budget[1],/7,200/);assert.match(budget[2],/2,800/);
});
