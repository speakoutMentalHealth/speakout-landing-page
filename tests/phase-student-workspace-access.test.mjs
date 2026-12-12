import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
import {studentWorkspaceRoutes,canEnterStudentWorkspace,studentReturn} from "../js/student-workspace-policy.js";
import {studentWorkspacePage} from "../workers/platform-api/src/student-workspace-access.js";
import {studentWorkspaceSource} from "./student-workspace-source.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("public static routes contain no private workspace, and templates are not included in either hosting build",()=>{
 assert.equal(studentWorkspaceRoutes.length,46);
 for(const route of studentWorkspaceRoutes){
  const path=route.slice(1),shell=read(path),privateHtml=read(studentWorkspaceSource(path));
  assert.match(shell,/data-student-access="workspace"/);assert.doesNotMatch(shell,/sa-dock|data-lesson-complete|opportunity-list/);
  assert.match(privateHtml,/sa-experience/);assert.notEqual(shell,privateHtml);
 }
 assert.ok(JSON.parse(read("firebase.json")).hosting.ignore.includes("workers/**"));
 assert.match(read("_config.yml"),/^  - workers$/m);
 assert.match(read("index.html"),/pages\/student-advantage-intro\.html/);
 assert.doesNotMatch(read("pages/student-reading-collections.html"),/data-student-access="workspace"/);
});
test("only canonical approved student or authorized administrator may obtain an allowlisted private page",async()=>{
 const route="/pages/student-advantage.html",pages={[route]:"<!doctype html><p>fixture</p>"};
 for(const profile of [null,{role:"student",status:"pending",approved:true},{role:"student",status:"suspended"},{role:"student",status:"rejected"},{role:"parent",status:"approved"},{role:"teacher",status:"approved"}]){
  assert.equal(canEnterStudentWorkspace(profile),false);
  const response=studentWorkspacePage({profile},{path:route},pages);assert.equal(response.status,403);assert.equal((await response.json()).html,undefined);
 }
 for(const role of ["student","admin","super_admin"]){
  const profile={role,status:"approved"};const response=studentWorkspacePage({profile},{path:route},pages);
  assert.equal(response.status,200);assert.match(response.headers.get("cache-control"),/no-store/);assert.equal((await response.json()).html,pages[route]);
  for(const path of ["//example.org","/pages/../admin-dashboard.html","/pages/student-advantage.html?x=1","/pages/student-reading-collections.html"]){
   assert.equal(studentWorkspacePage({profile},{path},pages).status,404);
   assert.equal(studentReturn("?studentReturn="+encodeURIComponent(path),profile),"");
  }
  assert.equal(studentReturn("?studentReturn="+encodeURIComponent(route),profile),route);
 }
 assert.equal(studentReturn("?studentReturn="+encodeURIComponent(route),{role:"student",status:"pending"}),"");
});
