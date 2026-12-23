/** Public-only supplementary learning tools. Ported from the existing web
 * guided-study-model.js, virtual-labs-model.js and community-planner-model.js.
 * No account, grades, uploads, persistent state or network requests. */
export const LESSONS = [
 {id:'fractions',subject:'Mathematics',title:'Equivalent fractions',example:'Two out of four equal pieces is the same amount as one out of two.',steps:['Draw four equal boxes and shade two.','Regroup them into two equal pairs.','One of the two pairs is shaded: 2/4 = 1/2.'],question:'Which is equal to 1/2?',choices:['1/4','3/6','4/6'],answer:1,why:'3/6 simplifies to 1/2 because both terms can be divided by 3.'},
 {id:'moments',subject:'Science',title:'Forces and turning effects',example:'A 2 N force acting 3 m from a pivot has a moment of 6 N·m.',steps:['Identify force in newtons.','Identify perpendicular distance in metres.','Multiply the two to calculate the turning effect.'],question:'What is the moment of 4 N at 2 m?',choices:['2 N·m','6 N·m','8 N·m'],answer:2,why:'Moment = 4 × 2 = 8 N·m.'},
 {id:'logic',subject:'Computing',title:'Boolean logic',example:'An AND gate returns 1 only when both inputs are 1.',steps:['Identify the gate.','Write the two inputs, each either 0 or 1.','Apply the gate rule to obtain the output.'],question:'What is AND(1,0)?',choices:['0','1','2'],answer:0,why:'AND requires both inputs to be 1, so the output is 0.'}
] as const;
export const LABS = [
 {id:'fractions',title:'Fraction studio',subject:'Mathematics',stage:'Primary',summary:'Explore equal parts, fractions and equivalent values.',question:'If 2 out of 4 equal parts are selected, what fraction of the whole is selected?',choices:['One quarter','One half','Three quarters'],answer:1,explanation:'2/4 simplifies to 1/2. Equal parts are essential.'},
 {id:'balance',title:'Balance and moments',subject:'Science and technology',stage:'Junior secondary',summary:'Investigate how force and distance affect balance.',question:'A 4 N force acts 2 m from the pivot. What is its moment?',choices:['2 N·m','6 N·m','8 N·m'],answer:2,explanation:'Moment equals force × perpendicular distance: 4 × 2 = 8 N·m.'},
 {id:'circuit',title:'Virtual circuit',subject:'Science',stage:'Senior secondary',summary:'Investigate an ideal resistive circuit using a virtual battery.',question:'With a closed ideal circuit, 6 V across 3 Ω produces what current?',choices:['2 A','3 A','18 A'],answer:0,explanation:'Ohm’s law gives I = V/R = 6/3 = 2 A.'},
 {id:'logic',title:'Logic gate studio',subject:'Computing',stage:'Secondary / introductory tertiary',summary:'Explore AND, OR, XOR and NOT using binary inputs.',question:'For an XOR gate, what is the output when both inputs are 1?',choices:['0','1','2'],answer:0,explanation:'XOR is 1 only when the two inputs are different.'}
] as const;
const integer=(v:number,min:number,max:number)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function check(ok:unknown):asserts ok{if(!ok)throw new RangeError('Choose values within the model limits.');}
export function practice(id:string,index:number){ const item=LESSONS.find(x=>x.id===id);check(item&&integer(index,0,item.choices.length-1));return {correct:index===item.answer,explanation:item.why};}
export function checkUnderstanding(id:string,index:number){const item=LABS.find(x=>x.id===id);check(item&&integer(index,0,item.choices.length-1));return {correct:index===item.answer,explanation:item.explanation};}
function gcd(a:number,b:number):number{return b?gcd(b,a%b):a;}
export function fractionModel(parts:number,selected:number){check(integer(parts,2,12)&&integer(selected,0,parts));const divisor=gcd(parts,selected);return {parts,selected,numerator:selected/divisor,denominator:parts/divisor,percent:100*selected/parts};}
export function balanceModel(leftForce:number,leftDistance:number,rightForce:number,rightDistance:number){check([leftForce,rightForce].every(v=>integer(v,1,10))&&[leftDistance,rightDistance].every(v=>integer(v,1,5)));const left=leftForce*leftDistance,right=rightForce*rightDistance;return {left,right,tilt:left===right?'balanced':left>right?'left':'right'};}
export function circuitModel(voltage:number,resistance:number,closed:boolean){check(integer(voltage,1,12)&&integer(resistance,1,12)&&typeof closed==='boolean');const current=closed?voltage/resistance:0;return {voltage,resistance,closed,current,power:current*current*resistance};}
export type Gate='AND'|'OR'|'XOR'|'NOT';
export function logicModel(gate:Gate,a:number,b:number){check(['AND','OR','XOR','NOT'].includes(gate)&&integer(a,0,1)&&integer(b,0,1));const output=gate==='AND'?a&b:gate==='OR'?a|b:gate==='XOR'?a^b:1-a;return {gate,a,b:gate==='NOT'?null:b,output};}
export type PlanInput={minutes:number;sessionMinutes:number;transition:number;days:number;groups:number;learnersPerGroup:number};
export const DEFAULT_PLAN:PlanInput={minutes:180,sessionMinutes:45,transition:10,days:5,groups:6,learnersPerGroup:15};
export function planCommunity({minutes,sessionMinutes,transition,days,groups,learnersPerGroup}:PlanInput){
 check(integer(minutes,60,480)&&integer(sessionMinutes,20,120)&&integer(transition,0,30)&&integer(days,1,7)&&integer(groups,1,12)&&integer(learnersPerGroup,1,50));
 const daily=Math.min(groups,Math.floor((minutes+transition)/(sessionMinutes+transition))),weeklySlots=daily*days,minimum=Math.floor(weeklySlots/groups),extra=weeklySlots%groups;
 return {daily,weeklySlots,learners:groups*learnersPerGroup,minimumSessionsPerGroup:minimum,groupsWithExtraSession:extra,minutesPerGroup:minimum*sessionMinutes};
}

