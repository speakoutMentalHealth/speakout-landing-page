import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {FRAMEWORKS,classroomSelection,subjectStructure,classroomResources} from "../js/digital-school-model.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const catalog=JSON.parse(read("data/home-learning-catalog.json"));
test("all registered frameworks, stages and classes are navigable without invented class equivalence",()=>{
 for(const f of FRAMEWORKS)for(const stage of f.stages){
  for(const level of stage.levels.length?stage.levels:[""]){
   const sel=classroomSelection(f.id,stage.id,level);assert.ok(sel);
   const resources=classroomResources(sel,catalog);
   if(f.id==="en"||stage.id==="ng-tertiary"){assert.equal(resources.length,0);assert.equal(subjectStructure(sel).subjects.length,0);}
   else assert.ok(subjectStructure(sel).subjects.length);
  }
 }
 assert.equal(classroomSelection("ng","en-ks1","Year 1"),null);
 assert.equal(classroomSelection("ng","ng-primary","Primary 7"),null);
 assert.equal(classroomSelection("ng","ng-tertiary","100 Level"),null);
});
test("national subject framework is reused with only group-level draft resource associations",()=>{
 const sel=classroomSelection("ng","ng-primary","Primary 2");
 assert.ok(subjectStructure(sel).subjects.some(s=>s.name==="English Studies"));
 const list=classroomResources(sel,catalog,"Mathematics");
 assert.equal(list.length,1);assert.equal(list[0].level,"Primary 1–3");
 assert.match(list[0].status,/not certified/);
 assert.equal(classroomResources(sel,catalog,"Digital Technologies").length,0);
 const senior=classroomSelection("ng","ng-ss","SS 2");
 assert.equal(classroomResources(senior,catalog,"General Mathematics")[0].level,"SS 1–3");
 assert.ok(subjectStructure(senior).subjects.some(s=>s.name==="Science"));
});
test("resource list excludes unsafe URLs, retired resources and duplicates; known destinations exist",()=>{
 const sel=classroomSelection("ng","ng-primary","Primary 1");
 const orig=catalog.resources.find(x=>x.id==="primary-1-3-maths");
 assert.equal(classroomResources(sel,{resources:[orig,orig,{...orig,id:"bad",resource_url:"javascript:alert(1)"},{...orig,id:"retired",review_status:"retired"}]}).length,1);
 for(const f of FRAMEWORKS)for(const s of f.stages)for(const l of s.levels){
  for(const item of classroomResources(classroomSelection(f.id,s.id,l),catalog))assert.ok(existsSync(new URL("../"+item.url,import.meta.url)));
 }
});
test("page uses accessible selectors, static catalogue and existing public navigation",()=>{
 const page=read("digital-subject.html"),js=read("js/digital-school.js");
 for(const id of ["subjectTitle","subjectBack","topicSearch","resourceStatus"])assert.match(page,new RegExp('id="'+id+'"'));assert.match(read("education-pathways.html"),/digital-classroom.html\?framework=ng&amp;stage=ng-primary/);assert.match(read("digital-school.html"),/href="community-curriculum.html"/);assert.match(read("js/education-classroom-landing.js"),/location.replace\(new URL\("community-curriculum.html"/);
 assert.match(page,/role="status" aria-live="polite"/);
 assert.match(js,/fetch\("data\/home-learning-catalog.json"\)/);
 assert.doesNotMatch(js,/firebase|innerHTML|localStorage/);
 assert.match(read("national-curriculum.html"),/href="digital-school.html"/);
 assert.match(read("home-learning.html"),/href="digital-school.html"/);
 for(const [,url] of page.matchAll(/href="([^"]+)"/g))if(!url.startsWith("#")&&!url.startsWith("https:"))assert.ok(existsSync(new URL("../"+url,import.meta.url)),url);
});
