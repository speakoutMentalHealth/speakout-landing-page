import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const read=path=>readFileSync(new URL("../"+studentWorkspaceSource(path),import.meta.url),"utf8");

test("student home, profile and activity are independent authenticated pages",()=>{
 const home=read("student-dashboard.html"),profile=read("student-profile.html"),activity=read("student-activity.html");
 assert.match(home,/id="student-explore"/);
 assert.doesNotMatch(home,/id="profileForm"|id="progressList"/);
 assert.match(profile,/id="profileForm"/);
 assert.match(profile,/id="schoolAffiliationForm"/);
 assert.doesNotMatch(profile,/id="progressList"/);
 assert.match(activity,/id="progressList"/);
 assert.match(activity,/id="certificateList"/);
 assert.doesNotMatch(activity,/id="profileForm"/);
 for(const [page,route] of [[home,"student-dashboard.html"],[profile,"student-profile.html"],[activity,"student-activity.html"]]){
   assert.match(page,/js\/learner\/student-dashboard\.js/);
   assert.match(page,/js\/account-controls\.js/);
   assert.ok(page.includes('href="'+route+'" aria-current="page"'));
   const ids=[...page.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
   assert.equal(ids.length,new Set(ids).size,route+" duplicate ids");
 }
 const module=read("js/learner/student-dashboard.js");
 assert.match(module,/requireRoles\(\s*\["student"\]/);
 assert.match(module,/if\(certificateList && certificateCount\) tasks\.push\(loadCertificates\(\)\)/);
 assert.match(module,/if\(pendingParentCount\) tasks\.push\(loadParentRequests\(\)\)/);
 assert.match(module,/profileForm\?\.addEventListener/);
});

test("student public home and dedicated destinations only load their relevant module",()=>{
 const home=read("pages/student-advantage.html"),discover=read("pages/student-opportunities.html"),support=read("pages/student-support.html");
 assert.doesNotMatch(home,/id="opportunity-list"|data-plan=|student-opportunity-hub\.js|student-survival-centre\.js/);
 assert.match(discover,/id="opportunity-list"/);
 assert.match(discover,/student-opportunity-hub\.js/);
 assert.doesNotMatch(discover,/data-plan=|student-survival-centre\.js/);
 assert.doesNotMatch(support,/data-plan=|student-survival-centre\.js/);
 for(const topic of ["money","study","career","wellbeing"]){
   const path="student-support-"+topic+".html";
   assert.ok(support.includes('href="'+path+'"'),path);
   const page=read("pages/"+path);
   assert.equal([...page.matchAll(/data-plan="/g)].length,1,path);
   assert.ok(page.includes('data-plan="'+topic+'"'),path);
   assert.match(page,/student-survival-centre\.js/);
   assert.match(page,/href="student-support.html"/);
   assert.match(page,/data-copy/);
   assert.match(page,/name="date"/);
 }

 assert.doesNotMatch(support,/id="opportunity-list"|student-opportunity-hub\.js/);
});
