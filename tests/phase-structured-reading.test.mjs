import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readingParagraphs} from "../js/reading-format.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("safe structural HTML is retained for authored book sections",()=>{
 const sanitizer=read("js/safe-dom.js");assert.match(sanitizer,/"SECTION"/);assert.match(sanitizer,/"ARTICLE"/);assert.match(sanitizer,/"H3"/);
 assert.match(sanitizer,/!ALLOWED_ATTRIBUTES.has/);assert.doesNotMatch(sanitizer,/"SCRIPT"|"IFRAME"|"onclick"/);
 const book=JSON.parse(read("firestore-seed/priority-library-books.json")).find(b=>b.id==="anxiety-management");
 const chapter=book.chapters.find(c=>c.content.includes("Case Study: From Avoidance to Action"));
 assert.match(chapter.content,/<section>[\s\S]*<h3>6\.1 Case Study/);assert.match(chapter.content,/class="reader-activity"/);
});
test("long plain paragraphs split only at sentences without changing any wording",()=>{
 const sentence="This is a complete example sentence containing enough words to test the original meaning. ";
 const input=sentence.repeat(12).trim();const parts=readingParagraphs(input);
 assert.ok(parts.length>1);assert.equal(parts.join(""),input);
 assert.ok(parts.slice(0,-1).every(p=>p.trimEnd().endsWith(".")));
 assert.deepEqual(readingParagraphs("A short paragraph."),["A short paragraph."]);
 assert.deepEqual(readingParagraphs(input,null),[input]);
});
test("all reader surfaces and print use shared styles and sanitized content",()=>{
 for(const page of ["book-reader.html","course-player.html","course-viewer.html"]){
  const html=read(page);assert.match(html,/css\/reading-prose\.css/);assert.match(html,/formatReadingHtml\(sanitizeRichHtml\(/);assert.match(html,/reading-prose/);
 }
 const css=read("css/reading-prose.css");assert.match(css,/\.reader-activity/);assert.match(css,/\.chapter-intro/);assert.match(css,/@media print/);assert.match(css,/--reader-text-size/);
 assert.match(read("book-reader.html"),/function renderPrintableGuide/);
});
