import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("institutional and volunteer pages share the student foundation without replacing account controls",()=>{for(const p of ["teacher-dashboard.html","parent-dashboard.html","school-dashboard.html","volunteer-dashboard.html","school-students.html","school-parents.html","school-teachers.html","school-users.html"]){const html=read(p);assert.match(html,/<body[^>]*so-role-workspace/,p);assert.match(html,/css\/pages\/institutional-experience.css/,p);assert.match(html,/js\/account-controls.js/,p);}assert.match(read("css/pages/institutional-experience.css"),/@import url\("\.\/student-design-foundation\.css"\)/);});
test("dashboard task shortcuts, labelled profile fields and honest metrics",()=>{for(const p of ["teacher-dashboard.html","parent-dashboard.html"]){const html=read(p);assert.ok(html.indexOf('class="so-role-shortcuts"')<html.indexOf('id="role-profile"'));for(const id of ["firstName","lastName","phone","country","state","city","occupation","bio"])assert.match(html,new RegExp('for="'+id+'"'));assert.doesNotMatch(html,/<strong id="[^"]*(?:Count|CountBox|ChildrenBox|CourseStartedBox|CourseCompletedBox)">0<\/strong>/);}for(const p of ["js/learner/teacher-dashboard.js","js/learner/parent-dashboard.js"])assert.match(read(p),/Some dashboard records are unavailable/);});
test("school overview request is shared per load, preserving both authorized readers",()=>{const html=read("school-dashboard.html");assert.equal((html.match(/roleApi\.overview\(\)/g)||[]).length,1);assert.match(html,/loadLearningActivity\(overviewPromise\)/);assert.match(html,/loadCertificates\(overviewPromise\)/);assert.match(html,/Some school records are unavailable/);});
test("volunteer gate, profile and onboarding controls remain present",()=>{const html=read("volunteer-dashboard.html");assert.match(html,/volunteer-auth-pending so-role-workspace/);for(const id of ["intakeForm","journeyAction","notificationList","credentialCard","assignmentCard"])assert.match(html,new RegExp('id="'+id+'"'));assert.match(html,/js\/volunteer-onboarding.js/);});

test("dashboard reads follow the existing role-scoped ownership rules",()=>{
 const teacher=read("js/learner/teacher-dashboard.js"),parent=read("js/learner/parent-dashboard.js"),school=read("school-dashboard.html");
 assert.match(teacher,/collection\(db,"certificates"\),where\("userId","==",currentUser.uid\)/);
 assert.match(teacher,/const overview=await roleApi.overview\(\)/);
 assert.doesNotMatch(teacher,/collection\(\s*db,\s*"users"\s*\)/);
 for(const controller of [teacher,parent])assert.match(controller,/collection\(db,"workshops"\),where\("schoolId","==",profile.schoolId\)/);
 assert.match(school,/collection\(db,"workshops"\),where\("schoolId","==",currentSchool.id\)/);
 assert.match(school,/collection\(db,"users"\),where\("schoolId","==",currentSchool.id\)/);
});
