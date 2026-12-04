import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const bank=JSON.parse(read("data/student-practice-bank-v1.json"));
test("original practice is balanced, distinct and has worked explanations",()=>{
 assert.equal(bank.length,60);
 assert.equal(new Set(bank.map(x=>x.id)).size,60);
 assert.equal(new Set(bank.map(x=>x.prompt)).size,60);
 for(const level of ["foundation","junior","senior"]){
  const rows=bank.filter(x=>x.level===level);
  assert.equal(rows.length,20);
  assert.equal(new Set(rows.map(x=>x.domain)).size,6);
  for(let i=0;i<4;i++)assert.equal(rows.filter(x=>x.answer===i).length,5);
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
 assert.equal(links.length,11);assert.equal(new Set(links).size,11);
 assert.ok(links.every(url=>["openstax.org","www.africanstorybook.org"].includes(new URL(url).hostname)));
 assert.match(read("student-library.html"),/href="pages\/student-reading-collections\.html"/);
});
