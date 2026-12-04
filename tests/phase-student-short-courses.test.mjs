import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ids=["reading-confidence","maths-everyday","study-strategies","research-writing"];
test("four separate original courses each include four substantive lessons, examples, activities and self-checks",()=>{
 const index=read("pages/student-short-courses.html");
 assert.match(read("pages/student-learning.html"),/href="student-short-courses\.html"/);
 for(const id of ids){
  assert.ok(index.includes('href="student-course-'+id+'.html"'));
  const page=read("pages/student-course-"+id+".html");
  assert.match(page,/href="student-short-courses\.html"/);
  for(const marker of ["data-lesson-complete","<h3>Learn</h3>","<h3>Worked example</h3>","<h3>Practise</h3>","Reveal answer and explanation"])assert.equal(page.split(marker).length-1,4,id+" "+marker);
  for(let i=1;i<=4;i++){assert.ok(page.includes('id="lesson-'+i+'"'));assert.ok(page.includes('href="#lesson-'+i+'"'));}
  assert.match(page,/not an official record, grade or certificate/);
  assert.match(page,/student-short-course\.js/);
 }
});
test("self-study checklist resets and does not persist or transmit scores",()=>{
 const source=read("js/student-short-course.js");
 assert.match(source,/meter\.value=done/);
 assert.match(source,/event\.persisted\)reset\(\)/);
 assert.doesNotMatch(source,/localStorage|sessionStorage|fetch\(|setDoc\(|platformRequest/);
});
