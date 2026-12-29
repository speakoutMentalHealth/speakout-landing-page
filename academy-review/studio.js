import {teaching} from './depth.js';
import {entry} from './maths.js';
import {bank,extend} from './enrich.js';
import {corePaper} from './core.js';
import {courses} from './catalogue.js';
import {projects} from './projects.js';
const $=id=>document.getElementById(id),g=$('grade'),s=$('subject'),t=$('term'),v=$('view'),clock=$('clock');
const E=(parent,tag,txt='')=>{let x=document.createElement(tag);x.textContent=txt;parent.append(x);return x};
function btn(p,title,fn){let b=E(p,'button',title);b.type='button';b.onclick=fn;return b}
function reveal(p,title,text){let d=E(p,'details');E(d,'summary',title);E(d,'p',text)}
function options(x,arr){x.replaceChildren();for(let a of new Set(arr))x.add(new Option(a,a))}
let c,early,week=0,results=[],timer,active=false,selected;
function stop(){$('choose').hidden=false;clearInterval(timer);clock.textContent='';active=false}
function select(){
 c=courses.find(a=>a.grade===g.value&&a.subject===s.value&&a.term===Number(t.value));early=c.grade.startsWith('Nursery');week=0;results=[];stop();
 $('tabs').replaceChildren();
 const tabs=early?{'Explore':lesson,'Play together':project,'Observation':()=>paper(true)}:{'Lessons':lesson,'Project':project,'Quick CBT':()=>paper(false),'Term mock':()=>paper(true),'Results':report};
 for(let [label,fn] of Object.entries(tabs))btn($('tabs'),label,()=>{if(active&&!confirm('Leave this attempt and clear responses?'))return;stop();selected=label;for(let b of $('tabs').children)b.setAttribute('aria-current',String(b.textContent===label));fn()});
 $('tabs').firstChild.click()
}
function start(title){v.replaceChildren();E(v,'small',c.grade+' / '+c.subject+' / Term '+c.term);E(v,'h2',title)}
function lesson(){
 let u=c.units[week];start('Week '+(week+1)+' · '+u.title);
 let sel=E(v,'select');sel.setAttribute('aria-label','Study week');options(sel,c.units.map((x,i)=>(i+1)+' · '+x.title));sel.selectedIndex=week;sel.onchange=()=>{week=sel.selectedIndex;lesson()};
 const warm=entry(c);
 if(week===0&&warm){let part=E(v,'section');E(part,'h3','Try the opening problem');E(part,'p',warm.question);
 let field=E(E(part,'label','Your answer in digits'),'input');field.type='number';field.step='any';let out=E(part,'output');
 btn(part,'Check my answer',()=>{out.textContent=field.value===''?'Enter a value.':field.valueAsNumber===warm.numeric?' Correct. '+warm.reason:' Review the steps and try again.'});
 reveal(part,'Work it through',warm.reason+' Answer: '+warm.numeric)}
 let a=E(v,'section');if(u.objective)E(a,'strong',u.objective);
 E(a,'p',u.explanation);
 const extra=teaching(u);
 if(extra){
  const panel=E(a,'article');
  E(panel,'b',early?'Play and notice':'Think it through');
  E(panel,'p',extra);
 }
 const apply=u.stage==='Apply';
 let b=E(a,'article');
 E(b,'b',apply?'Application case':early?'Show together':'Worked example');
 E(b,'p',apply?u.practice:u.id==='weekly-p3-t3-l-w5'?'“I found the map,” said Fola. The comma belongs inside the closing speech mark.':u.example);
 E(a,'h3',early?'Invite a response':'Try without looking back');
 E(a,'p',apply?(early?'Let the child show a response before you give a clue. Try again with a familiar object or gesture.':'Solve the case above. Explain which details guided your decision. Change one condition and describe how your answer would change.'):u.practice);
 if(!early){let x=E(a,'textarea');x.setAttribute('aria-label','Practice response');x.placeholder='Show your steps or explain your reasoning.'}
 reveal(a,early?'Adult guide':'Compare with the model',u.answer);E(a,'p',u.activity);
 if(c.paper.length){btn(a,apply?'Review the concept':'Try the application case',()=>{week+=apply?-1:1;lesson();window.scrollTo(0,0)})}
 else if(week>0)reveal(a,'Recall last week',c.units[week-1].practice+' — '+c.units[week-1].answer);
 const more=extend(c,week);
 const lab=E(v,'section');E(lab,'h3',more.title);
 let steps=E(lab,'ol');for(let item of more.steps)E(steps,'li',item);
 if(more.previous){reveal(lab,'Warm-up from week '+week,more.previous.practice);reveal(lab,'Check the warm-up',more.previous.answer)}
 if(!early){
  E(lab,'h3','Apply and explain');E(lab,'p',more.application);reveal(lab,'Model response',more.guide);
  E(lab,'h3','Compare two examples');E(lab,'p',more.contrast.example);
  E(lab,'p','How does this example differ from the one above? Which idea does it illustrate?');
  reveal(lab,'Compare your reasoning',more.contrast.title+' — '+more.contrast.explanation);
  E(lab,'h3','Independent work');E(lab,'p',more.home);
  const q=bank(c).find(x=>x.week===week+1&&x.mode==='Response')||bank(c).find(x=>x.week===week+1);
  if(q){E(lab,'h3','Check your recall');E(lab,'p',q.question);const feedback=E(lab,'output');for(let opt of shuffle(q.options)){let line=E(lab,'p');btn(line,opt,()=>{feedback.textContent=(opt===q.options[q.answer]?'Correct. ':'Try again. ')+u.explanation})}}
 }else{E(lab,'h3','Try together at home');E(lab,'p',more.home);reveal(lab,'Caregiver note',more.guide)}
 let bar=E(v,'nav');if(week)btn(bar,'Previous week',()=>{week--;lesson()});if(week<9)btn(bar,'Next week',()=>{week++;lesson()});btn(bar,'Print',()=>window.print())
}
function project(){
 start(early?'Explore with a caregiver':'Subject workshop');
 const [q,a]=projects[c.subject];let p=E(v,'section');E(p,'p',q);if(!early){
 E(p,'p','One shared challenge for this subject. Use a paper model, a drawing or a written argument.');
 E(p,'ol');const steps=c.grade.startsWith('Primary')?['Show your answer in a picture.','Tell a partner why it works.','Change one detail. Explain what happens.']:c.grade.startsWith('JSS')?['Underline the key facts.','Explain each step and check it against the facts.','Compare two possible approaches.']:['Identify the assumption that matters most.','Support your conclusion with evidence. Consider a competing explanation.','Describe one limitation and propose a way to test it.'];
 for(let step of steps)E(p.lastChild,'li',step);
 E(p,'p','Teacher guide • 2 marks each for accuracy, evidence and explanation. Give 1 for a partly demonstrated skill and 0 if absent.')}
 reveal(p,early?'What to notice':'Model reasoning',a)
}
function shuffle(a){let x=a.slice();for(let i=x.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]]}return x}
function paper(mock){
 let list=c.paper.length?c.units.filter((_,i)=>i%2===0):c.units;
 if(early){start('Observation guide');E(v,'p','Invite one activity at a time. Observe independently, with help, or try another day. Accept gestures or play.');for(let x of c.paper.length?c.paper:c.units){let a=E(v,'section');E(a,'p',x.question||x.practice);reveal(a,'Adult guide',x.answer)}return}
 start(mock?'Term mock · practice only':'Quick CBT · lesson recall');
 let tasks=[];
 for(const q of shuffle(bank(c))){if(tasks.some(x=>x.u.week===q.week))continue;
 tasks.push({u:c.units[q.week-1],question:q.question,key:q.options[q.answer],choices:shuffle(q.options)});if(tasks.length===5)break}
 let written=mock?(c.paper.length?c.paper:corePaper(c)):[];
 E(v,'p','Choose the best match from the lesson. Five automatic marks. '+(mock?(c.paper.length?'Then complete five separate draft questions.':'Then complete five mixed practice tasks. These are class-level exercises, pending term alignment.')+' Written marks require teacher review.':'Use the explanations after submission to guide revision.'));
 let timed=E(v,'label'),box=E(timed,'input');box.type='checkbox';timed.append(' Use a countdown with automatic submission ('+(mock?45:8)+' min)');
 btn(v,'Start',()=>{
 let timedMode=box.checked;active=true;$('choose').hidden=true;start(mock?'Term mock':'Quick CBT');let form=E(v,'form');
 tasks.forEach(({u,choices,question},i)=>{let p=E(form,'section');E(p,'b',(i+1)+'. '+question);for(let x of choices){let l=E(p,'label'),input=E(l,'input');input.type='radio';input.name='q'+i;input.value=String(choices.indexOf(x));l.append(' '+x)}});
 written.forEach((x,i)=>{let p=E(form,'section');let l=E(p,'label',(6+i)+'. '+x.question+' ('+x.marks+' marks)');E(l,'textarea').name='w'+i;if(x.numeric!=null){let n=E(E(p,'label','Final value in digits (omit units and commas)'),'input');n.name='n'+i;n.inputMode='decimal'}});
 function finish(auto){if(!active)return;let data=new FormData(form);let marks=tasks.map(({choices,key},i)=>data.get('q'+i)===String(choices.indexOf(key)));
 if(!auto&&form.querySelectorAll(':checked').length<5&&!confirm('Submit with unanswered questions?'))return;
 stop();$('choose').hidden=false;results.unshift({title:mock?'Term mock':'Quick CBT',tasks,marks,written,values:written.map((_,i)=>data.get('n'+i)),answers:written.map((_,i)=>data.get('w'+i)),auto});report();window.scrollTo(0,0)}
 btn(form,'Submit for review',()=>finish(false));form.onsubmit=e=>e.preventDefault();
 if(timedMode){let end=Date.now()+(mock?45:8)*60000;function tick(){let n=Math.max(0,Math.ceil((end-Date.now())/1000));clock.textContent=Math.floor(n/60)+' min '+n%60+' sec remaining';if(!n)finish(true)}tick();timer=setInterval(tick,500)}
 })
}
function report(){
 start('Practice results');E(v,'p','This class, subject and term only. Print before switching or reloading. Keep your copy private.');
 if(!results.length)E(v,'p','Submit a test to see your results.');else btn(v,'Print results',()=>window.print());
 for(let r of results){
 let p=E(v,'section'),score=r.marks.filter(Boolean).length;E(p,'h3',r.title+' · '+score+'/5 automatic marks'+(r.auto?' · time expired':''));let bar=E(p,'progress');bar.max=5;bar.value=score;
 r.tasks.forEach(({u},i)=>{E(p,'p',(r.marks[i]?'Correct · ':'Review · ')+u.title);if(!r.marks[i]){E(p,'p',r.tasks[i].question);E(p,'strong','Expected response · '+r.tasks[i].key);E(p,'small',u.explanation);btn(p,'Study week '+u.week,()=>{week=u.week-1;lesson();window.scrollTo(0,0)})}});
 let nums=r.written.filter(x=>x.numeric!=null).length;
 if(nums){let n=r.written.filter((x,i)=>r.values[i]?.trim()&&Number(r.values[i])===x.numeric).length;E(p,'h3','Final values · '+n+'/'+nums)}
 if(r.written.length)E(p,'h3','Pending teacher review · '+(r.written.reduce((n,x)=>n+x.marks,0)-nums)+' marks');
 r.written.forEach((x,i)=>{E(p,'p',x.question);E(p,'small','Response · '+(r.answers[i]||'No response'));if(x.numeric!=null)E(p,'p','Final value · '+(r.values[i]||'No response')+' · '+(r.values[i]?.trim()&&Number(r.values[i])===x.numeric?'Correct':'Review'));reveal(p,'Marking reference · '+x.marks+' marks',x.answer)})
 }
}
options(g,courses.map(x=>x.grade));g.onchange=()=>{options(s,courses.filter(x=>x.grade===g.value).map(x=>x.subject).sort());select()};s.onchange=t.onchange=select;g.value='Primary 4';g.onchange();s.value='Mathematics';select();