// Source: existing repository data/home-learning-catalog.json (development-preview).
export const RESOURCE_INDEX = [
  {
    "id": "nursery-counting",
    "level": "Nursery",
    "subject": "Numeracy",
    "topic": "Counting one to five",
    "resource_url": "early-years-counting-pack.html",
    "review_status": "unreviewed"
  },
  {
    "id": "primary-1-3-maths",
    "level": "Primary 1–3",
    "subject": "Mathematics",
    "topic": "Counting, place value and arithmetic",
    "resource_url": "primary-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "primary-1-3-english",
    "level": "Primary 1–3",
    "subject": "English",
    "topic": "Phonics, sentences and comprehension",
    "resource_url": "primary-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "primary-4-6-maths",
    "level": "Primary 4–6",
    "subject": "Mathematics",
    "topic": "Multiplication, fractions and percentages",
    "resource_url": "upper-primary-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "primary-4-6-english",
    "level": "Primary 4–6",
    "subject": "English",
    "topic": "Comprehension, writing and evidence",
    "resource_url": "upper-primary-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "jss-1-3-mathematics",
    "level": "JSS 1–3",
    "subject": "Mathematics",
    "topic": "Integers, algebra and linear equations",
    "resource_url": "junior-secondary-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "jss-1-3-english",
    "level": "JSS 1–3",
    "subject": "English",
    "topic": "Reading, formal language and evidence",
    "resource_url": "junior-secondary-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "ss-1-3-mathematics",
    "level": "SS 1–3",
    "subject": "Mathematics",
    "topic": "Linear functions, quadratics and probability",
    "resource_url": "senior-secondary-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "ss-1-3-english",
    "level": "SS 1–3",
    "subject": "English",
    "topic": "Coherent paragraphs, summary writing and argument",
    "resource_url": "senior-secondary-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "jss-1-3-basic-science",
    "level": "JSS 1–3",
    "subject": "Basic Science",
    "topic": "Living things, mixtures and ecosystems",
    "resource_url": "secondary-science-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "ss-1-3-biology",
    "level": "SS 1–3",
    "subject": "Biology",
    "topic": "Cells, photosynthesis and inheritance",
    "resource_url": "secondary-science-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "primary-1-3-basic-science",
    "level": "Primary 1–3",
    "subject": "Basic Science",
    "topic": "Senses, plants and states of matter",
    "resource_url": "primary-science-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "primary-4-6-basic-science",
    "level": "Primary 4–6",
    "subject": "Basic Science",
    "topic": "Weather, food chains and forces",
    "resource_url": "primary-science-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "primary-1-3-social-studies",
    "level": "Primary 1–3",
    "subject": "Social Studies",
    "topic": "Community helpers, responsibility and local services",
    "resource_url": "social-civic-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "primary-4-6-social-studies",
    "level": "Primary 4–6",
    "subject": "Social Studies",
    "topic": "Cooperation, environment and school participation",
    "resource_url": "social-civic-home-learning-packs.html",
    "review_status": "unreviewed"
  },
  {
    "id": "jss-1-3-civic-education",
    "level": "JSS 1–3",
    "subject": "Civic Education",
    "topic": "Respect, service and constructive communication",
    "resource_url": "social-civic-home-learning-packs.html",
    "review_status": "unreviewed"
  }
] as const;
export type ResourceEntry=(typeof RESOURCE_INDEX)[number];
export function filterResources(query:string,level:string,guardian=false):ResourceEntry[]{
 const terms=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 return RESOURCE_INDEX.filter(r=>(!guardian||r.level==='Nursery'||r.level==='Primary 1–3')&&(level==='All'||r.level===level)&&terms.every(term=>(r.level+' '+r.subject+' '+r.topic).toLocaleLowerCase().includes(term)));
}
export function resourceUrl(id:string):string|undefined{
 const resource=RESOURCE_INDEX.find(r=>r.id===id);
 return resource?'https://speakoutmentalhealth.org/'+resource.resource_url:undefined;
}
