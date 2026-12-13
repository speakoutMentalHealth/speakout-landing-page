import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
import {academyDestination,academyReturn,academySignIn} from "../js/academy-return.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("approved accounts can return only to explicit Academy destinations",()=>{
 const approved={status:"approved",role:"student"},pending={status:"pending",role:"student",approved:true};
 for(const raw of ["/speakhub.html","/my-learning.html","/pages/primary-learning-home.html","/course-player.html?id=abc&preview=1","/course-details.html?id=course-1","/course-viewer.html?id=legacy"]){
  const query="?academyReturn="+encodeURIComponent(raw);
  assert.equal(academyReturn(query,approved),raw.slice(1));assert.equal(academyReturn(query,pending),"");assert.equal(academyReturn(query,null),"");
  assert.ok(academySignIn(raw).startsWith("auth.html?academyReturn="));
 }
 for(const raw of ["https://evil.test","//evil.test","/admin-dashboard.html","/pages/../speakhub.html","/speakhub.html?next=evil","/course-player.html?id=a&id=b","/course-player.html?id=../a","/course-player.html?id=a&preview=2","/course-details.html?id=a&preview=1","/speakhub.html#test"]){assert.equal(academyDestination(raw),"",raw);}
});
test("public academy advertises member pathways without direct learning links",()=>{
 const html=read("pages/academy.html");
 for(const path of ["academy-subject-discovery.html","primary-learning-home.html","primary-learning-preview.html","academy-native-catalogue.html","../speakhub.html","../my-learning.html"])assert.ok(!html.includes('href="'+path+'"'),path);
 assert.match(html,/Register, complete approval and sign in/);assert.match(html,/academyReturn=%2Fspeakhub.html#join/);
});
test("legacy course viewer checks fresh canonical approval and published status before loading lessons",()=>{
 const html=read("course-viewer.html");
 assert.match(html,/getDocFromServer\(doc\(db,"users",user.uid\)\)/);
 assert.match(html,/if\(!isApprovedProfile\(profile\)\)/);
 assert.ok(html.indexOf("if(!isApprovedProfile(profile))")<html.lastIndexOf("await load(attempt,user.uid);"));
 assert.match(html,/if\(!hasPublicStatus\(course\)\)/);
 assert.match(html,/clearViewer\("Sign in again to continue."\)/);
 assert.match(read("js/auth.js"),/academyReturn\(location.search,profile\)/);
});
