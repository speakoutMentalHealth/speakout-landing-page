import {communityEntry} from "../js/community-entry-policy.js";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("tertiary study programmes match the native curriculum and provide original practice",()=>{
  const html=read("campus-tertiary.html");
  const src=read("apps/community-mobile/src/professional-programmes.ts");
  const programmes=JSON.parse(src.slice(src.indexOf("[",src.indexOf("export const")),src.lastIndexOf("]")+1));
  const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  assert.equal(programmes.length,6);
  assert.equal(new Set(programmes.map(p=>p.slug)).size,6);
  for(const p of programmes){
    assert.ok(html.includes('id="programme-'+p.slug+'"'));
    assert.ok(html.includes(escape(p.title)));
    assert.equal(p.lessons.length,3);
    for(const l of p.lessons){
      assert.equal(l.length,5);
      for(const text of l){assert.ok(text.length>10);assert.ok(html.includes(escape(text)));}
    }
    assert.ok(html.includes(escape(p.project)));
  }
  assert.equal((html.match(/class="programme-lesson"/g)||[]).length,18);
  assert.equal((html.match(/class="programme-answer"/g)||[]).length,18);
  assert.equal((html.match(/class="programme-project"/g)||[]).length,6);
  assert.match(html,/not accredited courses or examination results/);
  assert.match(html,/not clinical training/);
  assert.match(html,/Do not include real patient or student information/);
  for(const slug of ['service-administration','career-placement'])assert.ok(programmes.find(p=>p.slug===slug));
  assert.match(read("community-skills.html"),/href="auth\.html\?communityEntry=tertiary-programmes#login"/);
  assert.equal(communityEntry("tertiary-programmes").path,"campus-tertiary.html#programmes");
  assert.match(read("apps/community-mobile/src/LearningActivities.tsx"),/PROFESSIONAL_PROGRAMMES/);
});
test("commercial onboarding uses the established registration and preserves review gates",()=>{
  const auth=read("auth.html");
  const partner=read("community-school-partners.html");
  assert.match(auth,/<option>School Management System<\/option>/);
  assert.match(auth,/<option>School Management and Learning Campus<\/option>/);
  assert.match(auth,/commercial terms separately before any paid agreement/);
  assert.match(auth,/institution-specific quotation/);
  assert.match(partner,/Both models are priced by institution-specific quotation, not a fixed public tariff/);
  assert.match(auth,/Do not include student records/);
  assert.match(partner,/href="school-register.html"/);
  assert.match(partner,/No payment is collected through this application/);
  assert.match(partner,/Production exam delivery remains disabled/);
  assert.match(read("js/auth.js"),/interestArea:value\("regInterestArea"\)/);
  assert.match(read("workers/platform-api/src/index.js"),/async function sendSchoolAdminInvite\(env, school, activationUrl\) \{\s*\/\/[^\n]+\n\s*if \(env\.FIREBASE_PROJECT_ID === "speakout-portal-staging"\) return false/);
});

