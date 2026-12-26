import {GRADES,gradeSlug,offerings,LESSONS,getWeeklyLesson,getSubjectWeeklyLesson,getSubjectPathways,getPathwayLabel,getLesson} from './community-curriculum-model.js?v=20261225-pathways1';
import {renderTeachingVisual} from './community-teaching-visuals.js?v=20261223-course6';
import {browserPracticeStore,PRACTICE_KEY} from './community-practice-store.js?v=20261223-course6';

export function startClassroom(account=null){
const lifecycle=new AbortController();
const q=id=>document.getElementById(id);
const el=(tag,text='',className='')=>{const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n;};
const view=q('classroom-view');
const grade=GRADES.find(g=>gradeSlug(g)===location.hash.slice(1).split('/')[0]);
const privateDeviceStore=account?null:browserPracticeStore(new Set(LESSONS.filter(item=>!item.pathway).map(item=>item.id)));
let saved=account?{enabled:false,available:true,ids:account.initialIds}:privateDeviceStore.read(),remember=saved.enabled,practised=new Set(saved.ids);
let saving=false;
const visitPathways=new Set();
// Notes are deliberately in memory only; no notes, answers or pathway choices are persisted.
const visitNotes=new Map();
const visitOnly=item=>Boolean(item.pathway||(account&&!account.canMark(item.id)));
const hasPractised=item=>(visitOnly(item)?visitPathways:practised).has(item.id);
let state={screen:'home',subject:null,pathway:null,term:1,index:0,step:0},sequence=0;
const historyViews=new Map();
const canSpeak=typeof window.speechSynthesis!=='undefined'&&typeof window.SpeechSynthesisUtterance==='function';
let utterance=null;
const core=grade?.startsWith('Nursery')?['Early numeracy','Language and communication']:grade?.startsWith('SS ')?['General Mathematics','English Language']:['Mathematics','English Studies'];
const wing=grade?.startsWith('Nursery')?'nursery':grade?.startsWith('Primary')?'primary':grade?.startsWith('JSS ')?'junior':'senior';
function action(text,handler,cls='learner-primary'){const b=el('button',text,cls);b.type='button';b.addEventListener('click',handler);return b;}
function link(text,href,cls='learner-secondary'){const a=el('a',text,cls);a.href=href;return a;}
function heading(text,sub){const p=el('div','','learner-heading');const h=el('h1',text);h.tabIndex=-1;h.id='classroom-heading';p.append(h);if(sub)p.append(el('p',sub));return p;}
function card(title,body,button){const c=el('section','','learner-card');c.append(el('h2',title),el('p',body),button);return c;}
function labelOf(s){return s.pathway?getPathwayLabel(s.pathway):s.subject;}
function getUnits(s){
  if(!s.subject)return [];
  if(getSubjectPathways(grade,s.subject).length&&!s.pathway)return [];
  const strand=s.subject===core[0]?'M':s.subject===core[1]?'L':null;
  return Array.from({length:10},(_,i)=>strand?getWeeklyLesson(grade,s.term,i+1,strand):getSubjectWeeklyLesson(grade,s.subject,s.term,i+1,s.pathway)).filter(Boolean);
}
function nextIndex(s){const units=getUnits(s);const i=units.findIndex(u=>!hasPractised(u));return i<0?0:i;}
function stopSpeaking(){if(canSpeak&&utterance){window.speechSynthesis.cancel();utterance=null;}}
function focusView(){q('classroom-heading')?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
function go(screen,changes={}){
  if(account&&!account.active())return;
  stopSpeaking();state={...state,...changes,screen};
  historyViews.set(++sequence,{...state});
  // URL/history contain a public class and generic screen name only. Subject or faith choice
  // never appears in the URL, persisted history state, local storage or analytics.
  history.pushState({speakoutClassroom:sequence},'','#'+gradeSlug(grade)+(screen==='home'?'':'/'+screen));
  render();focusView();
}
function backButton(text,screen,changes={}){return action('← '+text,()=>go(screen,changes),'learner-back');}
function progress(items,label){const n=items.filter(hasPractised).length;const wrap=el('div','','learner-progress');const line=el('div','','learner-progress-label');line.append(el('strong',label),el('span',n+' of '+items.length+' practised'));const bar=el('progress');bar.max=Math.max(1,items.length);bar.value=n;bar.setAttribute('aria-label',label);wrap.append(line,bar);return wrap;}
function fullCatalogue(){return link('Full resource catalogue & teacher tools','community-curriculum.html#'+gradeSlug(grade));}
function home(){
  const initial={subject:core[0],pathway:null,term:1},units=getUnits(initial),next=units[nextIndex(initial)];
  const hero=el('section','','learner-class-hero school-classroom-hero');const copy=el('div');copy.append(el('p','YOUR CLASSROOM','learner-kicker'),heading('Welcome to '+grade+'!','Take your time. Every small step counts.'));
  if(grade.startsWith('Nursery'))copy.append(el('p','Learn together with a parent, caregiver or teacher.','learner-adult'));
  const room=el('div','','school-room-photo');room.dataset.wing=wing;room.setAttribute('aria-hidden','true');
  hero.append(copy,room);view.append(hero);
  if(next){const nextCard=el('section','','learner-start');const text=el('div');text.append(el('p',units.some(hasPractised)?'KEEP GOING':'START HERE','learner-kicker'),el('h2',next.title),el('p',next.subject+' · Term 1 · Week '+next.week));nextCard.append(text,action(units.some(hasPractised)?'Continue learning →':'Start my first lesson →',()=>go('lesson',{...initial,index:nextIndex(initial),step:0})));view.append(nextCard,progress(units,'Your first-term practice'));}
  const grid=el('div','','learner-card-grid');grid.append(card('Choose a subject','Explore maths, language, science and other subjects for your class.',action('Choose a subject →',()=>go('subjects',{subject:null,pathway:null,term:1,step:0}))),card('Explore all resources','Find worksheets, term reviews, practice papers and teacher guides.',fullCatalogue()));view.append(grid);
  if(!account)view.append(card('Take your learning with you','Sign in with an approved student account to save eligible practice across devices.',link('Open my private classroom →','community-member-classroom.html#'+gradeSlug(grade),'learner-primary')));
  const groups=subjectGroups();
  if(groups[0])view.append(subjectShelf(groups[0]));
  for(const group of groups.slice(1)){
    const shelf=el('details','','signature-shelf-group');shelf.append(el('summary',group.name+' · '+group.subjects.length+' subjects'),subjectShelf(group,false));view.append(shelf);
  }
}
function subjectGroups(){
  const seen=new Set(),groups=[];
  for(const group of [{name:'Start with the basics',subjects:core},...offerings(grade)]){
    const subjects=[];
    for(const subject of group.subjects){
      if(subject==='One trade subject'||seen.has(subject))continue;seen.add(subject);
      const choices=getSubjectPathways(grade,subject);
      const total=[1,2,3].reduce((n,term)=>n+getUnits({subject,term,pathway:null}).length,0);
      if(choices.length||total)subjects.push({subject,choices,total});
    }
    if(subjects.length)groups.push({name:group.name==='Core subject framework'?'More subjects':group.name,subjects});
  }
  return groups;
}
function subjectType(subject){
  if(/math|numeracy|account|econom|commerce|business|marketing/i.test(subject))return ['numbers','123'];
  if(/english|language|literature|communication|french|arabic/i.test(subject))return ['language','ABC'];
  if(/science|physics|chemistry|biology|agric|horticulture|livestock|health|nutrition/i.test(subject))return ['science','✦'];
  if(/digital|computer|solar|technical/i.test(subject))return ['technology','⌘'];
  if(/art|music|fashion|beauty|creative|design/i.test(subject))return ['creative','✎'];
  return ['society','▤'];
}
function subjectShelf(group,showHeading=true){
  const section=el('section','','learner-subject-group signature-shelf'),grid=el('div','','learner-subject-grid signature-books');
  for(const {subject,choices,total} of group.subjects){
    const b=action('',()=>go(choices.length?'pathways':'term',{subject,pathway:null,term:1,index:0,step:0}),'learner-subject signature-book');
    const [type,mark]=subjectType(subject);b.dataset.subjectType=type;
    const cover=el('span','','signature-book-cover');cover.setAttribute('aria-hidden','true');
    cover.append(el('span',grade,'signature-book-grade'),el('span',mark,'learner-symbol'),el('span','SpeakOut','signature-book-imprint'));
    const info=el('span','','signature-book-info');info.append(el('span',subject,'signature-book-title'),el('small',choices.length?choices.length+' pathway choices':total+' weekly lessons · 3 terms'));
    b.append(cover,info,el('span','→','learner-arrow'));grid.append(b);
  }
  if(showHeading)section.append(el('h2',group.name));section.append(grid);return section;
}
function subjects(){
  view.append(backButton('Classroom','home'),heading('What would you like to learn?','Choose a subject from your classroom bookshelf.'));
  for(const group of subjectGroups())view.append(subjectShelf(group));
  view.append(fullCatalogue());
}
function pathways(){
  view.append(backButton('Subjects','subjects'),heading('Choose your learning pathway','Choose only the option your school uses. Nothing is selected automatically.'));
  const grid=el('div','','learner-subject-grid');
  for(const item of getSubjectPathways(grade,state.subject))grid.append(action(item.label+' →',()=>go('term',{pathway:item.id,term:1,index:0,step:0}),'learner-subject'));
  view.append(grid,el('p','Your pathway choice and its practice remain in this visit only.','learner-small'));
}
function term(){
  view.append(backButton('Subjects','subjects'),heading(labelOf(state),'Choose a term, then a lesson. Start anywhere you feel comfortable.'));
  const tabs=el('div','','learner-term-tabs');tabs.setAttribute('aria-label','Select school term');
  for(const value of [1,2,3]){const count=getUnits({...state,term:value}).length;const b=action('Term '+value,()=>go('term',{term:value,index:0,step:0}),'learner-term');b.title=count+' available weekly lessons';b.setAttribute('aria-pressed',String(state.term===value));tabs.append(b);}
  view.append(tabs);
  const units=getUnits(state);
  if(!units.length){view.append(el('p','No linked weekly lessons for this selection.'),fullCatalogue());return;}
  const n=units.filter(hasPractised).length;
  view.append(progress(units,labelOf(state)+' · Term '+state.term));
  const next=nextIndex(state);view.append(action(n===units.length?'Revisit the first lesson →':n?'Continue learning →':'Start learning →',()=>go('lesson',{index:next,step:0})));
  const list=el('ol','','learner-week-list');
  units.forEach((u,i)=>{const li=el('li');const b=action('',()=>go('lesson',{index:i,step:0}),'learner-week');b.append(el('span',String(u.week),'learner-week-num'),el('span',u.title),el('span',hasPractised(u)?'Practised ✓':'Open →','learner-week-state'));li.append(b);list.append(li);});
  view.append(list,fullCatalogue());
}
function listenControl(panel){
 if(!canSpeak)return;
 const text=[...panel.querySelectorAll('h2,p')].map(n=>n.textContent).join('. ');
 const b=action('Listen to this section',()=>{
  if(utterance){stopSpeaking();b.textContent='Listen to this section';return;}
  const current=new SpeechSynthesisUtterance(text);utterance=current;current.lang='en-NG';current.rate=.85;
  current.onend=current.onerror=()=>{if(utterance===current)utterance=null;b.textContent='Listen to this section';};
  b.textContent='Stop listening';window.speechSynthesis.speak(utterance);
 },'learner-secondary learner-listen');panel.prepend(b);
}
function countingPractice(){
 const section=el('section','','learner-check learner-counting');
 section.append(el('h3','Count and choose'),el('p','How many dots are there?'));
 const dots=el('div','','learner-dots');dots.setAttribute('role','img');dots.setAttribute('aria-label','Two rows of ten dots each');
 for(let i=0;i<20;i++)dots.append(el('span'));
 const options=el('div','','learner-choices'),feedback=el('p','','learner-feedback');feedback.setAttribute('role','status');
 for(const choice of [10,17,20]){
  const b=action(String(choice),()=>{for(const other of options.children)other.setAttribute('aria-pressed','false');b.setAttribute('aria-pressed','true');feedback.textContent=choice===20?'Well done! Ten and ten make twenty.':'Try again. Count both rows, one dot at a time.';feedback.dataset.correct=String(choice===20);},'learner-term');
  b.setAttribute('aria-pressed','false');options.append(b);
 }
 section.append(dots,options,feedback);return section;
}
function renderCheck(check,i){
 const c=el('section','','learner-check');c.append(el('h3','Question '+(i+1)),el('p',check.question));
 const details=el('details');details.append(el('summary','Show me the answer'),el('p',check.answer));c.append(details);return c;
}
function lesson(){
 const units=getUnits(state),item=units[state.index];if(!item){term();return;}
 const names=['Learn','Example','Try it','Finish'];
 const top=el('div','','signature-player-top');top.append(backButton('Lessons','term'),el('span','Term '+state.term+' · Week '+item.week+' of '+units.length,'signature-location'));view.append(top);
 const layout=el('div','','signature-layout');
 const workspace=el('section','','signature-workspace');
 workspace.setAttribute('aria-label','Lesson player');
 workspace.append(heading(item.title,item.grade+' · '+labelOf(state)+' · Term '+state.term+' · Week '+item.week));
 const outline=el('details','','signature-outline');outline.open=window.matchMedia('(min-width: 950px)').matches;
 outline.append(el('summary','Course outline · '+units.length+' lessons'));
 const outlineContent=el('div','','signature-outline-content');
 outlineContent.append(el('h2',labelOf(state)),el('p',item.grade+' · Term '+state.term));
 const outlineList=el('ol','','signature-outline-list');
 units.forEach((u,i)=>{const li=el('li'),b=action('Week '+u.week+': '+u.title,()=>go('lesson',{index:i,step:0}),'signature-outline-button');if(i===state.index)b.setAttribute('aria-current','step');if(hasPractised(u))b.append(el('span',' ✓','signature-outline-done'));li.append(b);outlineList.append(li);});
 outlineContent.append(outlineList,el('p',units.filter(hasPractised).length+' of '+units.length+' practised · informal practice','signature-progress-caption'));
 outline.append(outlineContent);layout.append(outline,workspace);view.append(layout);
 const steps=el('ol','','learner-steps');names.forEach((name,i)=>{const li=el('li');const b=action(name,()=>go('lesson',{step:i}),'signature-step');li.append(b);if(i===state.step)li.setAttribute('aria-current','step');if(i<state.step)li.dataset.done='true';steps.append(li);});steps.setAttribute('aria-label','Lesson steps');workspace.append(steps);
 const panel=el('section','','learner-lesson');
 if(state.step===0){panel.append(el('h2','Let’s understand'));if(item.objective){const objective=el('div','','signature-objective');objective.append(el('strong','Learning goal'),el('p',item.objective));panel.append(objective);}panel.append(el('p',item.explanation));listenControl(panel);}
 else if(state.step===1){panel.append(el('h2','See how it works'),el('p',item.example));const visual=renderTeachingVisual(item.id,el)||(item.relatedLesson?renderTeachingVisual(item.relatedLesson,el):null);if(visual)panel.append(visual);listenControl(panel);}
 else if(state.step===2){panel.append(el('h2','Your turn'),el('p',grade.startsWith('Nursery')?'Try it together with an adult. You can point, draw, speak or simply observe.':'Try on paper or say your answer. Then check the worked answer. No answer is submitted.'));if(item.id==='weekly-p1-t1-m-w1')panel.append(countingPractice());(item.checks?.length?item.checks:[{question:item.practice,answer:item.answer}]).forEach((check,i)=>panel.append(renderCheck(check,i)));}
 else {panel.append(el('h2',hasPractised(item)?'Lesson practised!':'Nice work getting here.'),el('p',item.activity||'Explain what you learned in your own words.'),el('p','Mark this lesson when you have practised it. This is not a score.'));const mark=action(account&&saving&&!visitOnly(item)?'Saving practice…':hasPractised(item)?'Practised ✓ · Undo':'I have practised this lesson',()=>{if(account&&!visitOnly(item)){void saveAccountMarker(item);return;}markLesson(item);render();focusView();});mark.disabled=Boolean(account&&saving&&!visitOnly(item));if(account)panel.append(el('p',visitOnly(item)?'This lesson is practice for this visit only.':'This marker is saved to your approved account, not your grades.','learner-small'));mark.setAttribute('aria-pressed',String(hasPractised(item)));panel.append(mark);if(item.teacherNote){const guide=el('details');guide.append(el('summary','For teachers and caregivers'),el('p',item.teacherNote));panel.append(guide);}panel.append(progress(units,'Your term practice'));}
 workspace.append(panel);
 const controls=el('div','','learner-lesson-controls');
 if(state.step>0)controls.append(action('← Previous step',()=>go('lesson',{step:state.step-1}),'learner-secondary'));
 if(state.step<3)controls.append(action(['Next: see an example →','Next: try it yourself →','Next: finish lesson →'][state.step],()=>go('lesson',{step:state.step+1})));
 else if(state.index+1<units.length)controls.append(action('Next lesson →',()=>go('lesson',{index:state.index+1,step:0})));
 else controls.append(action('Back to my lessons →',()=>go('term')));
 workspace.append(controls);
 if(wing==='junior'||wing==='senior'){
  const notes=el('details','','signature-notes');
  notes.append(el('summary','My notes (this visit only)'),el('p','Use this space for study notes. Do not enter names or private information. Notes disappear when you reload or leave this page.','learner-small'));
  const input=el('textarea');input.setAttribute('aria-label','Study notes for this lesson');input.maxLength=2000;input.rows=4;input.value=visitNotes.get(item.id)||'';
  input.addEventListener('input',()=>{if(input.value)visitNotes.set(item.id,input.value);else visitNotes.delete(item.id);});
  notes.append(input,action('Clear these notes',()=>{input.value='';visitNotes.delete(item.id);input.focus();},'learner-secondary'));workspace.append(notes);
 }

}
function markLesson(item){
 const target=visitOnly(item)?visitPathways:practised;
 if(target.has(item.id))target.delete(item.id);else target.add(item.id);
 if(!account&&!item.pathway&&remember&&!privateDeviceStore.write(practised)){
   remember=false;const cleared=privateDeviceStore.clear();syncPrivacy(cleared?'Device memory unavailable; practice is now for this visit.':'Device memory unavailable. Clear browser site data to remove old practice.');
 }
}
function syncPrivacy(message=''){q('classroom-remember').checked=remember;q('classroom-storage').textContent=message|| (remember?'Remembering public practice on this device.':'Practice is only for this visit.');}
async function saveAccountMarker(item){
 if(saving||!account.active())return;
 const marked=!hasPractised(item);saving=true;render();
 try{const result=await account.setMarked(item.id,marked);if(!account.active()||lifecycle.signal.aborted)return;
 for(const id of account.planIds(result.planId))practised.delete(id);
 for(const id of result.ids)if(account.canMark(id))practised.add(id);
 }catch{if(account.active())account.fail();}
 finally{saving=false;if(!lifecycle.signal.aborted&&account.active())render();}
}
function render(){
 if(lifecycle.signal.aborted||(account&&!account.active()))return;
 stopSpeaking();view.replaceChildren();document.body.dataset.schoolWing=wing;document.body.dataset.classroomScreen=state.screen;q('classroom-crumb').textContent=grade;
 const returnLink=q('classroom-wing-return');returnLink.href=account?'community-member-classroom.html':'community-school-'+wing+'.html';returnLink.textContent=account?'← Choose another class':'← School wing';returnLink.hidden=false;
 q('classroom-settings').hidden=Boolean(account);q('classroom-status').hidden=true;
 ({home,subjects,pathways,term,lesson}[state.screen]||home)();
}
document.querySelector('.skip')?.addEventListener('click',event=>{event.preventDefault();q('main').focus();q('main').scrollIntoView({block:'start'});},{signal:lifecycle.signal});
if(!grade){
 q('classroom-status').textContent='Choose your class to begin.';
 view.append(link('Choose a class →','community-curriculum.html','learner-primary'));
}else{
 document.title=grade+' classroom | SpeakOut Academy';historyViews.set(0,{...state});history.replaceState({speakoutClassroom:0},'','#'+gradeSlug(grade));if(!account)syncPrivacy(saved.available?'':'Device memory is unavailable. You can still learn.');
 render();
 window.addEventListener('popstate',event=>{
   const current=location.hash.slice(1).split('/')[0];
   if(current!==gradeSlug(grade)){location.reload();return;}
   state={...(historyViews.get(event.state?.speakoutClassroom)||{screen:'home',subject:null,pathway:null,term:1,index:0,step:0})};render();focusView();
 },{signal:lifecycle.signal});
 if(!account){
 q('classroom-remember').addEventListener('change',e=>{
   if(e.target.checked){remember=privateDeviceStore.write(practised);syncPrivacy(remember?'Public practice will be remembered on this device.':'Device memory is unavailable.');}
   else{remember=false;syncPrivacy(privateDeviceStore.clear()?'Device memory cleared. Current visit remains.':'Could not clear device memory. Clear browser site data.');}
 });
 q('classroom-clear').addEventListener('click',()=>{remember=false;practised.clear();visitPathways.clear();visitNotes.clear();syncPrivacy(privateDeviceStore.clear()?'All practice markers cleared.':'Could not clear device memory. Clear browser site data.');render();});
 window.addEventListener('storage',e=>{if(remember&&(e.key===PRACTICE_KEY||e.key===null)){saved=privateDeviceStore.read();remember=saved.enabled;practised=new Set(saved.ids);syncPrivacy();render();}});
 }
 window.addEventListener('pagehide',()=>{stopSpeaking();visitNotes.clear();const note=view.querySelector('.signature-notes textarea');if(note)note.value='';},{signal:lifecycle.signal});
}
return ()=>{lifecycle.abort();stopSpeaking();visitNotes.clear();visitPathways.clear();practised.clear();historyViews.clear();view.replaceChildren();q('classroom-crumb').textContent='My classroom';};
}
if(document.body.dataset.classroomMode!=='member')startClassroom();
