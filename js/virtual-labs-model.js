// Original supplementary models, not reviewed curriculum lessons or graded assessments.
// All simulation inputs are bounded. No persistence, external simulations or learner data.
export const LABS=Object.freeze([
 {id:"fractions",title:"Fraction studio",subject:"Mathematics",stage:"Primary",topic:"Parts of a whole",summary:"Explore equal parts, fractions and equivalent values.",question:"If 2 out of 4 equal parts are selected, what fraction of the whole is selected?",choices:["One quarter","One half","Three quarters"],answer:1,explanation:"2/4 simplifies to 1/2. Equal parts are essential."},
 {id:"balance",title:"Balance and moments",subject:"Science and technology",stage:"Junior secondary",topic:"Turning effects of forces",summary:"Investigate how force and distance affect balance.",question:"A 4 N force acts 2 m from the pivot. What is its moment?",choices:["2 N·m","6 N·m","8 N·m"],answer:2,explanation:"Moment equals force × perpendicular distance: 4 × 2 = 8 N·m."},
 {id:"circuit",title:"Virtual circuit",subject:"Science",stage:"Senior secondary",topic:"Current and resistance",summary:"Investigate an ideal resistive circuit using a virtual battery.",question:"With a closed ideal circuit, 6 V across 3 Ω produces what current?",choices:["2 A","3 A","18 A"],answer:0,explanation:"Ohm’s law gives I = V/R = 6/3 = 2 A."},
 {id:"logic",title:"Logic gate studio",subject:"Computing",stage:"Secondary / introductory tertiary",topic:"Boolean logic",summary:"Explore AND, OR, XOR and NOT using binary inputs.",question:"For an XOR gate, what is the output when both inputs are 1?",choices:["0","1","2"],answer:0,explanation:"XOR is 1 only when the two inputs are different."}
]);
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const requireInput=ok=>{if(!ok)throw new RangeError("Choose values within the model limits.");};
function gcd(a,b){return b?gcd(b,a%b):a;}
export function fractionModel(parts,selected){
 requireInput(integer(parts,2,12)&&integer(selected,0,parts));
 const divisor=gcd(parts,selected);
 return {parts,selected,numerator:selected/divisor,denominator:parts/divisor,percent:100*selected/parts};
}
export function balanceModel(leftForce,leftDistance,rightForce,rightDistance){
 requireInput([leftForce,rightForce].every(v=>integer(v,1,10))&&[leftDistance,rightDistance].every(v=>integer(v,1,5)));
 const left=leftForce*leftDistance,right=rightForce*rightDistance;
 return {left,right,tilt:left===right?"balanced":left>right?"left":"right"};
}
export function circuitModel(voltage,resistance,closed){
 requireInput(integer(voltage,1,12)&&integer(resistance,1,12)&&typeof closed==="boolean");
 const current=closed?voltage/resistance:0;
 return {voltage,resistance,closed,current,power:current*current*resistance};
}
export function logicModel(gate,a,b){
 requireInput(["AND","OR","XOR","NOT"].includes(gate)&&integer(a,0,1)&&integer(b,0,1));
 const output=gate==="AND"?a&b:gate==="OR"?a|b:gate==="XOR"?a^b:1-a;
 return {gate,a,b:gate==="NOT"?null:b,output};
}
export function checkUnderstanding(id,choice){
 const lab=LABS.find(x=>x.id===id);
 requireInput(Boolean(lab)&&integer(choice,0,lab.choices.length-1));
 return {correct:choice===lab.answer,explanation:lab.explanation};
}
