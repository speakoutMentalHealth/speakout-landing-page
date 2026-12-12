import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {LABS,fractionModel,balanceModel,circuitModel,logicModel,checkUnderstanding} from "../js/virtual-labs-model.js";
test("fractions simplify correctly across all bounded equal-part models",()=>{
 for(let parts=2;parts<=12;parts++)for(let selected=0;selected<=parts;selected++){
  const m=fractionModel(parts,selected);assert.equal(m.numerator*parts,m.denominator*selected);assert.ok(m.percent>=0&&m.percent<=100);
 }
 assert.deepEqual(fractionModel(4,2),{parts:4,selected:2,numerator:1,denominator:2,percent:50});
 assert.throws(()=>fractionModel(4,5),RangeError);
 assert.throws(()=>fractionModel(0,0),RangeError);
});
test("ideal moments and direction are calculated using force times distance",()=>{
 assert.deepEqual(balanceModel(4,2,2,4),{left:8,right:8,tilt:"balanced"});
 assert.equal(balanceModel(5,2,2,4).tilt,"left");
 assert.equal(balanceModel(1,1,2,4).tilt,"right");
 assert.throws(()=>balanceModel(11,1,1,1),RangeError);
});
test("closed and open ideal circuits obey Ohm's law and resistor power",()=>{
 assert.equal(circuitModel(6,3,true).current,2);
 assert.equal(circuitModel(6,3,true).power,12);
 assert.equal(circuitModel(6,3,false).current,0);
 assert.equal(circuitModel(6,3,false).power,0);
 assert.throws(()=>circuitModel(6,0,true),RangeError);
});
test("Boolean truth tables and single-input NOT are correct",()=>{
 for(const a of [0,1])for(const b of [0,1]){
  assert.equal(logicModel("AND",a,b).output,a*b);
  assert.equal(logicModel("OR",a,b).output,Math.max(a,b));
  assert.equal(logicModel("XOR",a,b).output,Number(a!==b));
  assert.equal(logicModel("NOT",a,b).output,1-a);
  assert.equal(logicModel("NOT",a,b).b,null);
 }
 assert.throws(()=>logicModel("NAND",1,1),RangeError);
});
test("practice answers do not issue grades or store personal data; campus links the lab",()=>{
 assert.equal(LABS.length,4);
 for(const l of LABS){assert.equal(checkUnderstanding(l.id,l.answer).correct,true);assert.equal(checkUnderstanding(l.id,(l.answer+1)%l.choices.length).correct,false);}
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.doesNotMatch(read("js/virtual-labs.js"),/firebase|fetch\(|localStorage|sessionStorage|innerHTML/);
 assert.match(read("virtual-labs.html"),/The circuit is virtual only/);
 assert.match(read("virtual-labs.html"),/js\/account-controls\.js/);
 assert.match(read("school-without-walls.html"),/href="virtual-labs.html"/);
});
