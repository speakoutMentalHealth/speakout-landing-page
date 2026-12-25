import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GRADES,offerings,COURSE_PLANS,SUBJECT_WEEKLY_UNITS,LESSONS,getSubjectPlan,getSubjectWeeklyLesson,getSubjectReview,getAssessmentDraft,getIndependentAssessment,getLesson} from '../js/community-curriculum-model.js';
import {PRACTICE_KEY,createPracticeStore} from '../js/community-practice-store.js';
const core=new Set(['Mathematics','Early numeracy','English Studies','English Language','Language and communication','General Mathematics','One trade subject']);
const terms=[1,2,3],weeks=Array.from({length:10},(_,i)=>i+1);
test('every real non-core class-subject combination has three distinct ten-week draft sequences',()=>{
 const expected=[];
 for(const grade of GRADES)for(const subject of new Set(offerings(grade).flatMap(x=>x.subjects)))if(!core.has(subject))expected.push([grade,subject]);
 assert.equal(expected.length,219);assert.equal(COURSE_PLANS.length,657);
 const sequences=new Set();let total=0,linked=0,linkedTerms=0,fullyLinkedPairs=0;
 for(const [grade,subject] of expected){
  const allTopics=[];let pairLinks=0;
  for(const term of terms){
   const p=getSubjectPlan(grade,subject,term);assert.ok(p,grade+' '+subject+' '+term);
   assert.equal(p.reviewStatus,'educator-review-pending');assert.equal(p.alignment,'subject-framework-only');assert.deepEqual(p.weeks.map(w=>w.week),weeks);
   const topics=p.weeks.filter(w=>w.stage==='Learn').map(w=>w.topic);assert.equal(new Set(topics).size,5);allTopics.push(...topics);
   const signature=topics.join('|');assert.ok(!sequences.has(signature),signature);sequences.add(signature);
   let n=0;for(const w of p.weeks){
    total++;assert.ok(w.objective.length>20);assert.equal(w.stage,w.week%2?'Learn':'Apply');assert.equal(w.topic,p.weeks[2*Math.floor((w.week-1)/2)].topic);
    const unit=getSubjectWeeklyLesson(grade,subject,term,w.week);
    if(w.lessonId){assert.equal(unit.id,w.lessonId);assert.equal(unit.grade,grade);assert.equal(unit.subject,subject);assert.equal(unit.week,w.week);assert.equal(unit.term,term);assert.equal(unit.objective,w.objective);assert.equal(getLesson(unit.id),unit);n++;}else assert.equal(unit,undefined);
   }
   assert.ok(n===0||n===10);linked+=n;pairLinks+=n;if(n===10)linkedTerms++;
  }
  assert.equal(new Set(allTopics).size,15,grade+' '+subject);if(pairLinks===30)fullyLinkedPairs++;else assert.equal(pairLinks,0);
 }
 assert.equal(total,6570);assert.equal(linked,5940);assert.equal(linkedTerms,594);assert.equal(fullyLinkedPairs,198);
});
test('subject weeks pair one authored concept with a separate applied task; no approval claims or duplicate IDs',()=>{
 assert.equal(SUBJECT_WEEKLY_UNITS.length,5940);assert.equal(LESSONS.length,9422);assert.equal(new Set(LESSONS.map(x=>x.id)).size,LESSONS.length);
 const concepts=new Set(),explanations=new Set();for(const u of SUBJECT_WEEKLY_UNITS){
  assert.equal(u.format,'subject-weekly');assert.equal(u.alignment,'subject-framework-only');assert.equal(u.reviewStatus,'educator-review-pending');
  for(const f of ['explanation','example','practice','activity','objective'])assert.ok(u[f].length>=3,u.id+' '+f);
  assert.ok(u.answer.trim(),u.id+' answer');assert.notEqual(u.practice,u.answer);assert.equal(u.checks[0].question,u.practice);assert.equal(u.checks[0].answer,u.answer);
  if(u.stage==='Learn'){assert.ok(!concepts.has(u.conceptId));assert.ok(!explanations.has(u.explanation));concepts.add(u.conceptId);explanations.add(u.explanation);}
  else{const prior=getLesson(u.relatedLesson);assert.equal(prior.conceptId,u.conceptId);assert.equal(prior.week+1,u.week);assert.notEqual(prior.practice,u.practice);assert.notEqual(prior.answer,u.answer);}
 }
 assert.equal(concepts.size,2970);assert.equal(explanations.size,2970);
});
test('practice paper is available only for complete linked terms, with traceable questions and suggested marking',()=>{
 let n=0;
 for(const grade of GRADES)for(const term of terms){
  const p=getAssessmentDraft(grade,'core',term);assert.equal(p.questions.length,20);assert.equal(p.totalMarks,grade.startsWith('Nursery')?null:40);assert.equal(p.reviewStatus,'educator-review-pending');n++;
  for(const q of p.questions){assert.equal(q.marks,grade.startsWith('Nursery')?null:2);assert.equal(q.question,getLesson(q.id).checks[0].question);assert.equal(q.answer,getLesson(q.id).checks[0].answer);}
 }
 for(const p of COURSE_PLANS){
  const review=getSubjectReview(p.grade,p.subject,p.term),paper=getAssessmentDraft(p.grade,p.subject,p.term);
  if(p.weeks.every(w=>w.lessonId)){
   assert.equal(review.length,10);assert.equal(paper.totalMarks,p.grade.startsWith('Nursery')?null:20);assert.equal(paper.reviewStatus,'educator-review-pending');assert.deepEqual(paper.questions.map(q=>q.number),weeks);assert.deepEqual(paper.questions.map(q=>q.week),weeks);
   for(const q of paper.questions){assert.equal(q.question,getLesson(q.id).practice);assert.equal(q.answer,getLesson(q.id).answer);}n++;
  }else{assert.equal(review.length,0);assert.equal(paper,null);}
 }
 assert.equal(n,639);
});
test('representative numeric answer keys agree with independently computed values',()=>{
 const cases=[
  ['SS 1','Physics',1,1,3600,/m/],['SS 1','Physics',1,3,7-2,/N/],['SS 1','Physics',1,5,6-(-2),/m/],['SS 1','Physics',1,7,(15-3)/6,/m\/s/],['SS 1','Physics',1,9,-3*4,/m/],
  ['SS 3','Physics',1,1,.5*4*2**2,/J/],['SS 3','Physics',1,3,1/.25,/Hz/],['SS 3','Physics',1,5,1/(1/10-1/15),/cm/],['SS 3','Physics',1,7,5*2,/J/],['SS 3','Physics',1,9,5-1.5,/A/],
  ['SS 1','Chemistry',1,1,90/30,/g\/cm/],['SS 1','Chemistry',1,3,27-13],['SS 1','Chemistry',1,9,2*2],['JSS 2','Intermediate Science',1,9,(3+5+7)/3],
 ];
 for(const [grade,subject,term,week,num,unit] of cases){const answer=getSubjectWeeklyLesson(grade,subject,term,week).answer;const value=Number(answer.replace('−','-').match(/[+-]?\d+(?:\.\d+)?/)[0]);assert.ok(Math.abs(value-num)<1e-8,answer);if(unit)assert.match(answer,unit);}
});
test('practice storage defaults off, persists only valid IDs with explicit writes, and clears its own key',()=>{
 const data=new Map([['outside-key','keep']]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const ids=new Set(['abc','def']);const store=createPracticeStore(()=>storage,ids);
 assert.deepEqual(store.read(),{enabled:false,ids:[],available:true});assert.equal(data.size,1);
 assert.equal(store.write(['abc','unknown','abc',0,'def']),true);
 assert.deepEqual(JSON.parse(data.get(PRACTICE_KEY)),{version:1,enabled:true,ids:['abc','def']});
 assert.deepEqual(createPracticeStore(()=>storage,ids).read(),{enabled:true,ids:['abc','def'],available:true});
 assert.equal(store.clear(),true);assert.deepEqual(store.read(),{enabled:false,ids:[],available:true});assert.equal(data.get('outside-key'),'keep');
 for(const bad of ['{',JSON.stringify({version:2,enabled:true,ids:['abc']}),JSON.stringify({version:1,enabled:true,ids:['abc'],name:'private'}),'x'.repeat(350001)]){
  data.set(PRACTICE_KEY,bad);assert.equal(store.read().enabled,false);assert.deepEqual(store.read().ids,[]);
 }
 const denied=createPracticeStore(()=>{throw Error('blocked');},ids);assert.equal(denied.read().available,false);assert.equal(denied.write(['abc']),false);assert.equal(denied.clear(),false);
 assert.doesNotMatch(readFileSync(new URL('../js/community-practice-store.js',import.meta.url),'utf8'),/fetch\(|indexedDB|document\.cookie|firebase|XMLHttpRequest/);
});

test('environmental chemistry visual explains the same fictional data as its example',async()=>{
 const {renderTeachingVisual}=await import('../js/community-teaching-visuals.js');
 const el=(tag,value='',className='')=>({tag,value,className,children:[],append(...nodes){this.children.push(...nodes);}});
 const id='course-jss-3-intermediate-science-t2-w9',lesson=getLesson(id);
 const fig=renderTeachingVisual(id,el);
 assert.match(lesson.title,/Environmental chemistry/);assert.match(lesson.example,/nitrate 2 and 8/);
 assert.match(fig.children[0].value,/nitrate concentration/);
 assert.match(fig.children.at(-1).value,/four times sample A/);
 const cells=fig.children[1].children[0].children[1].children.flatMap(row=>row.children.map(cell=>cell.value));
 assert.deepEqual(cells,['A','2','B','8']);
});

test('independent assessment tasks cover every newly linked Nursery, Primary JSS digital, Business Studies and Further Mathematics terms without recycling weekly questions',()=>{
 let exams=0,observations=0,tasks=0;const marksByPaper=new Map();
 for(const plan of COURSE_PLANS){
  const paper=getIndependentAssessment(plan.grade,plan.subject,plan.term);
  const expanded=['Business Studies','Further Mathematics'].includes(plan.subject);
  const expected=expanded||plan.grade.startsWith('Nursery')||plan.subject==='Basic Digital Literacy'||(plan.subject==='Digital Technologies'&&plan.grade.startsWith('JSS'));
  if(expected)assert.ok(paper,plan.grade+' '+plan.subject);
  assert.equal(Boolean(paper),plan.weeks.every(w=>w.lessonId),plan.grade+' '+plan.subject);
  if(!paper)continue;
  assert.equal(paper.reviewStatus,'educator-review-pending');assert.equal(paper.questions.length,5);
  const allPractice=new Set(getSubjectReview(plan.grade,plan.subject,plan.term).map(q=>q.question));
  assert.deepEqual(paper.questions.map(q=>q.week),[1,3,5,7,9]);
  assert.deepEqual(paper.questions.map(q=>q.number),[1,2,3,4,5]);
  const isEarly=plan.grade.startsWith('Nursery');
  assert.equal(paper.kind,isEarly?'observation':'independent-draft');
  const mark=paper.totalMarks;marksByPaper.set(mark,(marksByPaper.get(mark)||0)+1);
  assert.equal(mark,isEarly?null:expected&&!expanded?20:expanded?40:paper.questions.reduce((n,q)=>n+q.marks,0));
  if(!isEarly)assert.ok([20,25,30,40].includes(mark));
  for(const q of paper.questions){
   assert.ok(getLesson(q.id));assert.ok(!allPractice.has(q.question));assert.ok(q.answer.length>=20);
   assert.equal(q.marks,isEarly?null:mark/5);
   if(!isEarly){if(expected)assert.match(q.answer,/mark/i);else assert.ok(q.answer.trim().length>=20);}tasks++;
  }
  if(isEarly)observations++;else exams++;
 }
 assert.equal(observations,27);assert.equal(exams,567);assert.equal(tasks,2970);
 assert.deepEqual(Object.fromEntries(marksByPaper),{'null':27,'20':18,'25':135,'30':18,'40':396});
});
test('pictorial cues render label equivalents and distinct accurate models',async()=>{
 const {renderTeachingVisual}=await import('../js/community-teaching-visuals.js');
 const el=(tag,value='',className='')=>({tag,value,className,children:[],attributes:{},append(...nodes){this.children.push(...nodes);},setAttribute(k,v){this.attributes[k]=v;}});
 const fig=renderTeachingVisual('course-nursery-1-creative-and-physical-development-t2-w1',el);
 assert.equal(fig.children[0].value,'Round outline');
 const cards=fig.children[1].children;
 assert.deepEqual(cards.map(c=>c.children[1].value),['Circle','Triangle']);
 assert.ok(cards.every(c=>c.children[0].attributes['aria-hidden']==='true'));
 const sum=renderTeachingVisual('course-primary-5-basic-digital-literacy-t2-w5',el);
 assert.match(sum.children.at(-1).value,/4 \+ 7 = 11/);
});

test('new structured courses carry individual objectives, 40-minute teaching plans and multipart assessment rubrics',()=>{
 let concepts=0,questions=0;
 for(const plan of COURSE_PLANS.filter(p=>['Business Studies','Further Mathematics'].includes(p.subject))){
  assert.equal(plan.weeks.filter(w=>w.lessonId).length,10);
  const paper=getIndependentAssessment(plan.grade,plan.subject,plan.term);
  assert.equal(paper.totalMarks,40);assert.equal(paper.questions.length,5);assert.match(paper.duration,/50–60 min/);
  for(const q of paper.questions){
   const u=getLesson(q.id);assert.ok(u.objective.length>=35);assert.ok(u.explanation.length>=180);
   assert.ok(u.teacherNote.length>=120);assert.match(u.teacherNote,/5 min/);
   assert.match(q.question,/\(a\)/);assert.match(q.question,/\(b\)/);
   assert.match(q.answer,/8 marks/);assert.equal(q.marks,8);questions++;
   assert.equal(u.stage,'Learn');assert.equal(getLesson(getSubjectWeeklyLesson(plan.grade,plan.subject,plan.term,u.week+1).id).teacherNote,u.teacherNote);concepts++;
  }
 }
 assert.equal(concepts,90);assert.equal(questions,90);
 const early=getSubjectWeeklyLesson('Nursery 1','Health and social habits',1,1);
 assert.doesNotMatch(early.objective,/recognise or demonstrate recognise/);
 assert.match(early.objective,/adult support/);
});
test('representative independently computed structured assessment answers agree with authored keys',()=>{
 const rubric=(grade,subject,term,n)=>getIndependentAssessment(grade,subject,term).questions[n-1].answer;
 assert.match(rubric('JSS 1','Business Studies',2,4),new RegExp(String(2*75+140)));
 assert.match(rubric('JSS 2','Business Studies',2,4),new RegExp(String(8*300-(1200+500+350))));
 assert.match(rubric('JSS 3','Business Studies',1,5),new RegExp(String(720/(110-70))));
 assert.match(rubric('JSS 3','Business Studies',2,3),new RegExp(String(1000+180).replace(/(\d)(\d{3})/,'$1,$2')));
 assert.match(rubric('SS 1','Further Mathematics',1,5),new RegExp(String(10*(7+(7+9*4))/2)));
 assert.match(rubric('SS 2','Further Mathematics',1,5),new RegExp(String(10*3**3)));
 assert.match(rubric('SS 2','Further Mathematics',2,3),/−1\/8/);
 assert.equal(2*(3/4)**2-3*(3/4)+1,-1/8);
 assert.match(rubric('SS 3','Further Mathematics',2,1),new RegExp(String(-2*3**2+12*3+1)));
 assert.match(rubric('SS 3','Further Mathematics',2,5),/127\/48/);
 assert.ok(Math.abs((127/48)**2-7)<.00044);
 assert.match(rubric('SS 3','Further Mathematics',3,5),new RegExp(String(7*7)));
});
