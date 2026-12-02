import assert from "node:assert/strict";
import test from "node:test";
import {validateCompetitionScope,validateNationalAdvancement,validateFoundationSchool} from "../workers/platform-api/src/talent-scope.js";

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
