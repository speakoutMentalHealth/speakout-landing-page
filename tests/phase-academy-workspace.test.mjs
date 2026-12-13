import test from "node:test";import assert from "node:assert/strict";import {readFileSync,existsSync} from "node:fs";
import {academyWorkspaceRoutes,academyWorkspaceTarget} from "../js/academy-workspace-policy.js";
import {academyReturn} from "../js/academy-return.js";
import {academyWorkspacePage} from "../workers/platform-api/src/academy-workspace-access.js";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8");
const pages=Object.fromEntries(academyWorkspaceRoutes.map(p=>[p,read("workers/platform-api/private/academy-pages/"+p.split("/").pop())]));
const data=JSON.parse(read("workers/platform-api/private/academy-native-lessons.json"));
test("all native Academy workspace paths host only an approval gateway",()=>{
 for(const p of academyWorkspaceRoutes){assert.match(read(p.slice(1)),/data-academy-access="workspace"/);assert.doesNotMatch(read(p.slice(1)),/academy-native-data|academyDraftPractice/);}
 assert.equal(existsSync(new URL("data/academy-native-lessons.json",root)),false);
 assert.ok(JSON.parse(read("firebase.json")).hosting.ignore.includes("workers/**"));
 assert.match(read("_config.yml"),/^  - workers$/m);
});
test("approved Academy HTML delivery embeds safely escaped lesson data and fails closed",async()=>{
 const path="/pages/academy-native-lessons.html";
 for(const profile of [null,{status:"pending",approved:true},{status:"rejected"},{status:"suspended"}]){const r=academyWorkspacePage({profile},{path},pages,data);assert.equal(r.status,403);assert.equal((await r.json()).html,undefined);}
 const profile={status:"approved",role:"student"};
 const r=academyWorkspacePage({profile},{path},pages,data);assert.equal(r.status,200);assert.match(r.headers.get("cache-control"),/no-store/);
 const body=await r.json();const match=body.html.match(/<script type="application\/json" id="academy-native-data">([\s\S]*?)<\/script>/);assert.ok(match);assert.deepEqual(JSON.parse(match[1]),data);
 const injection={lessons:[{title:"</script><script>alert(1)</script>"}]};const safe=await academyWorkspacePage({profile},{path},pages,injection).json();assert.ok(!safe.html.includes(injection.lessons[0].title));assert.deepEqual(JSON.parse(safe.html.match(/<script type="application\/json" id="academy-native-data">([\s\S]*?)<\/script>/)[1]),injection);
 assert.equal(academyWorkspacePage({profile},{path:"/admin-dashboard.html"},pages,data).status,404);
 assert.equal(academyWorkspacePage({profile},{path},pages,null).status,503);
});
test("native deep links preserve only their expected parameters",()=>{
 const approved={status:"approved"};
 const path="/pages/academy-native-lessons.html?lesson=p4-basic-science-hygiene";
 assert.equal(academyWorkspaceTarget(path),path);assert.equal(academyReturn("?academyReturn="+encodeURIComponent(path),approved),path.slice(1));
 for(const raw of ["//evil.test","/pages/academy-native-lessons.html?next=evil","/pages/academy-native-lessons.html?lesson=a&lesson=b","/pages/academy-native-lessons.html?lesson=%3Cscript%3E"]){assert.equal(academyWorkspaceTarget(raw),"");assert.equal(academyReturn("?academyReturn="+encodeURIComponent(raw),approved),"");}
});
