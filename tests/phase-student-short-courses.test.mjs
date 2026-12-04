import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ids=["reading-confidence","maths-everyday","study-strategies","research-writing","science-discovery","community-care","algebra-problem-solving","data-graphs","career-evidence","enterprise-basics","self-discovery","digital-citizenship-primary","communication-conflict","environment-projects","programming-foundations","project-delivery"];
test("sixteen separate original courses each include four substantive lessons, examples, activities and self-checks",()=>{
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

test("catalogue contains exactly sixteen linked courses and twenty-four supplemental subject lessons",()=>{
 const index=read("pages/student-short-courses.html"),home=read("pages/student-learning.html"),page=read("pages/student-subject-practice.html");
 const links=[...index.matchAll(/href="student-course-([a-z-]+)\.html"/g)].map(m=>m[1]);
 assert.equal(links.length,16);assert.deepEqual(new Set(links),new Set(ids));
 assert.match(home,/16 free self-study courses/);
 assert.match(home,/26 OpenLearn courses/);
 assert.match(home,/href="student-subject-practice\.html"/);
 for(const marker of ['class="sa-panel original-lesson"','<h4>Learn</h4>','<h4>Try it</h4>','<summary>Reveal explanation</summary>'])assert.equal(page.split(marker).length-1,24);
 for(const stage of ["primary","secondary","tertiary"]){
  const group=page.split('<section id="'+stage+'"')[1].split("</section>")[0];
  assert.equal(group.split('class="sa-panel original-lesson"').length-1,8);
 }
 assert.match(page,/pending independent educator review/);
 assert.match(page,/not formal Nigerian class-level curriculum mapping/);
});
