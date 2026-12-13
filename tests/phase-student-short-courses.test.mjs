import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+studentWorkspaceSource(path),import.meta.url),"utf8");
const ids=["reading-confidence","maths-everyday","study-strategies","research-writing","science-discovery","community-care","algebra-problem-solving","data-graphs","career-evidence","enterprise-basics","self-discovery","digital-citizenship-primary","communication-conflict","environment-projects","programming-foundations","project-delivery","story-creation","time-and-organisation","creative-design","numbers-and-patterns","geometry-measurement","english-composition","chemistry-foundations","electricity-concepts","personal-budgeting","statistics-interpretation","spreadsheet-analysis","digital-privacy-security","academic-presentations","service-design"];
test("thirty separate original courses each include four substantive lessons, examples, activities and self-checks",()=>{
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

test("catalogue contains exactly thirty linked courses and seventy-six supplemental subject lessons",()=>{
 const index=read("pages/student-short-courses.html"),home=read("pages/student-learning.html"),page=read("pages/student-subject-practice.html");
 const links=[...index.matchAll(/href="student-course-([a-z-]+)\.html"/g)].map(m=>m[1]);
 assert.equal(links.length,30);assert.deepEqual(new Set(links),new Set(ids));
 assert.match(home,/30 free self-study courses/);
 assert.match(home,/26 OpenLearn courses/);
 assert.match(home,/href="student-subject-practice\.html"/);
 for(const marker of ['class="sa-panel original-lesson"','<h4>Learn</h4>','<h4>Try it</h4>','<summary>Reveal explanation</summary>'])assert.equal(page.split(marker).length-1,76);
 for(const stage of ["primary","secondary","tertiary"]){
  const group=page.split('<section id="'+stage+'"')[1].split("</section>")[0];
  assert.equal(group.split('class="sa-panel original-lesson"').length-1,stage==="primary"?26:25);
 }
 assert.match(page,/pending independent educator review/);
 assert.match(page,/not formal Nigerian class-level curriculum mapping/);
});

test("expanded learning directories provide local stage and title discovery",()=>{
 const source=read("js/student-learning-discovery.js");
 assert.doesNotMatch(source,/fetch\(|localStorage|sessionStorage/);
 for(const [path,selector,total] of [["pages/student-short-courses.html","short-course-card",30],["pages/student-subject-practice.html","original-lesson",76]]){
  const page=read(path);
  assert.match(page,/student-learning-discovery\.js/);
  const cards=[...page.matchAll(new RegExp('<article class="sa-panel '+selector+'"[^>]*>([\\s\\S]*?)<\\/article>','g'))].map(m=>({hidden:false,querySelector(sel){return {textContent:sel===".sa-eyebrow"?m[1].match(/<p class="sa-eyebrow">(.*?)<\/p>/)[1]:m[1].match(/<h[23]>(.*?)<\/h[23]>/)[1]}}}));
  const node=(value="")=>({value,hidden:false,textContent:"",events:{},addEventListener(name,fn){this.events[name]=fn},focus(){this.focused=true}});
  const controls=Object.fromEntries(["learning-discovery","learning-query","learning-stage","learning-results","learning-clear","learning-stage-jumps"].map(id=>[id,node()]));
  new Function("document",source)({getElementById:id=>controls[id],querySelectorAll:sel=>sel.includes("section")?[]:cards});
  const visible=()=>cards.filter(c=>!c.hidden);
  assert.equal(visible().length,total);
  controls["learning-stage"].value="Secondary";controls["learning-stage"].events.change();
  assert.ok(visible().length>0&&visible().every(c=>c.querySelector(".sa-eyebrow").textContent.includes("Secondary")));
  controls["learning-query"].value="no-match-12345";controls["learning-query"].events.input();
  assert.equal(visible().length,0);assert.match(controls["learning-results"].textContent,/No matching/);
  controls["learning-clear"].events.click();assert.equal(visible().length,total);assert.equal(controls["learning-query"].focused,true);
 }
});
