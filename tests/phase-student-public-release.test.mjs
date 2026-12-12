import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isOpenOpportunity,nextOpportunityExpiry} from "../js/student-opportunity-expiry.js";
const read=p=>readFileSync(new URL("../"+studentWorkspaceSource(p),import.meta.url),"utf8");
test("open listings fail closed on malformed deadlines and expire at the exact cutoff",()=>{
 const rows=[{deadlineAt:100},{deadlineAt:200},{deadlineAt:"300"},{},null];
 assert.deepEqual(rows.filter(row=>isOpenOpportunity(row,100)),[{deadlineAt:200}]);
 assert.equal(nextOpportunityExpiry(rows,100),100);
 assert.equal(nextOpportunityExpiry(rows,200),null);
 assert.equal(nextOpportunityExpiry([{deadlineAt:4000000000}],0),2147483647);
 assert.equal(nextOpportunityExpiry([{deadlineAt:101}],100),1);
 const hub=read("js/student-opportunity-hub.js");
 assert.match(hub,/clearTimeout\(expiryTimer\)/);assert.match(hub,/scheduleExpiry\(\)/);assert.match(hub,/visibilitychange/);assert.match(hub,/pageshow/);
 assert.match(read("pages/student-opportunities.html"),/id="opportunities-title"/);
});
test("public release suite uses pinned checkout and no credentials or private data",()=>{
 const workflow=read(".github/workflows/student-public-release.yml"),script=read("tests/student-public-release-browser.mjs");
 assert.match(workflow,/workflow_run/);assert.match(workflow,/head_sha/);assert.match(workflow,/persist-credentials: false/);
 assert.doesNotMatch(workflow,/secrets\./);
 assert.match(script,/actual\.equals\(expected\)/);assert.match(script,/\["GET","HEAD"\]/);assert.match(script,/activePublished/);
 assert.match(script,/providerReverification:false/);
});
