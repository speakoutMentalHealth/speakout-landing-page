import {LABS,fractionModel,balanceModel,circuitModel,logicModel,checkUnderstanding} from "./virtual-labs-model.js";
const el=id=>document.getElementById(id),node=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
let active=null,readControls=()=>{},choice=null;
const configurations={
 fractions:{instruction:"Select the number of equal parts in a whole, then choose how many parts are filled.",challenge:"Can you make two different fractions that represent one half?",formula:"Fraction = selected equal parts / total equal parts.",fields:[["parts","Total equal parts",2,12,4],["selected","Selected parts",0,4,2]]},
 balance:{instruction:"Adjust a force and its perpendicular distance from the central pivot on either side.",challenge:"Keep the left force fixed. Can you balance it by changing the right distance?",formula:"Moment = force × perpendicular distance. Equal opposing moments balance an ideal beam.",fields:[["leftForce","Left force (N)",1,10,4],["leftDistance","Left distance (m)",1,5,2],["rightForce","Right force (N)",1,10,2],["rightDistance","Right distance (m)",1,5,4]]},
 circuit:{instruction:"Change voltage or resistance, then open or close the virtual switch.",challenge:"With the switch closed, predict how doubling resistance changes current at a fixed voltage.",formula:"Ideal DC model: I = V/R when closed; I = 0 when open. Power dissipated in the resistor = I²R. Real circuits have additional limits.",fields:[["voltage","Virtual voltage (V)",1,12,6],["resistance","Virtual resistance (Ω)",1,12,3]]},
 logic:{instruction:"Choose a gate, then set the binary input values. NOT uses input A only.",challenge:"Compare AND with OR and XOR when both inputs are 1.",formula:"AND: both 1; OR: at least one 1; XOR: different inputs; NOT: invert A.",fields:[]}
};
function labelledRange([id,label,min,max,value]){
 const wrap=node("div","","field"),l=node("label",label);l.htmlFor="control-"+id;
 const input=node("input","");input.type="range";input.id=l.htmlFor;input.min=String(min);input.max=String(max);input.step="1";input.value=String(value);
 const out=node("output",String(value));out.htmlFor=input.id;out.id="value-"+id;input.setAttribute("aria-describedby",out.id);
 wrap.append(l,input,out);el("controls").append(wrap);input.addEventListener("input",()=>readControls());return input;
}
function selectField(id,label,values,initial){const l=node("label",label);l.htmlFor="control-"+id;const s=node("select","");s.id=l.htmlFor;for(const v of values){const o=node("option",String(v));o.value=String(v);s.append(o);}s.value=String(initial);const field=node("div","","select-field");field.append(l,s);el("controls").append(field);s.addEventListener("change",()=>readControls());return s;}
const fmt=v=>Number(v.toFixed(3)).toString();
function drawFraction(m){const bar=node("div","","fraction-bar");bar.style.gridTemplateColumns="repeat("+m.parts+",minmax(0,1fr))";for(let i=0;i<m.parts;i++)bar.append(node("div","",i<m.selected?"part filled":"part"));el("visual").append(bar,node("p",m.selected+" / "+m.parts,"visual-label"));}
function drawBalance(m){const stage=node("div","","beam-stage"),beam=node("div","","beam");beam.style.transform="rotate("+(m.tilt==="left"?-10:m.tilt==="right"?10:0)+"deg)";beam.append(node("span",m.left+" N·m"),node("span",m.right+" N·m"));stage.append(beam,node("div","","pivot"));el("visual").append(stage,node("p","Beam: "+m.tilt,"visual-label"));}
function drawCircuit(m){const diagram=node("div","","circuit "+(m.closed?"closed":"open"));diagram.append(node("span",m.voltage+" V","component"),node("span",m.closed?"Closed":"Open","switch"),node("span",m.resistance+" Ω","component"));el("visual").append(diagram,node("p",m.closed?"Closed virtual loop":"Open virtual loop","visual-label"));}
function drawLogic(m){const diagram=node("div","","logic");const inputs=node("div","");inputs.append(node("span","A = "+m.a),...(m.b===null?[]:[node("span","B = "+m.b)]));diagram.append(inputs,node("strong",m.gate,"gate"),node("strong",String(m.output),"bit"));el("visual").append(diagram);}
function setup(){
 const c=configurations[active.id],controls=el("controls");controls.replaceChildren();const ranges=Object.fromEntries(c.fields.map(f=>[f[0],labelledRange(f)]));
 let switchInput,gate,a,b;
 if(active.id==="circuit"){switchInput=selectField("switch","Virtual switch",["Closed","Open"],"Closed");}
 if(active.id==="logic"){gate=selectField("gate","Logic gate",["AND","OR","XOR","NOT"],"AND");a=selectField("a","Input A",[0,1],1);b=selectField("b","Input B",[0,1],0);}
 readControls=()=>{
  el("visual").replaceChildren();
  if(active.id==="fractions"){ranges.selected.max=ranges.parts.value;if(Number(ranges.selected.value)>Number(ranges.parts.value))ranges.selected.value=ranges.parts.value;}
  const v=Object.fromEntries(Object.entries(ranges).map(([id,input])=>{el("value-"+id).value=input.value;return [id,Number(input.value)];}));
  if(active.id==="fractions"){const m=fractionModel(v.parts,v.selected);drawFraction(m);el("result").textContent=m.selected+"/"+m.parts+" = "+m.numerator+"/"+m.denominator+" = "+fmt(m.percent)+"% of the whole.";}
  if(active.id==="balance"){const m=balanceModel(v.leftForce,v.leftDistance,v.rightForce,v.rightDistance);drawBalance(m);el("result").textContent="Left moment: "+m.left+" N·m. Right moment: "+m.right+" N·m. "+(m.tilt==="balanced"?"Balanced.":"The "+m.tilt+" side turns downward.");}
  if(active.id==="circuit"){const m=circuitModel(v.voltage,v.resistance,switchInput.value==="Closed");drawCircuit(m);el("result").textContent="Current: "+fmt(m.current)+" A. Resistor power: "+fmt(m.power)+" W.";}
  if(active.id==="logic"){b.disabled=gate.value==="NOT";const m=logicModel(gate.value,Number(a.value),Number(b.value));drawLogic(m);el("result").textContent=m.gate+" output: "+m.output+".";}
 };
 readControls();
}
function resetQuiz(){choice=null;el("choices").replaceChildren();el("feedback").textContent="Choose an answer to check your understanding.";el("question").textContent=active.question;active.choices.forEach((text,i)=>{const l=node("label","","answer");const r=node("input","");r.type="radio";r.name="answer";r.value=String(i);r.addEventListener("change",()=>{choice=i;el("feedback").textContent="Ready to check.";});l.append(r,node("span",text));el("choices").append(l);});}
function open(lab){
 active=lab;el("workspace").hidden=false;el("lab-title").textContent=lab.title;el("lab-meta").textContent=lab.subject+" · "+lab.stage+" · "+lab.topic+" · provisional placement";el("instruction").textContent=configurations[lab.id].instruction;el("formula").textContent=configurations[lab.id].formula;el("challenge").textContent=configurations[lab.id].challenge;
 setup();resetQuiz();el("lab-title").focus();
}
if(el("catalogue")){
 for(const lab of LABS){const card=node("article","","lab-card"),a=node("a","Open "+lab.title,"lab-entry-link");a.href="virtual-lab-activity.html?lab="+encodeURIComponent(lab.id);card.dataset.lab=lab.id;const art=node("div",({fractions:"½",balance:"N·m",circuit:"V / Ω",logic:"0  1"})[lab.id],"edu-lab-card-art");art.setAttribute("aria-hidden","true");card.append(art,node("span",lab.subject,"category"),node("h3",lab.title),node("p",lab.summary),node("p",lab.stage+" · supplementary","muted"),a);el("catalogue").append(card);}
}else if(el("workspace")){
 const lab=LABS.find(l=>l.id===new URLSearchParams(location.search).get("lab"));
 if(lab){open(lab);document.title=lab.title+" | SpeakOut Virtual Laboratories";}else el("labUnavailable").hidden=false;
 el("reset").addEventListener("click",()=>{if(active){setup();resetQuiz();el("reset").focus();}});
 el("check").addEventListener("click",()=>{if(!active||choice===null){el("feedback").textContent="Choose an answer first.";return;}const result=checkUnderstanding(active.id,choice);el("feedback").textContent=(result.correct?"Correct. ":"Not quite. ")+result.explanation;});
}
