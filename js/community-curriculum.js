import {isReviewedLesson,loadReviewedLesson,renderReviewedLesson} from './community-reviewed-lessons-013.js';
import {GRADES,GRADE_GROUPS,gradeSlug,offerings,LESSONS,WEEKLY_PLANS,filterLessons,countSubject,getLesson,getTermPlan,getWeeklyLesson,getTermReview,getSubjectTerm,COURSE_PLANS,getSubjectPlan,getSubjectWeeklyLesson,getSubjectReview,getAssessmentDraft,getIndependentAssessment,getSubjectPathways,getPathwayLabel} from './community-curriculum-model.js?v=20261225-pathways1';
import {renderTeachingVisual} from './community-teaching-visuals.js?v=20261223-course6';
import {browserPracticeStore,PRACTICE_KEY} from './community-practice-store.js?v=20261223-course6';
export function startCurriculum({account=null}={}){
const q=id=>document.getElementById(id),el=(tag,text='',className='')=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
const gradeSelect=q('grade-select'),subjectSelect=q('subject-filter'),termSelect=q('term-filter'),search=q('topic-search'),grid=q('lesson-grid'),catalogue=q('catalogue'),reader=q('reader'),planTerm=q('plan-term'),planSubject=q('plan-subject'),planPathway=q('plan-pathway'),subjectPathway=q('subject-pathway');
let grade='Primary 1',previousCard=null,limit=18,activeLesson=null,nextLesson=null;
const practiceStore=account?null:browserPracticeStore(new Set(LESSONS.filter(item=>!item.pathway).map(item=>item.id)));
const restored=account?{enabled:false,available:true,ids:account.initialIds}:practiceStore.read(),practiced=new Set(restored.ids);
const pathwayPracticed=new Set(); // Deliberately session-only; do not store language or faith choices.
const isPractised=id=>getLesson(id)?.pathway?pathwayPracticed.has(id):practiced.has(id);
const planChoice=()=>planPathway.value||null;
const subjectChoice=()=>subjectPathway.value||null;
const chosenLabel=(subject,pathway)=>pathway?getPathwayLabel(pathway):subject;
let accountBusy=false;
let rememberPractice=restored.enabled;
function storageMessage(message){q('practice-storage-status').textContent=message;}
function updatePracticeSettings(){if(!account)q('remember-practice').checked=rememberPractice;if(planChoice()){q('session-note').textContent='Pathway practice is kept for this visit only · never saved to your account or browser';return;}if(account){q('session-note').textContent='Saved to your approved account · informal practice only';return;}q('remember-practice').checked=rememberPractice;q('session-note').textContent=rememberPractice?'Remembered in this browser · no account records':'This visit only · no account records saved';}
function savePractice(){if(account)return;if(rememberPractice&&!practiceStore.write(practiced)){rememberPractice=false;const cleared=practiceStore.clear();updatePracticeSettings();storageMessage(cleared?'Saving is unavailable; practice is now session-only.':'Saving is unavailable. Clear this browser’s site data to remove any previous saved practice.');}}
function selectOption(value,label){const o=el('option',label);o.value=value;return o;}
function syncPathwayControl(control,label,subject,reset=false){
 const choices=getSubjectPathways(grade,subject),prior=reset?'':control.value;
 control.replaceChildren(selectOption('','Choose a pathway…'),...choices.map(({id,label})=>selectOption(id,label)));
 control.value=choices.some(c=>c.id===prior)?prior:'';
 control.disabled=!choices.length;q(label).hidden=!choices.length;
}
function syncPlanPathway(reset=false){syncPathwayControl(planPathway,'plan-pathway-label',planSubject.value,reset);}
function syncSubjectPathway(reset=false){syncPathwayControl(subjectPathway,'subject-pathway-label',subjectSelect.value,reset);}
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
 grade=name;gradeSelect.value=grade;subjectOptions();termSelect.value='all';planTerm.value='1';planSubject.value='core';search.value='';syncPlanPathway(true);syncSubjectPathway(true);
 document.body.dataset.learningStage=grade.startsWith('Nursery')?'early':grade.startsWith('Primary')?'primary':grade.startsWith('JSS')?'junior':'senior';
 for(const button of q('grade-groups').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.grade===grade));
 const group=GRADE_GROUPS.find(g=>g.grades.includes(grade));
 q('class-category').textContent=group.note;q('class-title').textContent=grade;
 q('class-total').textContent=LESSONS.filter(x=>x.grade===grade).length+' resources (including alternatives)';
 catalogue.hidden=false;reader.hidden=true;
 if(updateHash&&location.hash!=='#'+gradeSlug(grade))history.replaceState(null,'','#'+gradeSlug(grade));
 refresh();renderCoverage();renderPlan();if(focus)q('class-title').focus({preventScroll:true});
}
function refresh(){limit=18;render();}
function render(){
 const selectedSubject=subjectSelect.value,pathway=subjectChoice(),requiresChoice=getSubjectPathways(grade,selectedSubject).length>0;
 const results=requiresChoice&&!pathway?[]:filterLessons({grade,subject:selectedSubject,term:termSelect.value,query:search.value,pathway});
 q('results-status').textContent=results.length+' '+(results.length===1?'resource':'resources')+' shown'+(results.length>limit?' · first '+limit:'');
 grid.replaceChildren();
 for(const item of results.slice(0,limit)){
  const card=el('button','','lesson-card');card.type='button';card.dataset.lesson=item.id;card.setAttribute('aria-label','Open '+item.title+', '+chosenLabel(item.subject,item.pathway));
  card.append(el('span',chosenLabel(item.subject,item.pathway)+' · '+(item.term?'Proposed term '+item.term:'Additional practice')+(item.week?' · Week '+item.week:'')+(item.format==='subject-starter'?' · Shared starter':item.format==='subject-weekly'?' · '+item.stage:item.format==='focused-practice'?' · Focused practice':''),'lesson-meta'),el('strong',item.title),el('p',item.kind==='lesson'?item.explanation.slice(0,137)+(item.explanation.length>137?'…':''):'Open the teaching plan, practice activities and answer guide.'),el('span',item.checks?item.checks.length+' learning checks · Study →':item.kind==='lesson'?'Study lesson →':'Read practice pack →','lesson-open'));
  card.addEventListener('click',()=>openLesson(item.id,card));grid.append(card);
 }
 q('more-lessons').hidden=results.length<=limit;
 if(!results.length){const empty=el('div','','empty');empty.append(el('h4',requiresChoice&&!pathway?'Select a pathway':'No matching learning resources'),el('p',requiresChoice&&!pathway?'Choose the language or religious-studies pathway used by your school. No choice is selected automatically.':'Try a different term, subject or search. These materials are supplementary; check school-specific expectations with an educator.'));grid.append(empty);}
}
function progressFor(items){
 const count=items.filter(item=>isPractised(item.id)).length;
 q('session-count').textContent=count+' of '+items.length+' lessons marked practised';
 q('session-meter').max=Math.max(1,items.length);q('session-meter').value=count;
 const next=items.find(item=>!isPractised(item.id));
 q('continue-plan-panel').hidden=!next;
 q('continue-plan').dataset.lesson=next?.id||'';
 q('continue-title').textContent=next?'Week '+next.week+' · '+next.title:'';
}
function renderPlan(){
 if(account)q('member-clear-confirm').hidden=true;
 const plan=getTermPlan(grade,planTerm.value);const parent=q('week-list');parent.replaceChildren();if(!plan)return;
 const subject=planSubject.value,pathway=planChoice(),requiresChoice=getSubjectPathways(grade,subject).length>0;
 updatePracticeSettings();
 q('open-review').hidden=requiresChoice&&!pathway;
 if(account){q('member-clear-term').textContent=pathway?'Clear selected pathway practice':'Clear selected term';setAccountControls();}
 if(requiresChoice&&!pathway){
  q('open-assessment').hidden=true;q('open-exam').hidden=true;progressFor([]);
  q('plan-summary').textContent='Choose a pathway to load its separate 10-week term, review and independently authored assessment. No default choice.';
  parent.append(el('p','Select the language or religious-studies pathway used by your school. Choices are not stored.','week-pending'));return;
 }
 const paper=getAssessmentDraft(grade,subject,plan.term,pathway);
 q('open-assessment').hidden=!paper;
 const independent=getIndependentAssessment(grade,subject,plan.term,pathway);
 q('open-exam').hidden=!independent;
 q('open-exam').textContent=independent?.kind==='observation'?'Nursery observation guide':'Independent assessment draft';
 if(subject!=='core'){
  const outline=getSubjectPlan(grade,subject,plan.term,pathway);
  const weekly=outline?.weeks||[];
  const linked=weekly.map(w=>getSubjectWeeklyLesson(grade,subject,plan.term,w.week,pathway)).filter(Boolean);
  const extras=getSubjectTerm(grade,subject,plan.term,pathway).filter(x=>x.format!=='subject-weekly');
  progressFor(linked);
  q('plan-summary').textContent=(pathway?getPathwayLabel(pathway)+' · ':'')+weekly.length+' proposed weeks · '+linked.length+' linked lessons · '+(weekly.length-linked.length)+' planned only'+(linked.length===10?' · Complete linked supplementary material':' · Full teaching material still needed');
  if(!outline)parent.append(el('p','A proposed weekly outline is not available for this subject.','week-pending'));
  for(const w of weekly){
   const lesson=getSubjectWeeklyLesson(grade,subject,plan.term,w.week,pathway),details=el('details','','week-item subject-week');details.dataset.week=String(w.week);
   const summary=el('summary');summary.append(el('span','Week '+w.week,'week-number'),el('span',w.stage+' · '+w.topic,'week-overview'),el('span',lesson?(isPractised(lesson.id)?'Practised':'Linked lesson'):'Planned only','week-state'));details.append(summary);
   const inner=el('div','','week-goals'),section=el('div','','week-goal');section.append(el('h4',w.stage==='Learn'?'Concept and understanding':'Application and evidence'),el('p',w.objective,'objective'));
   if(lesson){const btn=el('button',(isPractised(lesson.id)?'Revisit: ':'Study: ')+lesson.title+' →','week-open');btn.type='button';btn.dataset.anchor=lesson.id;btn.addEventListener('click',()=>openLesson(lesson.id,btn));section.append(btn);}
   else section.append(el('p','Proposed objective only. A qualified educator must provide and review the complete teaching material.','week-pending'));
   inner.append(section);details.append(inner);parent.append(details);
  }
  if(extras.length){const wrap=el('details','','subject-extras');wrap.append(el('summary','Additional term resources · '+extras.length));for(const item of extras){
   const article=el('article','','subject-term-item');article.append(el('p',item.format==='subject-starter'?'Shared grade-band starter':'Supplementary lesson','lesson-meta'),el('h4',item.title),el('p',item.explanation));
   const btn=el('button','Study lesson →','week-open');btn.type='button';btn.dataset.subjectLesson=item.id;btn.addEventListener('click',()=>openLesson(item.id,btn));article.append(btn);wrap.append(article);
  }parent.append(wrap);}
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
   const li=el('li'),count=countSubject(grade,subject),choices=getSubjectPathways(grade,subject),button=el('button');button.type='button';button.dataset.covered=String(count>0||choices.length>0);button.append(el('span',subject),el('span',subject==='One trade subject'?'Choose a trade':choices.length?'Choose pathway · '+choices.length+' options':count?count+' preview'+(count===1?'':'s'):'Not authored'));
   button.addEventListener('click',()=>{if(subject==='One trade subject'){const trade=parent.querySelector('[data-subject-group=trade]');trade?.scrollIntoView({block:'center'});trade?.querySelector('button')?.focus();return;}subjectSelect.value=subject;syncSubjectPathway(true);termSelect.value='all';search.value='';refresh();q('subject-filter').focus();q('subject-filter').scrollIntoView({block:'center'});});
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
const notice=grade=> 'Original supplementary learning material; official detailed outcome mapping is not verified. '+(grade.startsWith('Nursery')?'Adult-guided and adapted to readiness. ':'')+(account?'Only your explicitly saved weekly practice markers are stored on your account. No grades or answers are saved.':'No grades, credentials or private records are collected here.');
function addChecks(checks){
 const questions=el('section','','reader-section practice-section');questions.append(el('h2',grade.startsWith('Nursery')?'Adult-guided practice':'Independent practice'),el('p',grade.startsWith('Nursery')?'Offer the child a comfortable picture, gesture, verbal response or observation. A teacher or caregiver can reveal the example response when ready. Nothing is submitted.':'Try each question on paper or discuss it before revealing the answer. No response is submitted.'));
 const list=el('ol','','practice-list');
 for(const check of checks){
  const li=el('li');if(check.subject)li.append(el('span',chosenLabel(check.subject,check.pathway)+' · '+check.title,'lesson-meta'));
  li.append(el('p',check.question));const details=el('details');details.append(el('summary','Reveal worked answer'),el('p',check.answer));li.append(details);list.append(li);
 }
 questions.append(list);q('reader-content').append(questions);
}
function openLesson(id,source){
 const item=getLesson(id);if(!item)return;
 activeLesson=item;nextLesson=null;
 if(item.format==='subject-weekly'){const plan=getSubjectPlan(item.grade,item.subject,item.term,item.pathway);const next=plan?.weeks[item.week];nextLesson=next?.lessonId?getLesson(next.lessonId):null;}
 else if(item.week){const plan=getTermPlan(item.grade,item.term);const list=plan.weeks.flatMap(w=>['M','L'].map(strand=>getWeeklyLesson(item.grade,item.term,w.week,strand))).filter(Boolean);nextLesson=list[list.findIndex(x=>x.id===id)+1]||null;}
 else if(item.term){const list=getSubjectTerm(item.grade,item.subject,item.term,item.pathway);nextLesson=list[list.findIndex(x=>x.id===id)+1]||null;}
 q('print-lesson').textContent='Print lesson';q('reader-next').hidden=!nextLesson;q('reader-next').textContent=item.week?'Next weekly lesson →':'Next term resource →';
 q('mark-practised').hidden=Boolean(account&&!item.pathway&&!account.canMark(item.id));updateReaderStatus();

 showReader(source,item.title,item.grade+' · '+chosenLabel(item.subject,item.pathway)+' · '+(item.term?'Proposed term '+item.term:'Additional practice pack')+(item.week?' · Week '+item.week:''),notice(item.grade)+(item.pathway?' This pathway’s choice and practice markers stay in this visit only.':'')+(item.format==='subject-starter'?' Shared grade-band starter; this does not constitute the complete subject term.':item.format==='focused-practice'?' Focused weekly lesson: use with an educator for extended teaching.':item.format==='subject-weekly'?' Original subject concept/application draft; the paired weeks build on one authored concept and must be reviewed by an educator.':''));
 if(isReviewedLesson(item.id)){
  const target=q('reader-content'),loading=el('p','Loading reviewed lesson…');loading.setAttribute('role','status');target.append(loading);
  const marker=q('mark-practised'),wasHidden=marker.hidden;marker.hidden=true;
  void loadReviewedLesson(item.id).then(lesson=>{
   if(!loading.isConnected||activeLesson!==item||reader.hidden)return;
   target.replaceChildren();
   q('reader-title').textContent=lesson.title;
   q('reader-review').textContent=notice(item.grade)+' Educator-reviewed supplementary lesson. Teacher-only assessment materials are separate.';
   renderReviewedLesson(target,lesson);
   marker.hidden=wasHidden;updateReaderStatus();
  }).catch(()=>{if(loading.isConnected){loading.textContent='The reviewed lesson is not available on this device. Reconnect and reload, or download the public learning collection for offline use.';}});
  return;
 }
 if(item.kind==='lesson'){
  if(item.format==='subject-weekly')addSection('Weekly learning objective',block(item.objective));
  else if(item.week!==null&&item.week!==undefined){const week=getTermPlan(item.grade,item.term)?.weeks.find(w=>w.week===item.week);if(week)addSection('Weekly learning objective',block(item.strand==='M'?week.math:week.language));}
  addSection('Understand',block(item.explanation));addSection('Worked example',block(item.example));
  const visual=renderTeachingVisual(item.id,el)||(item.relatedLesson?renderTeachingVisual(item.relatedLesson,el):null);if(visual)q('reader-content').append(visual);
  if(item.checks)addChecks(item.checks);else{addSection('Try it yourself',block(item.practice),{practice:true});addSection('Worked answer',block(item.answer),{answer:true});}
  addSection('Apply what you learned',block(item.activity));
  if(item.teacherNote)addSection('Classroom teaching plan',block(item.teacherNote));
  if(item.checks){const guide=el('details','','teacher-guide');guide.append(el('summary','Educator guide · teaching and feedback'),el('h3','Suggested teaching routine'),el('p',item.grade.startsWith('Nursery')?'Model with a familiar illustration and allow the child to choose how to respond.':'Introduce the objective and model the worked example before independent practice.'),el('p','Success evidence: the learner can explain or demonstrate the key idea and answer the first practice question. Accept equivalent correct reasoning and accessible responses.'),el('h3','Marking and support'),el('p','Use the authored answer and explanation as a guide; identify the specific misconception rather than assigning a formal grade. Extend with a new example only if the learner is ready. Check local curriculum requirements and subject accuracy before classroom use.'));q('reader-content').append(guide);}
 }else for(const section of item.sections)addSection(section.title,section.blocks,{answer:/\banswer\b/i.test(section.title),practice:/practice|worksheet/i.test(section.title)});
}
function updateReaderStatus(){
 if(!activeLesson)return;
 const done=isPractised(activeLesson.id);q('mark-practised').disabled=accountBusy;q('mark-practised').textContent=done?'Practised ✓ · Undo':'Mark as practised';q('mark-practised').setAttribute('aria-pressed',String(done));if(activeLesson.pathway){q('reader-session-status').textContent=done?'Marked practised for this visit only. No pathway choice or marker is saved.':'Pathway practice is session-only. No choice or marker is saved.';return;}if(account){q('reader-session-status').textContent=!account.canMark(activeLesson.id)?'Only linked weekly lessons are tracked on your account.':accountBusy?'Saving account practice…':done?'Saved as practised to your account. Not an assessed grade.':'Mark the lesson when ready to save your practice on your account.';return;}q('reader-session-status').textContent=done?(rememberPractice?'Marked practised on this browser, not an assessed grade.':'Marked practised for this visit, not an assessed grade.'):(rememberPractice?'Practice choices are remembered on this browser only.':'Practice status is kept only while this page is open.');
}
function openReview(){
 if(getSubjectPathways(grade,planSubject.value).length&&!planChoice())return;
 activeLesson=null;nextLesson=null;q('mark-practised').hidden=true;q('reader-next').hidden=true;q('print-lesson').textContent='Print review';q('reader-session-status').textContent='This self-check is informal; no results are stored.';
 const term=Number(planTerm.value),subject=planSubject.value,pathway=planChoice(),weekly=getSubjectReview(grade,subject,term,pathway),checks=subject==='core'?getTermReview(grade,term):weekly.length?weekly:getSubjectTerm(grade,subject,term,pathway).filter(x=>x.practice).map(u=>({question:u.practice,answer:u.answer,subject:u.subject,title:u.title,id:u.id}));
 showReader(q('open-review'),grade+' · '+(pathway?getPathwayLabel(pathway)+' · ':'')+'Term '+term+' review',grade+' · '+(subject==='core'?'Core language and numeracy':chosenLabel(subject,pathway))+' · Proposed term '+term,notice(grade)+' This is an informal self-check on authored lessons, not a comprehensive term examination.');
 addSection('Before you begin',block('Review the linked lessons first. Try each question without looking at the worked answer, then compare your reasoning. For core and linked subject weeks, there is one check for each linked weekly objective. Mark topics you need to revisit on paper or discuss them with your educator.'));
 if(checks.length)addChecks(checks);else addSection('Review availability',block('No review questions are currently authored for this selection.'));
 addSection('Review and reflect',block('Choose one answer you can now explain and one question you want to practise again. Ask an educator for additional examples, depth and subject-specific assessment.'));
}
function openAssessment(independent=false){
 const paper=independent?getIndependentAssessment(grade,planSubject.value,Number(planTerm.value),planChoice()):getAssessmentDraft(grade,planSubject.value,Number(planTerm.value),planChoice());if(!paper)return;
 const unscored=paper.totalMarks===null,observation=paper.kind==='observation';
 activeLesson=null;nextLesson=null;q('mark-practised').hidden=true;q('reader-next').hidden=true;q('print-lesson').textContent=observation?'Print observation tasks':'Print paper';
 q('reader-session-status').textContent='Teacher-review draft only. No marks, observations or responses are saved.';
 const subject=paper.subject==='core'?'Core language and numeracy':chosenLabel(paper.subject,paper.pathway);
 const title=observation?'observation guide':independent?'independent assessment draft':'practice paper';
 const marking=unscored?'Unscored':paper.totalMarks+' suggested marks';
 const explanation=observation?' Observe through safe play or pictures without scoring, ranking or forcing responses. Tasks are separate from weekly practice. Educator review is required.':independent?' Independently authored tasks and suggested marking criteria cover the five topic pairs. This is a draft for educator moderation, not an approved formal examination.':' Draft practice assessment reuses linked weekly questions; not an independent or official exam. Educator must validate timing and marking or observation guidance.';
 showReader(q(independent?'open-exam':'open-assessment'),grade+' · '+(paper.pathway?subject+' · ':'')+'Term '+paper.term+' '+title,subject+' · '+marking+' · '+paper.duration,notice(grade)+explanation);
 const container=q('reader-content');
 const header=el('section','','paper-intro');
 header.append(el('p',unscored?'Adults may adapt tasks to readiness, communication and sensory needs. Offer choices, including observing or pausing. Do not collect identifying information.':'Complete on paper or discuss orally where appropriate. Show reasoning or examples. Do not enter identifying information.'),el('p',observation?'Observe understanding over ordinary learning activities. The guide describes possible evidence, not scores or judgments about children.':independent?'Each task has '+paper.questions[0].marks+' suggested marks. Use its own marking criteria in the separate guide, accept equivalent correct reasoning, and moderate before use.':unscored?'Use the example response only to support learning; do not score or compare children.':'Suggested marking: 2 points for complete correct response or equivalent reasoning, 1 for relevant partial understanding, 0 for incorrect or absent response. Adapt with educator review.'));
 const mode=el('button',observation?'Open observation evidence':'Open separate answer guide','secondary-button paper-mode');mode.type='button';mode.setAttribute('aria-pressed','false');header.append(mode);container.append(header);
 const body=el('section','','assessment-paper');container.append(body);let answers=false;
 function renderPaper(){
  body.replaceChildren(el('h2',answers?(observation?'Educator observation evidence':independent?'Educator marking guide':'Educator answer guide'):(observation?'Observation tasks':independent?'Assessment questions':'Practice questions')));
  const list=el('ol','','assessment-list');
  paper.questions.forEach(question=>{
   const li=el('li');li.append(el('p','Week '+question.week+' · '+chosenLabel(question.subject,question.pathway),'lesson-meta'),el('p',question.question));
   if(!unscored)li.append(el('span','['+question.marks+' suggested marks]','paper-marks'));
   if(answers)li.append(el('p',question.answer,'paper-answer'));else if(!unscored){const space=el('div','','answer-lines');space.setAttribute('aria-hidden','true');li.append(space);}list.append(li);
  });body.append(list);
  mode.textContent=answers?(observation?'Return to observation tasks':'Return to question paper'):(observation?'Open observation evidence':'Open separate answer guide');mode.setAttribute('aria-pressed',String(answers));q('print-lesson').textContent=answers?(observation?'Print observation evidence':'Print answer guide'):(observation?'Print observation tasks':'Print paper');
 }
 mode.addEventListener('click',()=>{answers=!answers;renderPaper();});renderPaper();
}
function back(){
 reader.hidden=true;catalogue.hidden=false;q('reader-content').replaceChildren();
 const prev=previousCard,week=prev?.dataset.anchor?getLesson(prev.dataset.anchor)?.week:null;renderPlan();
 const focusTarget=week?q('week-list').querySelector('[data-week="'+week+'"]'):prev?.dataset.subjectLesson?q('week-list').querySelector('[data-subject-lesson="'+prev.dataset.subjectLesson+'"]'):prev;
 if(week&&focusTarget){focusTarget.open=true;const button=focusTarget.querySelector('[data-anchor="'+prev.dataset.anchor+'"]');button?.focus();focusTarget.scrollIntoView({block:'center'});}
 else if(focusTarget?.isConnected&&!focusTarget.closest('[hidden]')){const disclosure=focusTarget.closest('details');if(disclosure)disclosure.open=true;focusTarget.focus();focusTarget.scrollIntoView({block:'center'});}else q('class-title').focus();
 previousCard=null;activeLesson=null;nextLesson=null;
}
initializeGrades();q('grade-count').textContent=GRADES.length;q('lesson-count').textContent=LESSONS.length;q('objective-count').textContent=WEEKLY_PLANS.reduce((sum,p)=>sum+p.weeks.length*2,0);q('course-count').textContent=COURSE_PLANS.length;const fromHash=()=>GRADES.find(g=>gradeSlug(g)===location.hash.slice(1));chooseGrade(fromHash()||'Primary 1',{updateHash:false,focus:false});q('studio').hidden=false;updatePracticeSettings();if(!restored.available)storageMessage('This browser could not load remembered practice. Session practice remains available.');if(['#weekly-plan','#subject-coverage','#all-resources'].includes(location.hash))requestAnimationFrame(()=>q(location.hash.slice(1))?.scrollIntoView({block:'start'}));
gradeSelect.addEventListener('change',()=>chooseGrade(gradeSelect.value));subjectSelect.addEventListener('change',()=>{syncSubjectPathway(true);refresh();});subjectPathway.addEventListener('change',refresh);termSelect.addEventListener('change',refresh);search.addEventListener('input',refresh);planTerm.addEventListener('change',renderPlan);planSubject.addEventListener('change',()=>{syncPlanPathway(true);renderPlan();});planPathway.addEventListener('change',renderPlan);q('open-review').addEventListener('click',openReview);q('open-assessment').addEventListener('click',()=>openAssessment(false));q('open-exam').addEventListener('click',()=>openAssessment(true));q('continue-plan').addEventListener('click',()=>{const id=q('continue-plan').dataset.lesson;if(id)openLesson(id,q('continue-plan'));});
if(!account){q('remember-practice').addEventListener('change',()=>{if(q('remember-practice').checked){rememberPractice=practiceStore.write(practiced);storageMessage(rememberPractice?'Practice will be remembered on this browser.':'This browser could not save practice; session-only mode remains active.');}else{rememberPractice=false;storageMessage(practiceStore.clear()?'Saved practice cleared. Current visit stays available.':'Could not clear saved practice. Clear browser site data before sharing this device.');}updatePracticeSettings();});
q('forget-practice').addEventListener('click',()=>{rememberPractice=false;practiced.clear();pathwayPracticed.clear();const cleared=practiceStore.clear();updatePracticeSettings();renderPlan();storageMessage(cleared?'All saved practice and current practice markers cleared.':'Current markers cleared. Browser site data must be cleared to remove saved practice.');});
}else{
 q('member-refresh-markers').addEventListener('click',async()=>{if(accountBusy)return;accountBusy=true;setAccountControls();storageMessage('Refreshing account practice…');try{const ids=await account.load();practiced.clear();ids.forEach(id=>practiced.add(id));renderPlan();storageMessage('Account practice refreshed.');}catch(error){account.onError(error);storageMessage('Could not refresh account practice. Check your connection.');}finally{accountBusy=false;setAccountControls();if(activeLesson)updateReaderStatus();}});
 q('member-clear-term').addEventListener('click',()=>{if(getSubjectPathways(grade,planSubject.value).length&&!planChoice())return;q('member-clear-confirm').hidden=false;if(planChoice()){q('member-clear-confirm-text').textContent='Clear this visit’s practice for '+grade+' · '+getPathwayLabel(planChoice())+' · Term '+planTerm.value+'? No account markers will change.';q('member-confirm-clear').textContent='Clear pathway practice';return;}q('member-confirm-clear').textContent='Clear term on all devices';q('member-clear-confirm-text').textContent='Clear saved markers for '+grade+' · '+planSubject.options[planSubject.selectedIndex].text+' · Term '+planTerm.value+'? This removes those markers on all devices.';});
 q('member-cancel-clear').addEventListener('click',()=>{q('member-clear-confirm').hidden=true;});
 q('member-confirm-clear').addEventListener('click',async()=>{if(accountBusy)return;const pathway=planChoice();if(getSubjectPathways(grade,planSubject.value).length){if(!pathway)return;for(const entry of getSubjectTerm(grade,planSubject.value,Number(planTerm.value),pathway))pathwayPracticed.delete(entry.id);renderPlan();storageMessage('Selected pathway practice cleared for this visit.');return;}accountBusy=true;setAccountControls();q('member-clear-confirm').hidden=true;try{applyAccountPlan(await account.clear(grade,planSubject.value,Number(planTerm.value)));storageMessage('Selected term practice cleared from your account.');}catch(error){account.onError(error);storageMessage('Could not clear account practice. Check your connection.');}finally{accountBusy=false;setAccountControls();renderPlan();}});
}
function applyAccountPlan(result){for(const id of account.planIds(result.planId))if(id)practiced.delete(id);for(const id of result.ids)practiced.add(id);}
function setAccountControls(){if(!account)return;for(const id of ['member-refresh-markers','member-clear-term','member-confirm-clear'])q(id).disabled=accountBusy||(id!=='member-refresh-markers'&&getSubjectPathways(grade,planSubject.value).length>0&&!planChoice());}
q('more-lessons').addEventListener('click',()=>{const previous=limit;limit+=18;render();grid.children[previous]?.focus();});
q('return-to-list').addEventListener('click',back);q('reader-back-bottom').addEventListener('click',back);q('print-lesson').addEventListener('click',()=>window.print());
q('mark-practised').addEventListener('click',async()=>{
 if(!activeLesson||accountBusy)return;const id=activeLesson.id,marked=!isPractised(id);
 if(activeLesson.pathway){if(marked)pathwayPracticed.add(id);else pathwayPracticed.delete(id);updateReaderStatus();return;}
 if(!account){if(marked)practiced.add(id);else practiced.delete(id);savePractice();updateReaderStatus();return;}
 if(!account.canMark(id))return;accountBusy=true;setAccountControls();updateReaderStatus();
 let failed=false;try{applyAccountPlan(await account.setMarked(id,marked));renderPlan();}catch(error){failed=true;account.onError(error);}
 finally{accountBusy=false;setAccountControls();if(activeLesson){updateReaderStatus();if(failed&&activeLesson.id===id)q('reader-session-status').textContent='Practice was not saved. Your previous marker is unchanged. Try again online.';}if(failed)storageMessage('Account practice was not saved. Try again online.');}
});q('reader-next').addEventListener('click',()=>{if(nextLesson)openLesson(nextLesson.id,null);});
// A sibling tab clearing this browser's saved progress must not be undone by a stale opt-in tab.
if(!account)window.addEventListener('storage',event=>{
 if(!rememberPractice||(event.key!==PRACTICE_KEY&&event.key!==null))return;
 const state=practiceStore.read();
 practiced.clear();for(const id of state.ids)practiced.add(id);
 rememberPractice=state.enabled;updatePracticeSettings();renderPlan();
 if(activeLesson)updateReaderStatus();
 storageMessage(rememberPractice?'Remembered practice updated from another tab.':'Practice memory was disabled or cleared in another tab.');
});
window.addEventListener('hashchange',()=>{const name=fromHash();if(name)chooseGrade(name,{updateHash:false,focus:false});});

for(const link of document.querySelectorAll('.studio-quick-nav a'))link.addEventListener('click',event=>{const target=q(link.getAttribute('href').slice(1));if(target){event.preventDefault();target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'});}});

}
if(document.body.dataset.practiceMode!=='member')startCurriculum();
