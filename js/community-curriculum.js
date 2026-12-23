import {GRADES,GRADE_GROUPS,gradeSlug,offerings,LESSONS,WEEKLY_PLANS,filterLessons,countSubject,getLesson,getTermPlan,getWeeklyLesson,getTermReview,getSubjectTerm} from './community-curriculum-model.js?v=20261223-core3';
import {renderTeachingVisual} from './community-teaching-visuals.js?v=20261223-core3';
const q=id=>document.getElementById(id),el=(tag,text='',className='')=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
const gradeSelect=q('grade-select'),subjectSelect=q('subject-filter'),termSelect=q('term-filter'),search=q('topic-search'),grid=q('lesson-grid'),catalogue=q('catalogue'),reader=q('reader'),planTerm=q('plan-term'),planSubject=q('plan-subject');
let grade='Primary 1',previousCard=null,limit=18,activeLesson=null,nextLesson=null;
const practiced=new Set();
function selectOption(value,label){const o=el('option',label);o.value=value;return o;}
function subjectOptions(){
 const subjects=[...new Set([...offerings(grade).flatMap(g=>g.subjects),...LESSONS.filter(x=>x.grade===grade).map(x=>x.subject)])].filter(s=>s!=='One trade subject');
 subjectSelect.replaceChildren(selectOption('all','All subjects'),...subjects.map(s=>selectOption(s,s)));
 planSubject.replaceChildren(selectOption('core','Core language + numeracy'),...subjects.filter(s=>!['One trade subject','Mathematics','Early numeracy','English Studies','English Language','Language and communication','General Mathematics'].includes(s)).map(s=>selectOption(s,s)));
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
 grade=name;gradeSelect.value=grade;subjectOptions();termSelect.value='all';planTerm.value='1';planSubject.value='core';search.value='';
 document.body.dataset.learningStage=grade.startsWith('Nursery')?'early':grade.startsWith('Primary')?'primary':grade.startsWith('JSS')?'junior':'senior';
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
  card.append(el('span',item.subject+' · '+(item.term?'Proposed term '+item.term:'Additional practice')+(item.week?' · Week '+item.week:'')+(item.format==='subject-starter'?' · Shared starter':item.format==='focused-practice'?' · Focused practice':''),'lesson-meta'),el('strong',item.title),el('p',item.kind==='lesson'?item.explanation.slice(0,137)+(item.explanation.length>137?'…':''):'Open the teaching plan, practice activities and answer guide.'),el('span',item.checks?item.checks.length+' learning checks · Study →':item.kind==='lesson'?'Study lesson →':'Read practice pack →','lesson-open'));
  card.addEventListener('click',()=>openLesson(item.id,card));grid.append(card);
 }
 q('more-lessons').hidden=results.length<=limit;
 if(!results.length){const empty=el('div','','empty');empty.append(el('h4','No matching learning resources'),el('p','Try a different term, subject or search. A subject with no resource needs authoring and educator review; it is not yet a delivered course.'));grid.append(empty);}
}
function progressFor(items){
 const count=items.filter(item=>practiced.has(item.id)).length;
 q('session-count').textContent=count+' of '+items.length+' lessons marked practised';
 q('session-meter').max=Math.max(1,items.length);q('session-meter').value=count;
}
function renderPlan(){
 const plan=getTermPlan(grade,planTerm.value);const parent=q('week-list');parent.replaceChildren();if(!plan)return;
 if(planSubject.value!=='core'){
  const items=getSubjectTerm(grade,planSubject.value,plan.term);progressFor(items);
  q('plan-summary').textContent=items.length+' term resource'+(items.length===1?'':'s')+' · starter sequence only; detailed weekly course still needed';
  for(const item of items){
   const article=el('article','','subject-term-item');
   article.append(el('p',item.format==='subject-starter'?'Shared grade-band starter':'Supplementary lesson','lesson-meta'),el('h4',item.title),el('p',item.explanation));
   const btn=el('button','Study lesson →','week-open');btn.type='button';btn.dataset.subjectLesson=item.id;btn.addEventListener('click',()=>openLesson(item.id,btn));article.append(btn);parent.append(article);
  }
  return;
 }
 let links=0;const units=[];
 for(const w of plan.weeks){
  const details=el('details','','week-item');details.dataset.week=String(w.week);
  const goals=[['M',grade.startsWith('Nursery')?'Early numeracy':'Mathematics',w.math],['L',grade.startsWith('Nursery')?'Communication':'English',w.language]];
  const anchors=goals.map(([strand])=>getWeeklyLesson(grade,plan.term,w.week,strand));const count=anchors.filter(Boolean).length;links+=count;units.push(...anchors.filter(Boolean));
  const done=anchors.filter(x=>x&&practiced.has(x.id)).length;
  const summary=el('summary');summary.append(el('span','Week '+w.week,'week-number'),el('span',w.math+' · '+w.language,'week-overview'),el('span',done?done+'/'+count+' practised':count?count+' lesson'+(count===1?'':'s'):'Plan only','week-state'));details.append(summary);
  const inner=el('div','','week-goals');
  goals.forEach(([strand,label,objective],i)=>{
   const section=el('div','','week-goal');section.append(el('h4',label),el('p',objective,'objective'));
   const anchor=anchors[i];
   if(anchor){const button=el('button',(practiced.has(anchor.id)?'Practised · Revisit: ':'Study: ')+anchor.title+' →','week-open');button.type='button';button.dataset.anchor=anchor.id;button.addEventListener('click',()=>openLesson(anchor.id,button));section.append(button);}
   else section.append(el('p','Learning objective only · teacher-led material still needed.','week-pending'));
   inner.append(section);
  });details.append(inner);parent.append(details);
 }
 q('plan-summary').textContent='20 weekly objectives · '+links+' linked lessons · '+(20-links)+' objectives still need linked lessons';
 progressFor(units);
}
function renderCoverage(){
 const parent=q('coverage-list');parent.replaceChildren();
 for(const group of offerings(grade)){
  const section=el('section','','coverage-group'),list=el('ul');if(group.name.startsWith('Trade choices'))section.dataset.subjectGroup='trade';section.append(el('h4',group.name),list);
  for(const subject of group.subjects){
   const li=el('li'),count=countSubject(grade,subject),button=el('button');button.type='button';button.dataset.covered=String(count>0);button.append(el('span',subject),el('span',subject==='One trade subject'?'Choose a trade':count?count+' preview'+(count===1?'':'s'):'Not authored'));
   button.addEventListener('click',()=>{if(subject==='One trade subject'){const trade=parent.querySelector('[data-subject-group=trade]');trade?.scrollIntoView({block:'center'});trade?.querySelector('button')?.focus();return;}subjectSelect.value=subject;termSelect.value='all';search.value='';refresh();q('subject-filter').focus();q('subject-filter').scrollIntoView({block:'center'});});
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
 if(source)previousCard=source;q('reader-meta').textContent=meta;q('reader-title').textContent=title;q('reader-review').textContent=notice;q('reader-content').replaceChildren();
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
 activeLesson=item;nextLesson=null;
 if(item.week){const plan=getTermPlan(item.grade,item.term);const list=plan.weeks.flatMap(w=>['M','L'].map(strand=>getWeeklyLesson(item.grade,item.term,w.week,strand))).filter(Boolean);nextLesson=list[list.findIndex(x=>x.id===id)+1]||null;}
 else if(item.term){const list=getSubjectTerm(item.grade,item.subject,item.term);nextLesson=list[list.findIndex(x=>x.id===id)+1]||null;}
 q('reader-next').hidden=!nextLesson;q('reader-next').textContent=item.week?'Next weekly lesson →':'Next term resource →';
 q('mark-practised').hidden=false;updateReaderStatus();

 showReader(source,item.title,item.grade+' · '+item.subject+' · '+(item.term?'Proposed term '+item.term:'Additional practice pack')+(item.week?' · Week '+item.week:''),notice(item.grade)+(item.format==='subject-starter'?' Shared grade-band starter; this does not constitute the complete subject term.':item.format==='focused-practice'?' Focused weekly lesson: use with an educator for extended teaching.':''));
 if(item.kind==='lesson'){
  if(item.week!==null&&item.week!==undefined){const week=getTermPlan(item.grade,item.term)?.weeks.find(w=>w.week===item.week);if(week)addSection('Weekly learning objective',block(item.strand==='M'?week.math:week.language));}
  addSection('Understand',block(item.explanation));addSection('Worked example',block(item.example));
  const visual=renderTeachingVisual(item.id,el);if(visual)q('reader-content').append(visual);
  if(item.checks)addChecks(item.checks);else{addSection('Try it yourself',block(item.practice),{practice:true});addSection('Worked answer',block(item.answer),{answer:true});}
  addSection('Apply what you learned',block(item.activity));
  if(item.checks){const guide=el('details','','teacher-guide');guide.append(el('summary','Educator guide · teaching and feedback'),el('h3','Suggested teaching routine'),el('p',item.grade.startsWith('Nursery')?'Model with a familiar illustration and allow the child to choose how to respond.':'Introduce the objective and model the worked example before independent practice.'),el('p','Success evidence: the learner can explain or demonstrate the key idea and answer the first practice question. Accept equivalent correct reasoning and accessible responses.'),el('h3','Marking and support'),el('p','Use the authored answer and explanation as a guide; identify the specific misconception rather than assigning a formal grade. Extend with a new example only if the learner is ready. Check local curriculum requirements and subject accuracy before classroom use.'));q('reader-content').append(guide);}
 }else for(const section of item.sections)addSection(section.title,section.blocks,{answer:/\banswer\b/i.test(section.title),practice:/practice|worksheet/i.test(section.title)});
}
function updateReaderStatus(){
 if(!activeLesson)return;
 const done=practiced.has(activeLesson.id);q('mark-practised').textContent=done?'Practised ✓ · Undo':'Mark as practised';q('mark-practised').setAttribute('aria-pressed',String(done));q('reader-session-status').textContent=done?'Marked practised for this visit, not an assessed grade.':'Practice status is kept only while this page is open.';
}
function openReview(){
 activeLesson=null;nextLesson=null;q('mark-practised').hidden=true;q('reader-next').hidden=true;q('reader-session-status').textContent='This self-check is informal; no results are stored.';
 const term=Number(planTerm.value),subject=planSubject.value,checks=subject==='core'?getTermReview(grade,term):getSubjectTerm(grade,subject,term).filter(x=>x.practice).map(u=>({question:u.practice,answer:u.answer,subject:u.subject,title:u.title,id:u.id}));
 showReader(q('open-review'),grade+' · Term '+term+' review',grade+' · '+(subject==='core'?'Core language and numeracy':subject)+' · Proposed term '+term,notice(grade)+' This is an informal self-check on authored lessons, not a comprehensive term examination.');
 addSection('Before you begin',block('Review the linked lessons first. Try each question without looking at the worked answer, then compare your reasoning. For core subjects, there is one check for each weekly objective. Mark topics you need to revisit on paper or discuss them with your educator.'));
 if(checks.length)addChecks(checks);else addSection('Review availability',block('No review questions are currently authored for this selection.'));
 addSection('Review and reflect',block('Choose one answer you can now explain and one question you want to practise again. Ask an educator for additional examples, depth and subject-specific assessment.'));
}
function back(){
 reader.hidden=true;catalogue.hidden=false;q('reader-content').replaceChildren();
 const prev=previousCard,week=prev?.dataset.anchor?getLesson(prev.dataset.anchor)?.week:null;renderPlan();
 const focusTarget=week?q('week-list').querySelector('[data-week="'+week+'"]'):prev?.dataset.subjectLesson?q('week-list').querySelector('[data-subject-lesson="'+prev.dataset.subjectLesson+'"]'):prev;
 if(week&&focusTarget){focusTarget.open=true;const button=focusTarget.querySelector('[data-anchor="'+prev.dataset.anchor+'"]');button?.focus();focusTarget.scrollIntoView({block:'center'});}
 else if(focusTarget?.isConnected){focusTarget.focus();focusTarget.scrollIntoView({block:'center'});}else q('class-title').focus();
 previousCard=null;activeLesson=null;nextLesson=null;
}
initializeGrades();q('grade-count').textContent=GRADES.length;q('lesson-count').textContent=LESSONS.length;q('objective-count').textContent=WEEKLY_PLANS.reduce((sum,p)=>sum+p.weeks.length*2,0);const fromHash=()=>GRADES.find(g=>gradeSlug(g)===location.hash.slice(1));chooseGrade(fromHash()||'Primary 1',{updateHash:false,focus:false});q('studio').hidden=false;
gradeSelect.addEventListener('change',()=>chooseGrade(gradeSelect.value));subjectSelect.addEventListener('change',refresh);termSelect.addEventListener('change',refresh);search.addEventListener('input',refresh);planTerm.addEventListener('change',renderPlan);planSubject.addEventListener('change',renderPlan);q('open-review').addEventListener('click',openReview);
q('more-lessons').addEventListener('click',()=>{const previous=limit;limit+=18;render();grid.children[previous]?.focus();});
q('return-to-list').addEventListener('click',back);q('reader-back-bottom').addEventListener('click',back);q('print-lesson').addEventListener('click',()=>window.print());
q('mark-practised').addEventListener('click',()=>{if(!activeLesson)return;if(practiced.has(activeLesson.id))practiced.delete(activeLesson.id);else practiced.add(activeLesson.id);updateReaderStatus();});q('reader-next').addEventListener('click',()=>{if(nextLesson)openLesson(nextLesson.id,null);});
window.addEventListener('hashchange',()=>{const name=fromHash();if(name)chooseGrade(name,{updateHash:false,focus:false});});

for(const link of document.querySelectorAll('.studio-quick-nav a'))link.addEventListener('click',event=>{const target=q(link.getAttribute('href').slice(1));if(target){event.preventDefault();target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'});}});
