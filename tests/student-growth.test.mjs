import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGrowthPlan } from "../js/student-growth-plans.js";
const read = path => readFileSync(new URL("../"+studentWorkspaceSource(path),import.meta.url),"utf8");
test("growth pathways are bounded, actionable and use a valid timeframe",()=>{
 for(const focus of ["skills","study","career","community","talent","reading"]) for(const period of [7,30]){
  const p=buildGrowthPlan(focus,period);
  assert.equal(p.steps.length,4);assert.equal(p.steps.at(-1).day,period);
  assert.ok(p.steps.every((step,i)=>step.text && step.day>0 && (!i || step.day>p.steps[i-1].day)));
  assert.ok(p.href.endsWith(".html"));
 }
 for(const [focus,period] of [["__proto__",7],["skills",90],[null,7]])assert.equal(buildGrowthPlan(focus,period),null);
});
test("growth workspace is discoverable and does not store or transmit personal information",()=>{
 assert.match(read("student-dashboard.html"),/href="pages\/student-growth\.html"/);
 assert.match(read("pages/student-advantage.html"),/href="student-growth\.html"/);
 const page=read("pages/student-growth.html");
 assert.match(page,/id="growth-form"/);assert.match(page,/id="growth-progress"/);
 for(const file of ["js/student-growth.js","js/student-growth-plans.js"]){
  assert.doesNotMatch(read(file),/localStorage|sessionStorage|fetch\(|setDoc\(|platformRequest/);
 }
});
