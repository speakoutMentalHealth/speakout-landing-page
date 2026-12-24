import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from "../../js/community-course-expansion-data.js";
import { COURSE_OUTLINE_ROWS } from "../../js/community-course-data.js";
import { bookReadiness, courseReadiness, countWords } from "../../js/content-visibility.js";

const allowed = r => /^Primary [456]$/.test(r[0]) && r[1] === "Pre-vocational Studies";
const rows=EXPANSION_CONCEPT_ROWS.filter(allowed);
const assessments=EXPANSION_ASSESSMENT_ROWS.filter(allowed);
assert.equal(rows.length,45);assert.equal(assessments.length,45);
const outline=new Map(COURSE_OUTLINE_ROWS.filter(allowed).map(r=>[r[0],r]));
const esc=t=>String(t).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const text=(label,value)=>"<h4>"+esc(label)+"</h4><p>"+esc(value)+"</p>";
const topic=r=>outline.get(r[0])[r[2]+1][r[3]-1];
const title=(g,t)=>g+" · Term "+t;
const groups=[];
for(let g=4;g<=6;g++)for(let t=1;t<=3;t++){
 const grade="Primary "+g;groups.push({grade,term:t,title:title(grade,t),rows:rows.filter(r=>r[0]===grade&&r[2]===t),assess:assessments.filter(r=>r[0]===grade&&r[2]===t)});
}
const disclaimer="Original AI-assisted supplementary learning draft; independent educator and technical review required. Not an approved national curriculum, accredited course or examination. All examples are hypothetical; no real transactions, hazardous tools, food handling, private data or unsupervised work.";
export function buildDrafts(){
 const course={
 id:"pre-vocational-foundations-to-paper-enterprise-v1",title:"Pre-vocational Studies: Practical Skills and Enterprise",category:"career-development",courseType:"internal",status:"draft",reviewStatus:"pending-educator-review",publicationAllowed:false,author:"SpeakOut Mental Health Outreach (AI-assisted draft)",
 shortDescription:"An adult-guided upper-primary supplementary programme covering materials and design, practical work, resource planning, fictional costing, quality checks and a safe paper enterprise proposal.",description:disclaimer,
 outcomes:["Identify occupations and transferable skills","Plan safe, supervised paper designs","Compare material suitability and resource costs","Keep fictional records and evaluate product quality","Develop a paper enterprise proposal with clear assumptions"],
 prerequisites:["Support from an educator or caregiver; basic arithmetic and paper or accessible drawing tools. No real trading, hazardous tools, chemicals, food handling or industrial work."],
 coverUrl:"images/learning-covers/course-career-v1.png",
 modules:groups.map(g=>({title:g.title,description:"Five teaching clusters with worked models and practical application tasks.",lessons:g.rows.map(r=>({title:topic(r),content:text("Concept",r[4])+text("Worked example",r[5])+text("Practice",r[6])+text("Model response",r[7])+text("Application",r[8])+text("Application response",r[9])+text("Learning objective",r[10])+text("Facilitator guidance",r[11]),activity:r[8]}))})),
 finalAssessment:{kind:"review-only-assessment-bank",questions:assessments.map(r=>({term:r[2],grade:r[0],title:topic(r),question:r[4],answer:r[5],marks:r[6]}))},
 contentVersion:"1.0"
 };
 const book={
 id:"pre-vocational-practical-skills-companion-v1",title:"Pre-vocational Practical Skills Companion",subtitle:"Materials, responsible work, design and enterprise",category:"career-development",status:"draft",reviewStatus:"pending-educator-review",publicationAllowed:false,author:"SpeakOut Mental Health Outreach (AI-assisted draft)",accessType:"free",price:0,
 shortDescription:"An upper-primary supplementary reference using the same original pre-vocational teaching sequence, with worked examples and independent paper-based activities.",description:disclaimer,
 coverUrl:"images/learning-covers/course-career-v1.png",readOnline:false,downloadEnabled:false,contentVersion:"1.0",
 chapters:groups.map((g,i)=>({number:i+1,title:g.title,content:g.rows.map(r=>"<h3>"+esc(topic(r))+"</h3>"+text("Concept",r[4])+text("Worked example",r[5])+text("Try it",r[8])+text("Model response",r[9])).join("\n")}))
 };
 const report={course:courseReadiness(course),book:bookReadiness(book),courseLessonWords:countWords(course.modules.map(m=>m.lessons.map(l=>l.content))),bookChapterWords:countWords(book.chapters.map(c=>c.content)),lessons:course.modules.flatMap(m=>m.lessons).length,chapters:book.chapters.length,assessmentQuestions:course.finalAssessment.questions.length,publicationAllowed:false};
 assert(report.course.ready&&report.book.ready,JSON.stringify(report));assert(report.courseLessonWords>=5000&&report.bookChapterWords>=2500,"Count substantive body content only, no duplicated top-level copies.");
 return {course,book,report};
}
async function main(){
 const out=process.argv[2];assert(out,"Usage: node build-catalogue-drafts.mjs NEW_OUTPUT_DIRECTORY");const folder=resolve(out);await mkdir(folder,{recursive:true});
 const {course,book,report}=buildDrafts();
 for(const [name,value] of [["course.json",course],["book.json",book],["readiness.json",report]])await writeFile(join(folder,name),JSON.stringify(value,null,2)+"\n",{flag:"wx"});
 console.log(JSON.stringify(report,null,2));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
