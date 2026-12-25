import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXPANSION_CONCEPT_ROWS, EXPANSION_ASSESSMENT_ROWS } from "../../js/community-course-expansion-data.js";
import { COURSE_OUTLINE_ROWS } from "../../js/community-course-data.js";
import { bookReadiness, courseReadiness, countWords } from "../../js/content-visibility.js";

const allowed = r => /^SS [123]$/.test(r[0]) && r[1] === "Digital Technologies";
const rows=EXPANSION_CONCEPT_ROWS.filter(allowed);
const assessments=EXPANSION_ASSESSMENT_ROWS.filter(allowed);
assert.equal(rows.length,45);assert.equal(assessments.length,45);
const outline=new Map(COURSE_OUTLINE_ROWS.filter(allowed).map(r=>[r[0],r]));
const esc=t=>String(t).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const text=(label,value)=>"<h4>"+esc(label)+"</h4><p>"+esc(value)+"</p>";
const topic=r=>outline.get(r[0])[r[2]+1][r[3]-1];
const title=(g,t)=>g+" · Term "+t;
const groups=[];
for(let g=1;g<=3;g++)for(let t=1;t<=3;t++){
 const grade="SS "+g;groups.push({grade,term:t,title:title(grade,t),rows:rows.filter(r=>r[0]===grade&&r[2]===t),assess:assessments.filter(r=>r[0]===grade&&r[2]===t)});
}
const disclaimer="Original AI-assisted supplementary learning draft; independent educator and technical review required. Not an approved national curriculum, accredited course or examination. All examples are hypothetical; no live systems, credentials or private data are needed.";
export function buildDrafts(){
 const course={
 id:"digital-technologies-foundations-to-capstone-v1",title:"Digital Technologies: Foundations to Capstone",category:"digital-skills",courseType:"internal",status:"draft",reviewStatus:"pending-educator-review",publicationAllowed:false,author:"SpeakOut Mental Health Outreach (AI-assisted draft)",
 shortDescription:"An applied senior-secondary digital technologies study programme covering computing concepts, programming reasoning, databases, web systems, defensive security, responsible design and a reviewed capstone.",description:disclaimer,
 outcomes:["Explain computing, data and network concepts","Design and trace algorithms with boundary tests","Model structured data and reason about web systems","Evaluate privacy, accessibility and defensive controls","Document and present a tested offline prototype"],
 prerequisites:["Comfortable with basic arithmetic and reading instructions; paper and pseudocode are supported. Direct work on live services is neither required nor authorized."],
 coverUrl:"images/learning-covers/course-digital-skills-v1.png",
 modules:groups.map(g=>({title:g.title,description:"Five teaching clusters with worked models and practical application tasks.",lessons:g.rows.map(r=>({title:topic(r),content:text("Concept",r[4])+text("Worked example",r[5])+text("Practice",r[6])+text("Model response",r[7])+text("Application",r[8])+text("Application response",r[9])+text("Learning objective",r[10])+text("Facilitator guidance",r[11]),activity:r[8]}))})),
 finalAssessment:{kind:"review-only-assessment-bank",questions:assessments.map(r=>({term:r[2],grade:r[0],title:topic(r),question:r[4],answer:r[5],marks:r[6]}))},
 contentVersion:"1.0"
 };
 const book={
 id:"digital-technologies-companion-handbook-v1",title:"Digital Technologies Companion Handbook",subtitle:"Computing, data, programming and responsible design",category:"digital-skills",status:"draft",reviewStatus:"pending-educator-review",publicationAllowed:false,author:"SpeakOut Mental Health Outreach (AI-assisted draft)",accessType:"free",price:0,
 shortDescription:"A supplementary reference handbook using the same original senior-secondary digital technologies teaching sequence, with worked examples and independent application activities.",description:disclaimer,
 coverUrl:"images/learning-covers/course-digital-skills-v1.png",readOnline:false,downloadEnabled:false,contentVersion:"1.0",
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
