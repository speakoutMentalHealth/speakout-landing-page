import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bookReadiness, courseReadiness, countWords, isPublicBook, isPublicCourse } from '../../js/content-visibility.js';

const base = fileURLToPath(new URL('.', import.meta.url));
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function sections(input) {
  const parts = input.trim().split(/^## /m);
  assert.match(parts.shift(), /^# /);
  const titles = new Set();
  return parts.map(part => {
    const [title, ...lines] = part.split('\n');
    const body = lines.join('\n').trim();
    assert(title.trim() && !titles.has(title), 'Duplicate or blank section');
    titles.add(title);
    assert(countWords(body) >= 350, 'Thin teaching section: '+title);
    const content = body.split(/\n\n+/).map(p => '<p>'+escape(p.replaceAll('\n',' '))+'</p>').join('\n');
    return { title, content, raw: body };
  });
}
const common = {status:'draft',publicationAllowed:false,reviewStatus:'pending-independent-review',contentVersion:'1.0',author:'SpeakOut Mental Health Outreach (AI-assisted draft)'};
const review = 'Original AI-assisted teaching text; educator, accessibility and rights review pending. Hypothetical examples are not live programme results, market quotations, accreditation or institutional endorsement.';
export async function buildDrafts() {
  const [bookText,courseText] = await Promise.all(['independent-learning.md','community-project-course.md'].map(p=>readFile(join(base,p),'utf8')));
  const chapters = sections(bookText);
  const lessons = sections(courseText);
  assert.equal(chapters.length,6);
  assert.equal(lessons.length,10);
  assert(chapters.every(c=>/Practice:|Capstone:/.test(c.raw)));
  assert(lessons.every(c=>/Knowledge check:/.test(c.raw) && /Workshop:|Capstone presentation:/.test(c.raw)));
  const book={...common,id:'so-independent-learner-workbook-v1',title:"The Independent Learner’s Workbook",subtitle:'Plan, practise, correct and show what you understand',category:'career-development',shortDescription:'A six-chapter independent study workbook with worked examples, retrieval cards, source evaluation, problem solving and evidence portfolios.',description:review,accessType:'free',price:0,coverUrl:'images/learning-covers/course-career-v1.png',readOnline:false,downloadEnabled:false,chapters:chapters.map(({title,content},i)=>({number:i+1,title,content}))};
  const moduleNames=['Understand the need','Design and plan','Organize and communicate','Test and prepare handover','Evaluate and present'];
  const course={...common,id:'so-community-project-idea-to-working-project-v1',title:'From Community Idea to Working Project',category:'leadership',courseType:'internal',coverUrl:'images/learning-covers/course-leadership-v1.png',shortDescription:'A five-module practical course on planning, prototyping, testing and presenting an evidence-based community project using fictional data.',description:review+' No real participants, donations, expenditures, publication, or operations are authorized by this course.',prerequisites:['Basic reading and arithmetic; paper and pencil or a local spreadsheet; facilitator support where needed.'],outcomes:['Write an evidence-based problem brief and stakeholder map','Design testable outcomes and compare alternatives','Prepare a prototype, cost estimate, responsibilities and versioned information','Execute and document reproducible prototype checks','Present a bounded pilot proposal and honest evaluation'],modules:moduleNames.map((title,i)=>({title,description:'Two sequential lessons with worked scenarios, an applied workshop and a model knowledge check.',lessons:lessons.slice(i*2,i*2+2).map(({title,content,raw})=>({title,content,activity:raw.split(/(?:Workshop:|Capstone presentation:)/).at(-1).split(/\n\n/)[0].trim()}))})),finalAssessment:{kind:'facilitator-reviewed-capstone',instructions:'Use fictional information or a specifically authorized learning scenario, not real participant records. Submit the portfolio described in lesson 10. Apply the rubric without claiming accreditation.',rubric:[{criterion:'Problem and outcome evidence',marks:20},{criterion:'Stakeholder and accessibility consideration',marks:20},{criterion:'Prototype, costing and maintenance',marks:20},{criterion:'Reproducible testing and correction',marks:20},{criterion:'Communication, authorization and limitations',marks:20}]},};
  const bookChapterWords=countWords(book.chapters.map(c=>c.content));
  const courseLessonWords=countWords(course.modules.flatMap(m=>m.lessons.map(l=>l.content)));
  assert(bookChapterWords>=2500 && courseLessonWords>=5000,'Insufficient substantive manuscript content');
  const readiness={book:bookReadiness(book),course:courseReadiness(course),bookChapterWords,courseLessonWords,chapters:chapters.length,modules:course.modules.length,lessons:lessons.length,publicationAllowed:false};
  assert(readiness.book.ready && readiness.course.ready,JSON.stringify(readiness));
  assert(!isPublicBook(book)&&!isPublicCourse(course),'Unapproved draft visible');
  assert.equal(course.finalAssessment.rubric.reduce((a,b)=>a+b.marks,0),100);
  return {book,course,readiness};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const output=process.argv[2];assert(output,'Usage: node build-drafts.mjs NEW_OUTPUT_DIRECTORY');
  await mkdir(output,{recursive:true});
  const drafts=await buildDrafts();
  for(const [key,data] of Object.entries(drafts)) await writeFile(join(output,key+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(drafts.readiness,null,2));
}
