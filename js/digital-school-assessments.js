// Private, explicit user-initiated assessment workspace. No answer keys or scores are sent by learner.
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const kinds=[['lesson','Lesson checkpoints'],['assignment','Assignments'],['ca','Continuous assessment'],['subject','Subject CBTs'],['term-exam','Term examination'],['promotion-exam','Promotion examination']];
const label=x=>x.kind==='term-exam'?'End-of-term examination':x.kind==='promotion-exam'?'Promotion examination':(x.activityId||'').replaceAll('-',' ').replaceAll('_',' ');
const gradeList=[...Array.from({length:3},(_,i)=>'nursery-'+(i+1)),...Array.from({length:6},(_,i)=>'primary-'+(i+1)),...Array.from({length:3},(_,i)=>'jss-'+(i+1)),...Array.from({length:3},(_,i)=>'ss-'+(i+1))];
const gradeLabel=g=>g.replace(/^(nursery|primary|jss|ss)-/i,(_,s)=>(s.length<=3?s.toUpperCase():s[0].toUpperCase()+s.slice(1))+' ');
const fmt=n=>Number.isFinite(n)?`${Math.round(n*10)/10}%`:'—';
const titleState={'available':'Ready','retake':'Retake available','passed':'Passed','locked':'Locked','in-progress':'Resume','review-required':'Educator support required'};
function control(text,run,work,primary=false){const b=make('button',text,primary?'ss-primary':'ss-secondary');b.type='button';b.addEventListener('click',()=>void work(run,b));return b;}
function css(){if(!document.querySelector('[data-automated-school-css]')){const link=make('link');link.rel='stylesheet';link.href='css/pages/digital-school-assessments.css?v=20270101-1';link.dataset.automatedSchoolCss='true';document.head.append(link);}}
export function mountAutomatedAcademics(host,initial,{api,work,status,onRefresh}){
 css();const panel=make('section',undefined,'da-panel');host.append(panel);let current=initial;
 const refresh=async()=>{current=await api('auto-status');if(panel.isConnected)render();};
 const action=(text,run,primary)=>control(text,run,work,primary);
 function resultView(result,slot){
  panel.replaceChildren();const head=make('div',undefined,`da-result ${result.passed?'da-result-pass':'da-result-retry'}`);
  head.append(make('p',result.advanced&&!result.historical?'Next stage unlocked':result.expired?'Time expired':result.passed?'Assessment passed':'Keep learning','da-eyebrow'),make('h2',fmt(result.score),'da-score'),make('p',`${result.correct} of ${result.total} correct · Best score ${fmt(result.best)}`));
  if(result.advanced&&!result.historical)head.append(make('p',result.record.graduated?'You have completed SS3.':`Welcome to ${gradeLabel(result.record.grade)}, Term ${result.record.term}.`,'da-celebrate'));
  panel.append(head);
  if(result.hold)panel.append(make('p',result.hold,'da-notice'));
  const feedback=make('section',undefined,'da-feedback');feedback.append(make('h3',['lesson','assignment'].includes(slot.kind)?'Review your answers':'Assessment feedback'));
  for(const [i,f] of result.feedback.entries()){
   const row=make('article',undefined,'da-feedback-item');row.append(make('strong',`${i+1}. ${f.correct?'Correct':'Review'} · ${f.topic}`));
   if(f.question)row.append(make('p',f.question),make('p',`Correct answer: ${f.correctAnswer}`),make('p',f.explanation));feedback.append(row);
  }
  if(!['lesson','assignment'].includes(slot.kind))feedback.append(make('p','Formal CBT answer keys remain protected. Revise the highlighted topics before taking a different reviewed form.','ss-note'));
  panel.append(feedback);
  if(result.retakeAvailable&&!result.historical)panel.append(make('p','A different assessment form becomes available after a short revision interval. Your best score is retained.','da-notice'));
  if(result.reviewRequired)panel.append(make('p','All reviewed forms have been used. Ask your educator for assessment support; your progress has been saved.','da-notice'));
  panel.append(action(result.advanced&&!result.historical?'Continue to next stage':'Return to my learning',result.advanced&&!result.historical?onRefresh:refresh,true));
  panel.scrollIntoView({block:'start'});status.textContent='Assessment submitted and marked securely.';
 }
 async function start(slot){
  const record={grade:current.record.grade,term:current.record.term,slot:slot.id};const attempt=await api('auto-start',record);if(!panel.isConnected)return;
  const answers=Array.isArray(attempt.savedAnswers)&&attempt.savedAnswers.length===attempt.questions.length?[...attempt.savedAnswers]:Array(attempt.questions.length).fill(null);let revision=attempt.revision??0,index=Math.max(0,answers.indexOf(null));let timer=null;const end=Date.now()+Math.max(0,attempt.deadline-attempt.serverNow);
  const stop=()=>{if(timer!==null){clearInterval(timer);timer=null;}};
  const timerText=make('span','','da-timer'),main=make('div',undefined,'da-question'),footer=make('div',undefined,'da-controls');
  const submit=async()=>{const response=await api('auto-submit',{...record,attemptId:attempt.attemptId,answers,revision});stop();if(panel.isConnected)resultView(response,slot);};
  const updateTimer=()=>{if(!panel.isConnected||!panel.contains(timerText)){stop();return;}const seconds=Math.max(0,Math.ceil((end-Date.now())/1000));timerText.textContent=seconds?`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')} remaining`:'Time expired — submit to close';if(!seconds)stop();};
  function question(){
   const q=attempt.questions[index];main.replaceChildren();footer.replaceChildren();main.append(make('p',`Question ${index+1} of ${answers.length}`,'da-eyebrow'),make('h3',q.prompt));const options=make('fieldset');options.append(make('legend','Choose one answer'));
   q.options.forEach((value,i)=>{const row=make('label',undefined,'da-option'),radio=make('input');radio.type='radio';radio.name='assessment-question';radio.checked=answers[index]===i;radio.addEventListener('change',()=>{answers[index]=i;row.parentElement.querySelectorAll('.da-option').forEach(x=>x.classList.toggle('da-selected',x===row));});if(radio.checked)row.classList.add('da-selected');row.append(radio,make('span',value));options.append(row);});main.append(options);
   const back=action('Previous',async()=>{index--;question();});back.disabled=index===0;footer.append(back);
   if(index<answers.length-1)footer.append(action('Next question',async()=>{index++;question();},true));
   else footer.append(action('Submit assessment',async()=>{if(answers.includes(null)){const unanswered=answers.filter(x=>x===null).length;const notice=make('div',undefined,'da-notice');notice.append(make('p',`${unanswered} question${unanswered===1?' is':'s are'} unanswered. Submit anyway or return to review.`),action('Submit now',submit,true));footer.replaceChildren(action('Review answers',async()=>{index=answers.indexOf(null);question();}),notice);}else await submit();},true));
  }
  const header=make('div',undefined,'da-attempt-header');header.append(make('h2',label(slot)),timerText,action('Save & return',async()=>{const saved=await api('auto-save',{...record,attemptId:attempt.attemptId,answers,revision});revision=saved.revision;stop();await refresh();status.textContent='Draft saved. The timer continues until submission or expiry.';}));panel.replaceChildren(header,main,footer);question();updateTimer();if(Date.now()<end)timer=setInterval(updateTimer,1000);
  panel.scrollIntoView({block:'start'});status.textContent='Assessment answers are marked on submission. Complete this attempt before opening another.';
 }
 function render(){
  panel.replaceChildren();if(!current.enabled){panel.append(make('p','Automated assessments are unavailable for this academic account.','da-notice'));return;}
  const r=current.record,head=make('div',undefined,'da-hero');head.append(make('p','YOUR DIGITAL SCHOOL','da-eyebrow'),make('h2',`${gradeLabel(r.grade)} · Term ${r.term}`),make('p',r.graduated?'Academic journey completed.':'Learn, demonstrate what you know, and advance when your results meet the approved requirements.'));panel.append(head);
  const historyPicker=()=>{
   const block=make('section',undefined,'da-summary'),form=make('div',undefined,'da-controls'),select=make('select'),out=make('div');select.setAttribute('aria-label','Select a class and term for results');
   const first=Math.max(0,gradeList.indexOf(current.initialGrade||r.grade)),last=gradeList.indexOf(r.grade);
   for(let i=first;i<=last;i++)for(let t=1;t<=(i===last?r.term:3);t++){const o=make('option',`${gradeLabel(gradeList[i])} · Term ${t}`);o.value=gradeList[i]+'|'+t;select.append(o);}select.value=r.grade+'|'+r.term;
   block.append(make('h3','My academic results'));form.append(select,action('View results',async()=>{const [grade,t]=select.value.split('|'),term=Number(t),record=await api('auto-history',{grade,term});if(!panel.isConnected)return;out.replaceChildren(make('h3',`${gradeLabel(grade)} · Term ${term}`));if(record.overall!==null)out.append(make('p',`Subject average: ${fmt(record.overall)}`));for(const x of record.slots.filter(x=>x.lastAttemptId)){const row=make('article',undefined,'da-slot');row.append(make('div',`${label(x)} · Best ${fmt(x.best)}`),action('View feedback',async()=>{const receipt=await api('auto-result',{grade,term,slot:x.id,attemptId:x.lastAttemptId});if(panel.isConnected)resultView(receipt,x);}));out.append(row);}if(!record.slots.some(x=>x.lastAttemptId))out.append(make('p','No submitted assessments in this term yet.','ss-note'));
    if(grade!==r.grade||term<r.term||r.graduated)out.append(action('Open revision lessons',async()=>{const list=await api('revision-plan',{grade,term});if(!panel.isConnected)return;const resources=make('div',undefined,'da-reader');resources.append(make('h3','Revision lessons'));const viewer=make('div');for(const lessonId of list.requiredLessons)resources.append(action(lessonId.replaceAll('-',' '),async()=>{const lesson=await api('private-lesson',{grade,term,lessonId});viewer.replaceChildren(make('h3',lesson.body.title));for(const sec of lesson.body.sections)viewer.append(make('h4',sec.heading),make('p',sec.text,'ss-lesson'));}));resources.append(viewer);out.append(resources);}));
   },true));block.append(form,out);panel.append(block);
  };
  if(r.graduated){historyPicker();return;}
  const track=make('div',undefined,'da-track');for(let t=1;t<=3;t++){const tile=make('div',undefined,'da-track-step');tile.dataset.state=t<r.term?'passed':t===r.term?'current':'locked';tile.append(make('strong',`Term ${t}`),make('span',t<r.term?'Completed':t===r.term?'Current':'Locked'));track.append(tile);}panel.append(track);
  if(current.hold){panel.append(make('p',current.hold,'da-notice'));historyPicker();return;}
  const slots=current.slots||[],done=slots.filter(x=>x.state==='passed').length,summary=make('div',undefined,'da-summary'),progress=make('progress');progress.max=Math.max(1,slots.length);progress.value=done;progress.setAttribute('aria-label','Passed academic requirements');summary.append(make('strong',`${done} of ${slots.length} requirements passed`),progress);if(current.overall!==null&&current.overall!==undefined)summary.append(make('p',`Subject average: ${fmt(current.overall)}`));panel.append(summary);
  if(current.complete)panel.append(make('p','All current requirements passed.','da-notice'),action('Check next stage',async()=>{const next=await api('auto-refresh');if(next.advanced){await onRefresh();return;}if(next.hold){status.textContent=next.hold;}else await refresh();},true));
  for(const [kind,heading] of kinds){const group=slots.filter(x=>x.kind===kind);if(!group.length)continue;const section=make('details',undefined,'da-group');section.open=group.some(x=>x.canStart);const header=make('summary');header.append(make('strong',heading),make('span',`${group.filter(x=>x.state==='passed').length}/${group.length}`));section.append(header);
   for(const x of group){const item=make('article',undefined,'da-slot');item.dataset.state=x.state;const info=make('div');info.append(make('strong',label(x)),make('p',`${titleState[x.state]||x.state} · Best ${fmt(x.best)} · Pass mark ${fmt(x.minimum)}`,'ss-note'));item.append(info);
    if(x.kind==='lesson')item.append(action('Read lesson',async()=>{const lesson=await api('private-lesson',{grade:r.grade,term:r.term,lessonId:x.activityId});if(!panel.isConnected)return;const reader=make('section',undefined,'da-reader');reader.append(make('h3',lesson.body.title));for(const s of lesson.body.sections)reader.append(make('h4',s.heading),make('p',s.text,'ss-lesson'));reader.append(action('Close lesson',async()=>reader.remove()));item.querySelector('.da-reader')?.remove();item.append(reader);reader.scrollIntoView({block:'nearest'});}));
    if(x.lastAttemptId)item.append(action('View result',async()=>{const receipt=await api('auto-result',{grade:r.grade,term:r.term,slot:x.id,attemptId:x.lastAttemptId});if(panel.isConnected)resultView(receipt,x);}));
    if(x.canStart)item.append(action(x.state==='in-progress'?'Resume':x.state==='retake'?'Retake':'Start',()=>start(x),true));section.append(item);
   }panel.append(section);
  }
  historyPicker();
  panel.append(make('p','Future terms and classes remain locked until their approved requirements are passed. Public library reading does not earn school credit.','ss-note'));
 }
 render();
}
