import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+studentWorkspaceSource(p),import.meta.url),"utf8");
const bank=JSON.parse(read("data/student-practice-bank-v1.json"));
test("original practice is balanced, distinct and has worked explanations",()=>{
 assert.equal(bank.length,300);
 assert.equal(new Set(bank.map(x=>x.id)).size,300);
 assert.equal(new Set(bank.map(x=>x.prompt)).size,300);
 for(const level of ["foundation","junior","senior"]){
  const rows=bank.filter(x=>x.level===level);
  assert.equal(rows.length,100);
  assert.equal(new Set(rows.map(x=>x.domain)).size,6);
  for(let i=0;i<4;i++)assert.equal(rows.filter(x=>x.answer===i).length,25);
  for(const row of rows){
   assert.equal(row.options.length,4);
   assert.equal(new Set(row.options).size,4);
   assert.ok(Number.isInteger(row.answer)&&row.answer>=0&&row.answer<4);
   assert.ok(row.prompt.length>20&&row.explanation.length>20);
  }
 }
});
test("practice is accessible independently and separate from exam submission",()=>{
 assert.match(read("talent-study.html"),/href="talent-practice-library\.html"/);
 const page=read("talent-practice-library.html"),js=read("js/student-practice-library.js");
 assert.match(page,/not official exam questions, IQ tests/);
 assert.match(page,/id="practice-meter"/);
 assert.match(js,/fetch\("data\/student-practice-bank-v1.json"\)/);
 assert.doesNotMatch(js,/localStorage|sessionStorage|platformRequest|setDoc\(|\/v1\/exams/);
});
test("free reading collection links are distinct publisher destinations",()=>{
 const page=read("pages/student-reading-collections.html");
 const links=[...page.matchAll(/href="(https:\/\/[^"]+)" rel="noreferrer"/g)].map(m=>m[1]);
 assert.equal(links.length,84);assert.equal(new Set(links).size,84);
 assert.ok(links.every(url=>["openstax.org","www.africanstorybook.org","storybooksafricanlanguages.net.globalstorybooks.net"].includes(new URL(url).hostname)));
 assert.match(read("student-library.html"),/content="0;url=e-library.html"/);
 assert.match(read("e-library.html"),/href="pages\/student-reading-collections\.html"/);
});

test("Free OpenLearn courses use 26 distinct provider destinations",()=>{
 const page=read("pages/student-free-courses.html");
 const links=[...page.matchAll(/href="(https:\/\/[^"]+)" rel="noreferrer"/g)].map(m=>m[1]);
 assert.equal(links.length,26);
 assert.equal(new Set(links).size,26);
 assert.ok(links.every(url=>new URL(url).hostname==="www.open.edu" && new URL(url).pathname.startsWith("/openlearn/")));
 const seeds=JSON.parse(read("firestore-seed/priority-courses.json")).filter(x=>x.courseType==="external");
 const normalize=url=>{
  const [path,query=""]=url.split("#")[0].split("?");
  // Ignore OpenLearn's display-only tab selection, but retain course identity parameters.
  const params=query.split("&").filter(p=>p && !(path.startsWith("https://www.open.edu/openlearn/") && p.startsWith("active-tab="))).sort();
  return path.replace(/\/$/,"")+(params.length?"?"+params.join("&"):"");
 };
 assert.notEqual(normalize("https://courses.nextgenu.org/course/view.php?id=392"),normalize("https://courses.nextgenu.org/course/view.php?id=389"));
 assert.equal(normalize("https://www.open.edu/openlearn/example/?active-tab=description-tab"),normalize("https://www.open.edu/openlearn/example"));
 assert.equal(seeds.length,24);
 assert.equal(new Set([...links,...seeds.map(x=>x.externalUrl)].map(normalize)).size,50);
 assert.match(page,/not SpeakOut certificates or university credits/);
 assert.match(read("pages/student-learning.html"),/href="student-free-courses\.html"/);
});

test("original learning previews cover three stages and retain educator-review boundary",()=>{
 const page=read("pages/student-original-lessons.html");
 assert.equal([...page.matchAll(/class="sa-panel original-lesson"/g)].length,9);
 for(const stage of ["primary","secondary","tertiary"])assert.match(page,new RegExp('id="'+stage+'"'));
 assert.equal([...page.matchAll(/<h4>Try it<\/h4>/g)].length,9);
 assert.equal([...page.matchAll(/<summary>Reveal explanation<\/summary>/g)].length,9);
 assert.match(page,/pending independent educator review/);
 assert.match(read("pages/student-learning.html"),/href="student-original-lessons\.html"/);
});
test("practice session offers short and full lengths without duplicate sampling",()=>{
 const page=read("talent-practice-library.html"),js=read("js/student-practice-library.js");
 for(const n of [10,20,40,60,100])assert.ok(page.includes('value="'+n+'"'));
 assert.match(js,/pool\.slice\(0,length\)/);
 assert.match(js,/\[10,20,40,60,100\]\.includes\(length\)/);
});

test("expanded reading directory contains 80 distinct titles plus 4 collections and supports local filtering",()=>{
 const page=read("pages/student-reading-collections.html"),source=read("js/student-reading-filters.js");
 const titles=[...page.matchAll(/<h3>(.*?)<\/h3>/g)].map(m=>m[1]);
 const subjects=[...page.matchAll(/data-reading-subject="([^"]+)"/g)].map(m=>m[1]);
 const seeds=JSON.parse(read("firestore-seed/priority-library-books.json"));
 assert.equal(titles.length,84);assert.equal(subjects.length,84);
 assert.equal(subjects.filter(s=>s==="Collections").length,4);
 assert.equal(seeds.length,20);
 assert.equal(new Set([...titles.filter((_,i)=>subjects[i]!=="Collections"),...seeds.map(x=>x.title)].map(s=>s.toLowerCase().trim())).size,100);
 const node=(value="")=>({value,hidden:false,textContent:"",events:{},addEventListener(name,fn){this.events[name]=fn},focus(){this.focused=true}});
 const controls=Object.fromEntries(["reading-filters","reading-search","reading-stage","reading-subject","reading-results","reading-clear"].map(id=>[id,node()]));
 const sections=["Primary","Secondary","Tertiary"].map(stage=>{
  const section=page.split('<section aria-label="'+stage+' reading">')[1].split("</section>")[0];
  const cards=[...section.matchAll(/<article class="sa-panel reading-source" data-reading-subject="([^"]+)">([\s\S]*?)<\/article>/g)].map(m=>({hidden:false,dataset:{readingSubject:m[1]},textContent:m[2].replace(/<[^>]*>/g," ")}));
  return {hidden:false,cards,getAttribute:()=>stage+" reading",querySelectorAll:()=>cards};
 });
 new Function("document",source)({getElementById:id=>controls[id],querySelectorAll:()=>sections});
 const visible=()=>sections.flatMap(s=>s.cards).filter(c=>!c.hidden);
 assert.equal(visible().length,84);
 controls["reading-stage"].value="Secondary";controls["reading-stage"].events.change();
 assert.equal(visible().length,sections[1].cards.length);assert.ok(sections[0].hidden&&sections[2].hidden);
 controls["reading-subject"].value="Mathematics and statistics";controls["reading-subject"].events.change();
 assert.ok(visible().length>0&&visible().every(c=>c.dataset.readingSubject==="Mathematics and statistics"));
 controls["reading-search"].value="no-matching-book-123";controls["reading-search"].events.input();
 assert.equal(visible().length,0);assert.match(controls["reading-results"].textContent,/No matching/);
 controls["reading-clear"].events.click();assert.equal(visible().length,84);assert.equal(controls["reading-search"].focused,true);
 assert.doesNotMatch(source,/fetch\(|localStorage|sessionStorage/);
});
