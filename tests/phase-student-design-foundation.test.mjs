import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("student shell CSS imports one scoped visual foundation",()=>{
 for(const p of ["student-experience","student-dashboard-experience","student-library-experience"]){const s=read("css/pages/"+p+".css");assert.match(s,/^@import url\("\.\/student-design-foundation\.css"\);/);assert.match(s,/var\(--so-radius/);}
 const tokens=read("css/pages/student-design-foundation.css");assert.match(tokens,/:where\(\.student-native-dashboard,\.sa-experience,\.student-library-experience/);assert.match(tokens,/data-learner-appearance="dark"/);assert.match(tokens,/prefers-reduced-transparency:reduce/);assert.match(tokens,/--so-tap:44px/);
 assert.match(read("css/student-volunteering.css"),/var\(--so-radius-card\)/);
});
test("location and page current states share the same active dock appearance",()=>{
 const s=read("css/pages/student-experience.css");assert.match(s,/\[aria-current=page\],\[aria-current=location\]/);assert.match(s,/background:var\(--so-accent-soft\);color:var\(--so-accent-ink\)/);
});
test("existing personalized dashboard action and event destinations remain available",()=>{
 const s=read("student-dashboard.html");for(const id of ["student-next-title","student-next-description","student-next-link","student-explore"])assert.equal(s.split('id="'+id+'"').length-1,1,id);
 assert.match(s,/href="student-volunteering.html"/);assert.match(s,/href="student-library.html"/);
});
