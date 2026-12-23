import {GRADES,GRADE_GROUPS,gradeSlug,offerings,LESSONS,filterLessons,countSubject,getLesson} from './community-curriculum-model.js';
const q=id=>document.getElementById(id),el=(tag,text='',className='')=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;};
const gradeSelect=q('grade-select'),subjectSelect=q('subject-filter'),termSelect=q('term-filter'),search=q('topic-search'),grid=q('lesson-grid'),catalogue=q('catalogue'),reader=q('reader');
let grade='Primary 1',previousCard=null;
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
 grade=name;gradeSelect.value=grade;subjectOptions();termSelect.value='all';search.value='';
 for(const button of q('grade-groups').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.grade===grade));
 const group=GRADE_GROUPS.find(g=>g.grades.includes(grade));
 q('class-category').textContent=group.note;q('class-title').textContent=grade;
 q('class-total').textContent=LESSONS.filter(x=>x.grade===grade).length+' resources';
 catalogue.hidden=false;reader.hidden=true;
 if(updateHash&&location.hash!=='#'+gradeSlug(grade))history.replaceState(null,'','#'+gradeSlug(grade));
 render();renderCoverage();if(focus)q('class-title').focus({preventScroll:true});
}
function render(){
 const results=filterLessons({grade,subject:subjectSelect.value,term:termSelect.value,query:search.value});
 q('results-status').textContent=results.length+' '+(results.length===1?'resource':'resources')+' shown';
 grid.replaceChildren();
 for(const item of results){
  const card=el('button','','lesson-card');card.type='button';card.dataset.lesson=item.id;card.setAttribute('aria-label','Open '+item.title+', '+item.subject);
  card.append(el('span',item.subject+' · '+(item.term?'Proposed term '+item.term:'Additional practice'),'lesson-meta'),el('strong',item.title),el('p',item.kind==='lesson'?item.explanation.slice(0,137)+(item.explanation.length>137?'…':''):'Open the teaching plan, practice activities and answer guide.'),el('span',item.kind==='lesson'?'Study lesson →':'Read practice pack →','lesson-open'));
  card.addEventListener('click',()=>openLesson(item.id,card));grid.append(card);
 }
 if(!results.length){const empty=el('div','','empty');empty.append(el('h4','No matching learning resources'),el('p','Try a different term, subject or search. A subject with no resource needs authoring and educator review; it is not yet a delivered course.'));grid.append(empty);}
}
function renderCoverage(){
 const parent=q('coverage-list');parent.replaceChildren();
 for(const group of offerings(grade)){
  const section=el('section','','coverage-group'),list=el('ul');section.append(el('h4',group.name),list);
  for(const subject of group.subjects){
   const li=el('li'),count=countSubject(grade,subject),button=el('button');button.type='button';button.dataset.covered=String(count>0);button.append(el('span',subject),el('span',count?count+' preview'+(count===1?'':'s'):'Not authored'));
   button.addEventListener('click',()=>{subjectSelect.value=subject;termSelect.value='all';search.value='';render();q('subject-filter').focus();});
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
function openLesson(id,source){
 const item=getLesson(id);if(!item)return;
 previousCard=source;q('reader-meta').textContent=item.grade+' · '+item.subject+' · '+(item.term?'Proposed term '+item.term:'Additional practice pack');
 q('reader-title').textContent=item.title;
 q('reader-review').textContent='Original supplementary teaching preview; educator review and detailed outcome mapping pending. '+(item.grade.startsWith('Nursery')?'Adult-guided and adapted to readiness. ':'')+'No grades, credentials or private records are collected here.';
 q('reader-content').replaceChildren();
 if(item.kind==='lesson'){
  addSection('Understand',block(item.explanation));addSection('Worked example',block(item.example));
  addSection('Try it yourself',block(item.practice),{practice:true});addSection('Worked answer',block(item.answer),{answer:true});addSection('Apply what you learned',block(item.activity));
 }else for(const section of item.sections)addSection(section.title,section.blocks,{answer:/\banswer\b/i.test(section.title),practice:/practice|worksheet/i.test(section.title)});
 catalogue.hidden=true;reader.hidden=false;q('reader-title').focus();window.scrollTo({top:0,behavior:'instant'});
}
function back(){reader.hidden=true;catalogue.hidden=false;q('reader-content').replaceChildren();if(previousCard?.isConnected){previousCard.focus();previousCard.scrollIntoView({block:'center'});}else q('class-title').focus();previousCard=null;}
initializeGrades();q('grade-count').textContent=GRADES.length;q('lesson-count').textContent=LESSONS.length;const fromHash=()=>GRADES.find(g=>gradeSlug(g)===location.hash.slice(1))||'Primary 1';chooseGrade(fromHash(),{updateHash:false,focus:false});q('studio').hidden=false;
gradeSelect.addEventListener('change',()=>chooseGrade(gradeSelect.value));subjectSelect.addEventListener('change',render);termSelect.addEventListener('change',render);search.addEventListener('input',render);
q('return-to-list').addEventListener('click',back);q('reader-back-bottom').addEventListener('click',back);q('print-lesson').addEventListener('click',()=>window.print());
window.addEventListener('hashchange',()=>chooseGrade(fromHash(),{updateHash:false,focus:false}));
