import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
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
