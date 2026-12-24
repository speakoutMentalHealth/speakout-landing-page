import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./approval-state-browser.mjs", import.meta.url), "utf8");

test("approval acceptance allocates one identity at a time and validates the browser before proceeding", () => {
  const loop = source.indexOf("for (const definition of definitions)");
  const signup = source.indexOf("await signup(definition.label)", loop);
  const seed = source.indexOf("await seedProfile(user", signup);
  const probe = source.indexOf("await workerApprovalProbe(", seed);
  const capacityBlock = source.indexOf("if(apiResponse.status===429)", probe);
  const launch = source.indexOf("browser ??= await chromium.launch(", capacityBlock);
  const login = source.indexOf("await browserLogin(browser, testCase);", launch);
  const summary = source.indexOf("const summary =", login);
  assert.ok(loop >= 0 && signup > loop && seed > signup && probe > seed && capacityBlock > probe && launch > capacityBlock && login > launch && summary > login);
  assert.match(source.slice(capacityBlock, launch), /no automatic retry/);
  assert.doesNotMatch(source, /cases\.push\(testCase\)|for\s*\(const testCase of cases\)/);
  assert.match(source.slice(login, summary), /await browserLogin\(browser, testCase\);\s*\n\s*\}/);
});

test("approval acceptance keeps all eight cases, fresh browser contexts and cleanup on failure", () => {
  for (const role of ["student", "super-admin"]) for (const state of ["approved", "pending", "rejected", "suspended"]) {
    assert.ok(source.includes(`label: "${role}-${state}"`), `Missing ${role}-${state}`);
  }
  assert.match(source, /await browser\.newContext\(/);
  assert.match(source, /finally\s*\{\s*await context\.close\(\)/);
  assert.match(source, /finally\s*\{\s*if \(browser\) await browser\.close/);
  assert.match(source, /await runCleanup\(tasks, artifactsDir\)/);
  assert.match(source, /cleanupPaths\.push\(path\);\s*const created = await firestore/);
});
