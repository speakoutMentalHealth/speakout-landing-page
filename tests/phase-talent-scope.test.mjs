import assert from "node:assert/strict";
import test from "node:test";
import {validateCompetitionScope,validateNationalAdvancement,validateFoundationSchool,validateNationalCategories} from "../workers/platform-api/src/talent-scope.js";

test("only junior and senior pathways permit national progression", () => {
  for (const pathway of ["junior","senior"]) assert.equal(validateNationalAdvancement(pathway),true);
  for (const pathway of ["foundation","adult","intermediate","tertiary","open-youth","constructor",null])
    assert.throws(() => validateNationalAdvancement(pathway),{status:403});
});

test("foundation and adult pathways remain separate", () => {
  assert.equal(validateCompetitionScope("foundation","school"),true);
  assert.equal(validateCompetitionScope("adult","independent"),true);
  assert.throws(() => validateCompetitionScope("foundation","independent"),{status:403});
  assert.throws(() => validateCompetitionScope("adult","school"),{status:403});
  assert.throws(() => validateCompetitionScope("junior","school"),{status:403});
});

test("foundation participation requires a matching nonempty school", () => {
  assert.equal(validateFoundationSchool("school-a","school-a"),true);
  for (const [a,b] of [["school-a","school-b"],["",""],[null,null],[" "," "]])
    assert.throws(() => validateFoundationSchool(a,b),{status:403});
});

test("national policy accepts secondary and tertiary roster labels only in their respective categories", () => {
  assert.equal(validateNationalCategories({junior:{classes:["JSS 1","SS3","SSS 2"]},senior:{classes:["ND 1","HND2","NCE 3","100 Level","Level 600"]}}),true);
  for (const [category,level] of [["junior","Primary 5"],["senior","JSS2"],["junior","100 Level"],["senior","unknown"],["junior",""]])
    assert.throws(() => validateNationalCategories({[category]:{classes:[level]}}),{status:400});
  for (const category of ["foundation","adult","intermediate","tertiary","open-youth"])
    assert.throws(() => validateNationalCategories({[category]:{classes:["JSS1"]}}),{status:403});
  assert.throws(() => validateNationalCategories({}),{status:400});
});
