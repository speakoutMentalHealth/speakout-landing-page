import {GRADES,GRADE_GROUPS,gradeSlug,offerings,LESSONS,WEEKLY_PLANS,filterLessons,countSubject,getLesson,getTermPlan,getWeeklyLesson,getTermReview} from './community-curriculum-model.js?v=20261223-weekly2';
import {renderTeachingVisual} from './community-teaching-visuals.js?v=20261223-weekly2';
const q=id=>document.getElementById(id),el=(tag,text='',className='')=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
const gradeSelect=q('grade-select'),subjectSelect=q('subject-filter'),termSelect=q('term-filter'),search=q('topic-search'),grid=q('lesson-grid'),catalogue=q('catalogue'),reader=q('reader'),planTerm=q('plan-term');
let grade='Primary 1',previousCard=null,limit=18;
function selectOption(value,label){const o=el('option',label);o.value=value;return o;}
function subjectOptions(){
 const subjects=[...new Set([...offerings(grade).flatMap(g=>g.subjects),...LESSONS.filter(x=>x.grade===grade).map(x=>x.subject)])];
 subjectSelect.replaceChildren(selectOption('all','All subjects'),...subjects.map(s=>selectOption(s,s)));
}
function initializeGrades(){
 for(const group of GRADE_GROUPS){
  const wrap=el('div','','grade-group');wrap.append(el('h3',group.label));
  for(const name of group.grades){
   const count=LESSONS.filter(x=>x.grade===name).length, button=el('button',name);button.type='button';button.dataset.grade=name;button.setAttribute('aria-pressed','false');button.append(el('small',String(count)));button.addEventListener('click',()=>chooseGrade(name));wrap.append(button);
   gradeSelect.append(selectOption(name,name));
  }
  q('grade-groups').append(wrap);
 }
}
function chooseGrade(name,{updateHash=true,focus=true}={}){
 if(!GRADES.includes(name))return;
 grade=name;gradeSelect.value=grade;subjectOptions();termSelect.value='all';planTerm.value='1';search.value='';
 for(const button of q('grade-groups').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.grade===grade));
 const group=GRADE_GROUPS.find(g=>g.grades.includes(grade));
 q('class-category').textContent=group.note;q('class-title').textContent=grade;
 q('class-total').textContent=LESSONS.filter(x=>x.grade===grade).length+' resources';
 catalogue.hidden=false;reader.hidden=true;
 if(updateHash&&location.hash!=='#'+gradeSlug(grade))history.replaceState(null,'','#'+gradeSlug(grade));
 refresh();renderCoverage();renderPlan();if(focus)q('class-title').focus({preventScroll:true});
}
function refresh(){limit=18;render();}
function render(){
 const results=filterLessons({grade,subject:subjectSelect.value,term:termSelect.value,query:search.value});
 q('results-status').textContent=results.length+' '+(results.length===1?'resource':'resources')+' shown'+(results.length>limit?' · first '+limit:'');
 grid.replaceChildren();
 for(const item of results.slice(0,limit)){
  const card=el('button','','lesson-card');card.type='button';card.dataset.lesson=item.id;card.setAttribute('aria-label','Open '+item.title+', '+item.subject);
  card.append(el('span',item.subject+' · '+(item.term?'Proposed term '+item.term:'Additional practice')+(item.week?' · Week '+item.week:''),'lesson-meta'),el('strong',item.title),el('p',item.kind==='lesson'?item.explanation.slice(0,137)+(item.explanation.length>137?'…':''):'Open the teaching plan, practice activities and answer guide.'),el('span',item.checks?item.checks.length+' practice questions · Study →':item.kind==='lesson'?'Study lesson →':'Read practice pack →','lesson-open'));
  card.addEventListener('click',()=>openLesson(item.id,card));grid.append(card);
 }
 q('more-lessons').hidden=results.length<=limit;
 if(!results.length){const empty=el('div','','empty');empty.append(el('h4','No matching learning resources'),el('p','Try a different term, subject or search. A subject with no resource needs authoring and educator review; it is not yet a delivered course.'));grid.append(empty);}
}
function renderPlan(){
 const plan=getTermPlan(grade,planTerm.value);const parent=q('week-list');parent.replaceChildren();if(!plan)return;
 let links=0;
 for(const w of plan.weeks){
  const details=el('details','','week-item');details.dataset.week=String(w.week);
  const goals=[['M',grade.startsWith('Nursery')?'Early numeracy':'Mathematics',w.math],['L',grade.startsWith('Nursery')?'Communication':'English',w.language]];
  const anchors=goals.map(([strand])=>getWeeklyLesson(grade,plan.term,w.week,strand));const count=anchors.filter(Boolean).length;links+=count;
  const summary=el('summary');summary.append(el('span','Week '+w.week,'week-number'),el('span',w.math+' · '+w.language,'week-overview'),el('span',count?count+' lesson'+(count===1?'':'s'):'Plan only','week-state'));details.append(summary);
  const inner=el('div','','week-goals');
  goals.forEach(([strand,label,objective],i)=>{
   const section=el('div','','week-goal');section.append(el('h4',label),el('p',objective,'objective'));
   const anchor=anchors[i];
   if(anchor){const button=el('button','Study: '+anchor.title+' →','week-open');button.type='button';button.dataset.anchor=anchor.id;button.addEventListener('click',()=>openLesson(anchor.id,button));section.append(button);}
   else section.append(el('p','Learning objective only · teacher-led material still needed.','week-pending'));
   inner.append(section);
  });details.append(inner);parent.append(details);
 }
 q('plan-summary').textContent='20 weekly objectives · '+links+' extended lessons · '+(20-links)+' objectives still need linked lessons';
}
function renderCoverage(){
 const parent=q('coverage-list');parent.replaceChildren();
 for(const group of offerings(grade)){
  const section=el('section','','coverage-group'),list=el('ul');section.append(el('h4',group.name),list);
  for(const subject of group.subjects){
   const li=el('li'),count=countSubject(grade,subject),button=el('button');button.type='button';button.dataset.covered=String(count>0);button.append(el('span',subject),el('span',count?count+' preview'+(count===1?'':'s'):'Not authored'));
   button.addEventListener('click',()=>{subjectSelect.value=subject;termSelect.value='all';search.value='';refresh();q('subject-filter').focus();q('subject-filter').scrollIntoView({block:'center'});});
   li.append(button);list.append(li);
  }
  parent.append(section);
 }
}
function addSection(title,content,{answer=false,practice=false}={}){
 const panel=el('section','','reader-section'+(practice?' practice-section':''));
 let target=panel;
 if(answer){const details=el('details');details.append(el('summary',title+' — reveal after practice'));panel.append(details);target=details;}
 else panel.append(el('h2',title));
 for(const block of content){if(block.kind==='list'){const list=el('ol');for(const value of block.items)list.append(el('li',value));target.append(list);}else for(const value of block.items)target.append(el('p',value));}
 q('reader-content').append(panel);
}
const block=value=>[{kind:'paragraph',items:[value]}];
function showReader(source,title,meta,notice){
 previousCard=source;q('reader-meta').textContent=meta;q('reader-title').textContent=title;q('reader-review').textContent=notice;q('reader-content').replaceChildren();
 catalogue.hidden=true;reader.hidden=false;q('reader-title').focus();window.scrollTo({top:0,behavior:'instant'});
}
const notice=grade=> 'Original supplementary teaching preview; educator review and detailed outcome mapping pending. '+(grade.startsWith('Nursery')?'Adult-guided and adapted to readiness. ':'')+'No grades, credentials or private records are collected here.';
function addChecks(checks){
 const questions=el('section','','reader-section practice-section');questions.append(el('h2','Independent practice'),el('p','Try each question on paper or discuss it before revealing the answer. No response is submitted.'));
 const list=el('ol','','practice-list');
 for(const check of checks){
  const li=el('li');if(check.subject)li.append(el('span',check.subject+' · '+check.title,'lesson-meta'));
  li.append(el('p',check.question));const details=el('details');details.append(el('summary','Reveal worked answer'),el('p',check.answer));li.append(details);list.append(li);
 }
 questions.append(list);q('reader-content').append(questions);
}
function openLesson(id,source){
 const item=getLesson(id);if(!item)return;
 showReader(source,item.title,item.grade+' · '+item.subject+' · '+(item.term?'Proposed term '+item.term:'Additional practice pack')+(item.week?' · Week '+item.week:''),notice(item.grade));
 if(item.kind==='lesson'){
  if(item.week!==null&&item.week!==undefined){const week=getTermPlan(item.grade,item.term)?.weeks.find(w=>w.week===item.week);if(week)addSection('Weekly learning objective',block(item.strand==='M'?week.math:week.language));}
  addSection('Understand',block(item.explanation));addSection('Worked example',block(item.example));
  const visual=renderTeachingVisual(item.id,el);if(visual)q('reader-content').append(visual);
  if(item.checks)addChecks(item.checks);else{addSection('Try it yourself',block(item.practice),{practice:true});addSection('Worked answer',block(item.answer),{answer:true});}
  addSection('Apply what you learned',block(item.activity));
 }else for(const section of item.sections)addSection(section.title,section.blocks,{answer:/\banswer\b/i.test(section.title),practice:/practice|worksheet/i.test(section.title)});
}
function openReview(){
 const term=Number(planTerm.value),checks=getTermReview(grade,term);
 showReader(q('open-review'),grade+' · Term '+term+' review',grade+' · Core language and numeracy · Proposed term '+term,notice(grade)+' This is an informal self-check on authored lessons, not a comprehensive term examination.');
 addSection('Before you begin',block('Review the available lessons first. Try each question without looking at the worked answer, then compare your reasoning. Mark topics you need to revisit on paper or discuss them with your educator.'));
 addChecks(checks);
 addSection('Review and reflect',block('Choose one answer you can now explain and one question you want to practise again. Ask an educator to help with the weeks and subjects that still need teaching material.'));
}
function back(){reader.hidden=true;catalogue.hidden=false;q('reader-content').replaceChildren();if(previousCard?.isConnected){previousCard.focus();previousCard.scrollIntoView({block:'center'});}else q('class-title').focus();previousCard=null;}
initializeGrades();q('grade-count').textContent=GRADES.length;q('lesson-count').textContent=LESSONS.length;q('objective-count').textContent=WEEKLY_PLANS.reduce((sum,p)=>sum+p.weeks.length*2,0);const fromHash=()=>GRADES.find(g=>gradeSlug(g)===location.hash.slice(1));chooseGrade(fromHash()||'Primary 1',{updateHash:false,focus:false});q('studio').hidden=false;
gradeSelect.addEventListener('change',()=>chooseGrade(gradeSelect.value));subjectSelect.addEventListener('change',refresh);termSelect.addEventListener('change',refresh);search.addEventListener('input',refresh);planTerm.addEventListener('change',renderPlan);q('open-review').addEventListener('click',openReview);
q('more-lessons').addEventListener('click',()=>{const previous=limit;limit+=18;render();grid.children[previous]?.focus();});
q('return-to-list').addEventListener('click',back);q('reader-back-bottom').addEventListener('click',back);q('print-lesson').addEventListener('click',()=>window.print());
window.addEventListener('hashchange',()=>{const name=fromHash();if(name)chooseGrade(name,{updateHash:false,focus:false});});

for(const link of document.querySelectorAll('.studio-quick-nav a'))link.addEventListener('click',event=>{const target=q(link.getAttribute('href').slice(1));if(target){event.preventDefault();target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'});}});
