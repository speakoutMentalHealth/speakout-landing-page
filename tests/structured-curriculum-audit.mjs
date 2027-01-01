// Real repository content audit; coverage is NOT academic approval.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import * as model from "../js/community-curriculum-model.js";
import {curriculumCoverage} from "../js/structured-curriculum-manifest.js";
const classes=curriculumCoverage(model);
assert.equal(classes.length,15);assert.equal(new Set(classes.map(c=>c.gradeId)).size,15);
for(const c of classes){assert.equal(c.status,"review-required");assert(c.offeringVariants>0);for(const o of c.offerings){assert.equal(o.terms.length,3);assert(o.terms.every(t=>t.linkedWeeks>=0&&t.linkedWeeks<=10));}}
await mkdir("artifacts/release",{recursive:true});
await writeFile("artifacts/release/structured-curriculum-coverage.json",JSON.stringify({status:"review-required",classes},null,2));
console.log("STRUCTURED CURRICULUM COVERAGE (linked content, not academic approval):");
for(const c of classes)console.log(c.grade+": "+c.completeLinkedVariants+"/"+c.offeringVariants+" offering variants have all 30 linked weeks; review required.");
