import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const expected = {
  academy: ['lesson'],
  library: ['reference-card','worksheet'],
  mindcheck: ['wellbeing-card'],
  kiddies: ['episode-script'],
  skills: ['workshop'],
  community: ['facilitator-guide','worksheet']
};
const words = text => (text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;
const exact = (obj, keys, label) => {
  assert(obj && typeof obj === 'object' && !Array.isArray(obj), label + ': expected an object');
  assert.deepEqual(Object.keys(obj).sort(), [...keys].sort(), label + ': unexpected or missing fields');
};
const plain = (value, label, min = 1) => {
  assert(typeof value === 'string' && words(value) >= min, label + ': inadequate plain text');
  assert(!/[<>]/.test(value) && !/https?:\/\/|javascript:|data:/i.test(value), label + ': embedded markup or link');
};
const strings = (values,label,n,min = 1) => {
  assert(Array.isArray(values) && values.length >= n, label + ': insufficient entries');
  values.forEach((v,i)=>plain(v,label+'['+i+']',min));
};
export function validatePack(pack) {
  exact(pack,['version','releaseId','created','status','publicationAllowed','reviewStatus','provenance','references','sections'],'pack');
  assert.equal(pack.version,1);
  assert.match(pack.releaseId,/^community-resources-\d{4}-\d{2}-\d{2}-v1$/);
  assert.match(pack.created,/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(pack.status,'draft'); assert.equal(pack.publicationAllowed,false);
  assert.equal(pack.reviewStatus,'pending-human-review'); plain(pack.provenance,'provenance',10);
  exact(pack.references,['nerdc','who-stress','unicef-talk'],'references');
  const allowedSource = {
    nerdc:'https://www.nerdc.gov.ng/content_manager/new_curriculum_home.html',
    'who-stress':'https://www.who.int/publications/i/item/9789240003927',
    'unicef-talk':'https://www.unicef.org/parenting/mental-health/how-to-talk-to-kids-mental-health'
  };
  for (const [id,ref] of Object.entries(pack.references)) {
    exact(ref,['title','url','role'],id); plain(ref.title,id+' title'); plain(ref.role,id+' role',5);
    assert.equal(ref.url,allowedSource[id],id+' unexpected reference URL');
  }
  assert(Array.isArray(pack.sections) && pack.sections.length===6,'exactly six sections required');
  const seenSections=new Set(), seenIds=new Set(), seenTitles=new Set(), counts={};
  let total=0, bodyWords=0, checks=0;
  for (const section of pack.sections) {
    exact(section,['id','title','requiredReview','intendedDestination','referenceIds','resources'],'section');
    assert(Object.hasOwn(expected,section.id) && !seenSections.has(section.id),'invalid or duplicate section');
    seenSections.add(section.id); plain(section.title,'section title');
    plain(section.requiredReview,'review gate',8); plain(section.intendedDestination,'intended destination',5);
    assert(Array.isArray(section.referenceIds) && new Set(section.referenceIds).size===section.referenceIds.length);
    assert(section.referenceIds.every(id=>Object.hasOwn(pack.references,id)),'unknown reference ID');
    assert(Array.isArray(section.resources) && section.resources.length===4,'four resources per section required');
    counts[section.id]=section.resources.length;
    for(const item of section.resources){
      exact(item,['id','title','audience','minutes','kind','status','publicationAllowed','objectives','body','activity','checks','accessibility'],'resource');
      assert.match(item.id,new RegExp('^so-res-'+section.id+'-[a-z0-9]+(?:-[a-z0-9]+)*-v1$'));
      assert(!seenIds.has(item.id),'duplicate resource ID'); seenIds.add(item.id);
      plain(item.title,'resource title',2); assert(!seenTitles.has(item.title.toLowerCase()),'duplicate resource title');seenTitles.add(item.title.toLowerCase());
      plain(item.audience,'audience',2); assert(Number.isInteger(item.minutes)&&item.minutes>=1&&item.minutes<=120,'invalid duration');
      assert(expected[section.id].includes(item.kind),'unexpected resource type');
      assert.equal(item.status,'draft');assert.equal(item.publicationAllowed,false);
      strings(item.objectives,'objectives',3,3); strings(item.body,'body',3,18);
      const n=words(item.body.join(' ')); assert(n>=80,'insufficient instructional content: '+item.id);bodyWords+=n;
      plain(item.activity,'activity',10);plain(item.accessibility,'accessibility',5);
      assert(Array.isArray(item.checks)&&item.checks.length===3,'three formative checks required');
      const questions=new Set();
      for(const check of item.checks){
        exact(check,['question','answer'],'check');plain(check.question,'question',2);plain(check.answer,'answer');
        assert(!questions.has(check.question),'duplicate question');questions.add(check.question);checks++;
      }
      if(item.kind==='episode-script') assert(item.body.every(line=>/^Scene [123] \(/.test(line)),'episode needs numbered scenes');
      total++;
    }
  }
  assert.equal(total,24);assert.equal(checks,72);
  return {status:'structurally-valid-draft',sections:6,resources:total,formativeChecks:checks,instructionalBodyWords:bodyWords,counts,publicationAllowed:false};
}
export function sectionMarkdown(section, pack) {
  const lines=['# '+section.title+' — editorial review copy','','**DRAFT — NOT APPROVED FOR PUBLICATION**','',section.requiredReview,'',section.intendedDestination,''];
  for (const item of section.resources){
    lines.push('## '+item.title,'',item.id+' · '+item.audience+' · '+item.minutes+' min · '+item.kind,'','### Objectives',...item.objectives.map(x=>'- '+x),'','### Resource content','',...item.body.flatMap(x=>[x,'']),'### Activity','',item.activity,'','### Formative checks and facilitator answers','',...item.checks.flatMap((q,i)=>[(i+1)+'. '+q.question,'   Answer: '+q.answer,'']),'### Accessibility and usage','',item.accessibility,'','---','');
  }
  lines.push('## Review references','',...section.referenceIds.map(id=>{const r=pack.references[id];return '- '+r.title+': '+r.url+' — '+r.role;}),'','Record reviewer, role, date, decision, exact resource ID/version, corrections, rights and accessibility checks outside the public repository if identifying data are involved.','');
  return lines.join('\n');
}
async function main(){
  const pack=JSON.parse(await readFile(join(directory,'resources.json'),'utf8'));
  const report=validatePack(pack);
  if(process.argv[2]==='--export'){
    assert(process.argv[3],'Specify local export directory');
    const out=resolve(process.argv[3]);
    await mkdir(out,{recursive:true});
    for(const section of pack.sections) await writeFile(join(out,section.id+'.md'),sectionMarkdown(section,pack),{flag:'wx'});
    await writeFile(join(out,'validation.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  } else assert(process.argv.length===2,'Usage: node validate.mjs [--export NEW_DIRECTORY]');
  console.log(JSON.stringify(report,null,2));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) await main();
