import test from "node:test";
import assert from "node:assert/strict";
import {buildPlan,renderOfflinePack,LEVELS,SUBJECTS} from "../js/offline-teacher-pack.js";
const input={level:"Primary 3",subject:"Mathematics / Numeracy",minutes:"40",topic:"Fractions",objective:"Recognise halves and quarters",materials:"Paper",reference:"Teacher to verify",language:"English"};
test("covers nursery through senior secondary without claiming curriculum alignment",()=>{
 assert.equal(LEVELS.length,13);
 for(const level of LEVELS)for(const subject of SUBJECTS)assert.equal(buildPlan({...input,level,subject}).days.length,5);
});
test("allocates every minute in supported sessions",()=>{
 for(const minutes of [20,30,40,60]){
  const p=buildPlan({...input,minutes});
  assert.equal(p.stages.reduce((sum,[,n])=>sum+n,0),minutes);
  assert.ok(p.stages.every(([,n])=>n>0));
 }
});
test("rejects unsupported or missing fields and oversized inputs",()=>{
 for(const patch of [{level:"Invalid"},{subject:"Invalid"},{minutes:0},{minutes:Infinity},{topic:" "},{objective:""},{reference:"a".repeat(181)},{topic:"x".repeat(121)}]){
  assert.throws(()=>buildPlan({...input,...patch}));
 }
});
test("offline output is deterministic, self-contained and escapes teacher input",()=>{
 const p=buildPlan({...input,topic:'<script>alert("x")</script>',materials:'<img src=x onerror=alert(1)>'});
 const html=renderOfflinePack(p);
 assert.equal(html,renderOfflinePack(p));
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
 assert.doesNotMatch(html,/<script\b|<img\b|<link\b|<iframe\b|https?:\/\//i);
 assert.match(html,/Day 5/);
 assert.match(html,/Not a certified curriculum resource/);
});
test("does not claim translation or AI-generated content",()=>{
 const html=renderOfflinePack(buildPlan({...input,language:"Hausa"}));
 assert.match(html,/Language:<\/strong> Hausa/);
 assert.match(html,/Teacher-authored planning draft/);
});
