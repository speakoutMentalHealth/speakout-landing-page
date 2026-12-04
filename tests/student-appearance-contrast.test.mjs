import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("learner and academic shells share one appearance preference",()=>{
  const shared=read("js/learner-appearance.js");
  assert.match(shared,/speakout-learner-appearance/);
  assert.match(shared,/\.talent-page,\.sa-experience,\.sa-native/);
  assert.match(shared,/localStorage\.setItem/);
  assert.match(shared,/addEventListener\("storage"/);
  assert.match(read("js/learner-shell.js"),/import\("\.\/learner-appearance\.js"\)/);
  assert.match(read("js/account-controls.js"),/enhanceAppearance\(\)/);
});
test("course cards use paired foreground and background and do not mislabel unknown classification",()=>{
  assert.match(read("css/pages/my-learning.css"),/learning-card h3[^\n]*color:var\(--lp-ink/);
  assert.match(read("js/learner/my-learning.js"),/contentTrack\(item\) === "unclassified" \? ""/);
});
test("academic pages pair surfaces and offer practice when delivery is disabled",()=>{
  assert.match(read("css/pages/talent.css"),/talent-hero \.talent-journey-link:visited/);
  assert.match(read("css/pages/talent.css"),/background:#111b2b;color:#edf4ff;border-color:#8099b6/);
  for (const file of ["js/talent.js","js/exams.js"]) assert.match(read(file),/Official school assessments are not active/);
});
