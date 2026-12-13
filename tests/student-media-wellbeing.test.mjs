import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+studentWorkspaceSource(path),import.meta.url),"utf8");
test("Student media pathways use existing approved age-filtered collection",()=>{
 const media=read("pages/student-media.html");
 for(const age of ["0-2","3-5","6-9","10-12","13-17"])assert.ok(media.includes('href="../kiddies-tv.html?age='+age+'"'));
 const script=read("js/kiddies-tv-managed-20261101.js");
 assert.match(script,/requestedAge==='0-2'\|\|validAges\.includes\(requestedAge\)/);
 assert.match(script,/!approved\(video\)\|\|!filtered\(\)\.includes\(video\)/);
 assert.match(script,/age\.addEventListener\('change',\(\)=>\{if\(!player\.hidden\)close\(\);draw\(\);\}\)/);
});
test("Student wellbeing guidance does not bypass verified adult AI approval",()=>{
 const page=read("pages/student-wellbeing.html");
 assert.match(page,/href="https:\/\/mindcheck\.speakoutmentalhealth\.org\/" rel="noreferrer"/);
 assert.match(page,/verified adult approval and consent/);
 assert.doesNotMatch(page,/<(?:form|iframe)\b|\/v1\/mindcheck\/token/);
 for(const path of ["student-dashboard.html","pages/student-advantage.html","pages/student-support-study.html","pages/student-support-wellbeing.html"])assert.match(read(path),/student-wellbeing\.html/);
});

test("Student-facing guidance reflects adult-only MindCheck and private forum eligibility",()=>{
 const page=read("pages/student-wellbeing.html");
 assert.match(page,/MindCheck — adults 18\+ only/);
 assert.match(page,/including its non-AI tools/);
 assert.match(page,/If you are under 18, use the student support resources above instead of MindCheck/);
 assert.match(page,/self-declaration, not verified identity/);
 assert.match(page,/mindcheck\.speakoutmentalhealth\.org\/privacy\.html/);
 const home=read("pages/student-advantage.html");
 assert.match(home,/Community \(18\+\)/);
 assert.match(home,/Private pilot for approved adults/);
 assert.match(home,/Student support · MindCheck 18\+/);
 const study=read("pages/student-support-study.html");
 assert.match(study,/For students aged 18 and over, MindCheck/);
 assert.match(study,/Younger students can use this page/);
 assert.doesNotMatch(study,/If you want, open MindCheck/);
});
