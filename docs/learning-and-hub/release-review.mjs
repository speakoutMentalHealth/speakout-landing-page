// Reproducible draft-only editorial packet. No Firestore, browser, network or publishing.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {bookReadiness,courseReadiness,countWords,isPublicBook,isPublicCourse} from '../../js/content-visibility.js';
import {buildDrafts} from './build-drafts.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const specs=[
 ['digital-technologies-companion-handbook-v1','book','docs/digital-technologies/book.json',9,'senior-secondary','subject educator; digital-technologies practitioner; rights and accessibility; safeguarding'],
 ['digital-technologies-foundations-to-capstone-v1','course','docs/digital-technologies/course.json',45,'senior-secondary','subject educator; digital-technologies practitioner; assessment; rights and accessibility; safeguarding'],
 ['pre-vocational-practical-skills-companion-v1','book','docs/pre-vocational/book.json',9,'upper-primary, adult-guided','primary educator; vocational practitioner; safeguarding; rights and accessibility'],
 ['pre-vocational-foundations-to-paper-enterprise-v1','course','docs/pre-vocational/course.json',45,'upper-primary, adult-guided','primary educator; vocational practitioner; assessment; safeguarding; rights and accessibility'],
 ['so-independent-learner-workbook-v1','book','docs/learning-and-hub/independent-learning.md',6,'supplementary independent learners; age review required','educator; rights and accessibility; safeguarding'],
 ['so-community-project-idea-to-working-project-v1','course','docs/learning-and-hub/community-project-course.md',10,'supplementary skills learners; age review required','community-practice reviewer; educator; assessment; rights and accessibility; safeguarding'],
];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const serialize=obj=>JSON.stringify(obj,null,2)+'\n';
function bodyFor(unit){return unit?.content??unit?.body;}
const plain=html=>typeof html==='string'&&html.trim().length>0;
export function reviewRecord(item,spec,artifactBytes,sourceBytes){
 const [id,kind,source,expectedUnits,audience,requiredReviews]=spec;
 assert.equal(item.id,id);assert.equal(item.contentVersion,'1.0');
 assert.equal(item.status,'draft');assert.equal(item.publicationAllowed,false);
 assert.match(item.reviewStatus,/^pending-(?:educator|independent)-review$/);
 assert.ok(plain(item.title));
 const units=kind==='book'?item.chapters:item.modules?.flatMap(m=>m.lessons);
 assert.equal(units?.length,expectedUnits);
 assert.ok(units.every(u=>plain(u.title)&&plain(bodyFor(u))),'Missing instructional text');
 const headings=new Set(units.map(u=>u.title.trim()));
 assert.equal(headings.size,units.length,'Repeated chapter or lesson heading');
 const bodies=units.map(bodyFor);assert.equal(new Set(bodies).size,bodies.length,'Repeated teaching text');
 // These original drafts contain only paragraphs and h3/h4 headings. Reject
 // embedded scripts, forms, links, images, attributes and executable markup.
 for(const body of bodies){
  const remaining=body.replace(/<\/?(?:p|h3|h4)>/g,'');
  assert.ok(!/[<>]/.test(remaining),'Unexpected markup in teaching text');
 }
 const substantiveWords=countWords(bodies);
 const ready=kind==='book'?bookReadiness(item):courseReadiness(item);
 assert.ok(ready.ready,ready.reasons.join('; '));assert.ok(substantiveWords>=ready.minimumWords,'Do not satisfy length using headings or metadata');
 assert.equal(kind==='book'?isPublicBook(item):isPublicCourse(item),false);
 if(kind==='book'){
  assert.equal(item.accessType,'free');assert.equal(item.price,0);
  assert.equal(item.readOnline,false);assert.equal(item.downloadEnabled,false);
 }else{
  assert.ok(item.modules.every(m=>plain(m.title)&&m.lessons.every(l=>plain(l.activity))));
  assert.equal(item.courseType,'internal');
  if(item.finalAssessment?.questions)assert.equal(item.finalAssessment.questions.length,expectedUnits);
  else assert.equal(item.finalAssessment?.rubric?.reduce((total,r)=>total+r.marks,0),100);
 }
 return {id,title:item.title,kind,source,version:item.contentVersion,sourceSha256:sha(sourceBytes),artifactSha256:sha(artifactBytes),
  audience,units:units.length,substantiveWords,minimumWords:ready.minimumWords,cover:item.coverUrl,requiredReviews,
  status:'awaiting-independent-review',publicationAllowed:false,reviewDecision:null,releaseEvidence:null};
}
export async function makePacket(){
 const derived=await buildDrafts();const payloads=[],records=[];
 for(const spec of specs){
  const sourceBytes=await readFile(join(root,spec[2]));
  const bytes=spec[2].endsWith('.json')?sourceBytes:Buffer.from(serialize(spec[1]==='book'?derived.book:derived.course));
  const item=JSON.parse(bytes.toString('utf8'));
  records.push(reviewRecord(item,spec,bytes,sourceBytes));payloads.push({id:spec[0],bytes});
 }
 assert.equal(new Set(records.map(r=>r.id)).size,6);
 return {payloads,manifest:{version:1,scope:'Exact six existing editorial candidates; drafts only',publicationAllowed:false,candidates:records}};
}
export function reviewerSheet(manifest){
 assert.equal(manifest.publicationAllowed,false);
 return ['# SpeakOut — independent long-form resource review','', '**DRAFT ONLY — NOT AUTHORIZATION FOR PUBLICATION**','',
 'Use the exact artifact SHA-256 and version below. An authorized independent reviewer must inspect the full resource, not this checklist alone. Record reviewer identity, role, date, corrections and decision in the protected editorial workflow; never put identities or learner records in this public repository. A changed artifact requires a new digest and review.', '',
 ...manifest.candidates.flatMap(r=>['## '+r.title,'','ID: '+r.id+' · Version '+r.version+' · '+r.substantiveWords+' substantive words · '+r.units+' '+(r.kind==='book'?'chapters':'lessons'),'','Source: '+r.source,'','Artifact SHA-256: '+r.artifactSha256,'','Audience: '+r.audience,'','Required qualified reviewers: '+r.requiredReviews,'',
 '- [ ] Accuracy, age/level suitability, alignment or explicit non-alignment and worked answers.',
 '- [ ] Safeguarding and practical activity safety; no real participant data.',
 '- [ ] Copyright, author attribution, cover/art rights and accessible delivery.',
 '- [ ] Assessment quality and limitations, where applicable.',
 '- [ ] Existing record and taxonomy duplicate check; canonical supported destination.',
 '- [ ] Exact approved publication decision recorded securely by authorized reviewer.',
 '- [ ] Staging visibility and rollback checks; release only via existing authorized workflow.',
 '', 'Decision: **Pending**', '', '---','']),
 'No automatic import, publication, licence, accreditation or endorsement is implied. Do not modify Firestore from this tool.',''].join('\n');
}
// Plain Markdown reading copy for reviewers, generated from the same JSON.
const markdownText=body=>body.replace(/<h3>/g,'\n### ').replace(/<h4>/g,'\n#### ').replace(/<\/h[34]>/g,'\n\n').replace(/<p>/g,'').replace(/<\/p>/g,'\n\n').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').trim();
export function readingCopy(item,record){
 assert.equal(item.id,record.id);assert.equal(record.publicationAllowed,false);
 const out=['# '+item.title,'','**DRAFT — INDEPENDENT REVIEW REQUIRED**','','ID: '+record.id+' · Version '+record.version,'','Exact JSON SHA-256: '+record.artifactSha256,'',item.description,''];
 if(record.kind==='book')for(const chapter of item.chapters)out.push('## '+chapter.title,'',markdownText(bodyFor(chapter)),'');
 else{
  for(const mod of item.modules){
   out.push('## '+mod.title,'',mod.description||'','');
   for(const lesson of mod.lessons)out.push('### '+lesson.title,'',markdownText(bodyFor(lesson)),'','**Activity:** '+lesson.activity,'');
  }
  out.push('## Final assessment and facilitator answers','');
  if(item.finalAssessment.questions)for(const q of item.finalAssessment.questions)out.push('### '+q.title+' ('+q.grade+', Term '+q.term+')','','Question: '+q.question,'','Model answer: '+q.answer,'','Marks: '+q.marks,'');
  else{out.push(item.finalAssessment.instructions,'');for(const r of item.finalAssessment.rubric)out.push('- '+r.criterion+': '+r.marks+' marks');}
 }
 out.push('','**Review only.** The exact authoritative draft is the corresponding JSON. This reading copy is not a publication or approved assessment.','');
 return out.join('\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {payloads,manifest}=await makePacket();
 if(process.argv[2]==='--check'){
  const saved=await readFile(new URL('release-review-manifest.json',import.meta.url),'utf8');
  assert.equal(saved,serialize(manifest),'Manifest is stale; regenerate and obtain new review');
 }else if(process.argv[2]==='--manifest'){
  await writeFile(new URL('release-review-manifest.json',import.meta.url),serialize(manifest));
 }else{
  assert.equal(process.argv[2],'--export');assert(process.argv[3],'Choose a new empty review folder');
  const folder=resolve(process.argv[3]);await mkdir(folder,{recursive:true});
  for(const {id,bytes} of payloads){await writeFile(join(folder,id+'.json'),bytes,{flag:'wx'});await writeFile(join(folder,id+'.md'),readingCopy(JSON.parse(bytes.toString('utf8')),manifest.candidates.find(x=>x.id===id)),{flag:'wx'});}
  await writeFile(join(folder,'manifest.json'),serialize(manifest),{flag:'wx'});
  await writeFile(join(folder,'review-checklist.md'),reviewerSheet(manifest),{flag:'wx'});
 }
 console.log(JSON.stringify({candidateCount:manifest.candidates.length,publicationAllowed:false,words:manifest.candidates.map(x=>[x.id,x.substantiveWords])},null,2));
}
