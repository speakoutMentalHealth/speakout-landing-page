// Practice items use public lesson sources. Never issue these as confidential exam papers.
const unique=a=>[...new Set(a)];
function group(c){
 const s=c.subject;
 if(/Mathematics|Accounting|Economics/.test(s))return 'number';
 if(/English|Arabic|French|Yoruba|Igbo|Hausa|Literature/.test(s))return 'language';
 if(/Music|Arts|Drawing|Fashion/.test(s))return 'design';
 if(/History|Government|Citizenship|Religious|Heritage/.test(s))return 'evidence';
 if(/Science|Biology|Chemistry|Physics|Geography|Agriculture|Horticulture/.test(s))return 'science';
 if(/Health|Physical|Nutrition|Livestock|Catering|Home Management|Beauty/.test(s))return 'care';
 return 'systems'
}
const lenses={
number:['Show the quantities','List what you know and circle what you need. Put the unit next to each quantity. Estimate the size or sign before using a rule.','An answer may look tidy and still use the wrong unit. Compare it with your estimate, then reverse a step or substitute the result.','Keep the rule, change one value and explain how the result changes.'],
language:['Listen for meaning','Read the example aloud or trace it silently. Underline the word, sound or detail doing the most work. Say what it contributes.','A familiar word can have a different job in a new sentence. Read the surrounding words before choosing a meaning.','Create a second example for a different speaker. Mark what changed and explain why.'],
design:['Make a first draft','Identify the audience and purpose. Sketch or describe two arrangements that use the same elements in a different order.','A neat design may fail its purpose. Ask a partner what they notice first, without telling them your intention.','Revise one feature. Compare both versions against one clear criterion.'],
evidence:['Separate fact and interpretation','Name the source of the idea. Put a detail from it in one column and what you think the detail means in another.','One account can leave out other experiences. State which part is a claim and which part is evidence. Respect different beliefs.','Make a short claim, give supporting evidence and name a question your source cannot answer.'],
science:['Build a model','Draw the parts and use arrows to show a relationship. Label what can be observed and what is inferred. Use paper only.','Two things changing together do not prove cause. Name another factor that could explain the pattern.','Predict a change, name what should stay fixed and explain what observation would challenge your prediction.'],
care:['Think through a situation','Use an imaginary person or household. Describe the goal and the constraints. Work on paper with no personal disclosures.','The same plan may not suit everyone. Identify one access or safety concern and an alternative.','Draw a decision chart with a point where a qualified adult should be consulted.'],
systems:['Trace a process','On paper, map the input, decision and outcome. Mark the point where an error could change the result.','Completing a step is different from confirming the outcome. Name evidence that the process worked.','Change one constraint. Sketch a revised process and add a check before the final step.']
};
export function extend(c,i){
 const u=c.units[i],early=c.grade.startsWith('Nursery'),young=/^Primary [123]$/.test(c.grade);
 const pair=c.units[i%2?i-1:i+1];
 const other=c.units[(i+(i%2?1:2))%10];
 if(early)return {title:'Play, pause and notice',steps:[
 'Show one part of this example with a drawing or gesture. '+u.example,
 'Pause. Invite pointing, movement, speech or quiet watching. '+u.practice,
 ['Offer two pictures. Notice where the child looks.','Switch the order of the pictures. Allow the child to repeat or stop.','Invite the child to lead. Copy their gesture and let them change it.'][Number(c.grade.slice(-1))-1],
 'Return another day. Describe what the child chose without awarding a mark.'],home:pair.practice,guide:pair.answer};
 const [title,method,trap,home]=lenses[group(c)];
 const previous=i>0?c.units[i-1]:null;
 let steps=[young?'Show the example with a drawing or short sentence. Point to the important part.':method,
 young?'Ask a partner to try your example. Where did your answers differ?':trap,
 c.grade.startsWith('SS')?'Give a counterexample or state a condition under which your explanation would need to change.':c.grade.startsWith('JSS')?'Explain your reasoning to a partner who disagrees. What evidence would settle the question?':'Explain the idea in your own words, then make a new example.'];
 const linked=c.paper.length?c.paper[Math.floor(i/2)]:null;
 return {title,steps,previous,home:young?'Draw a new example and label it. Explain one change.':home,
 contrast:other,guide:linked?.answer||pair.answer,application:linked?.question||pair.practice};
}
export function bank(c){
 if(c.grade.startsWith('Nursery'))return [];
 const rows=[];
 for(const [i,u] of c.units.entries()){
  const pool=c.units.filter(x=>x!==u&&x.example!==u.example&&x.explanation!==u.explanation);
  const add=(mode,question,key,choices)=>{
   const values=unique(choices.filter(a=>a&&a!==key&&a.length<=180));
   if(question.length>600||key.length>180||values.length<3)return;
   const options=values.slice(0,3),answer=(i*3+c.term+rows.length)%4;
   options.splice(answer,0,key);rows.push({week:i+1,mode,question,options,answer,points:1,type:'single'})
  };
  if(c.units.filter(x=>x.example===u.example).length===1||i%2===0)add('Example','Which lesson introduced this example? '+u.example,u.title,pool.map(x=>x.title));
  if(c.units.filter(x=>x.answer===u.answer).length===1)add('Response','Which response was given in the lesson for this task? '+u.practice,u.answer,pool.map(x=>x.answer));
  if(c.units.filter(x=>x.explanation===u.explanation).length===1&&!u.explanation.startsWith('Revisit the concept:'))add('Idea','Which lesson contains this explanation? '+u.explanation,u.title,pool.map(x=>x.title));
  if(!rows.some(q=>q.week===i+1))add('Task','Which weekly topic sets this task? '+u.practice,u.title,pool.map(x=>x.title));
 }
 return rows;
}
