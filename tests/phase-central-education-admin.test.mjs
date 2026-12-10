import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const html=readFileSync(new URL("../admin-dashboard.html",import.meta.url),"utf8");
test("central education workspace links existing routes and remains hidden until approved admin verification",()=>{
 const section=html.match(/<section id="education-workspace"[\s\S]*?<\/section>/)?.[0];
 assert.ok(section);
 assert.match(section,/<section[^>]* hidden>/);
 for(const match of section.matchAll(/href="([^"]+)"/g)) assert.ok(existsSync(new URL("../"+match[1],import.meta.url)),match[1]);
 assert.match(html,/profile\?\.status === "approved" && \["admin","super_admin"\]\.includes\(profile\.role\) && !profile\.supportMode/);
 assert.match(section,/Playground is not activated/);
 assert.match(section,/Integration required/);
});
test("dashboard counts use server aggregates, not collection downloads",()=>{
 assert.match(html,/getCountFromServer\(collection\(db, name\)\)/);
 assert.equal((html.match(/const snap = await getCountFromServer\(/g)||[]).length,3);
 assert.equal((html.match(/return snap\.data\(\)\.count;/g)||[]).length,3);
 assert.doesNotMatch(html,/getDocs\(collection\(db,/);
 assert.match(html,/const PREVIEW_LIMIT = 8;/);
 assert.equal((html.match(/limit\(PREVIEW_LIMIT\)/g)||[]).length,6);
 assert.match(html,/not the complete queue or most recent records/);
});
