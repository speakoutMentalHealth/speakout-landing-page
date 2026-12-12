import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const html=readFileSync(new URL("../admin-progress.html",import.meta.url),"utf8");
const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
test("admin progress uses explicit bounded server pagination without collection listeners",()=>{
 assert.ok(script);
 assert.doesNotMatch(script,/onSnapshot|setInterval|startRealtime/);
 assert.match(script,/const PAGE_SIZE = 50/);
 assert.match(script,/orderBy\(documentId\(\)\),limit\(PAGE_SIZE\)/);
 assert.match(script,/startAfter\(cursor\)/);
 assert.match(script,/getDocsFromServer\(query\(collection\(db,"userProgress"\),\.\.\.clauses\)\)/);
 assert.match(script,/getCountFromServer\(collection\(db,name\)\)/);
 assert.match(script,/if\(busy \|\| !isCurrentActor\(\)/);
 assert.match(script,/requireAdmin\(user=>\{actorUid=user.uid;return loadReport\(true\);\}\)/);
 assert.match(script,/i\+=8/);
 assert.match(script,/!cache.has\(id\)/);
});
test("report explicitly labels partial analytics, search and exports",()=>{
 assert.match(html,/Activity, completion trends, search and CSV reflect only the progress records loaded below/);
 assert.match(html,/Load next 50 records/);
 assert.match(html,/Export loaded records/);
 assert.match(html,/Most Active Learners \(loaded\)/);
 assert.match(script,/speakout-progress-loaded-records.csv/);
});
