import assert from "node:assert/strict";
import test from "node:test";
import worker from "../workers/platform-api/src/index.js";

test("exam HTTP paths default to disabled and carry private cache policy", async () => {
  const send = env => worker.fetch(new Request("https://worker.example.test/v1/exams/list",{
    method:"POST",headers:{"Content-Type":"application/json"},body:"{}"
  }),env);
  const disabled = await send({});
  assert.equal(disabled.status,503);
  assert.equal(disabled.headers.get("cache-control"),"private, no-store");
  const unauthenticated = await send({SPEAKOUT_EXAMS_ENABLED:"true"});
  assert.equal(unauthenticated.status,401);
  assert.equal(unauthenticated.headers.get("cache-control"),"private, no-store");
});

test("disabled delivery still authenticates Talent setup and blocks learner routes",async () => {
  const send = action => worker.fetch(new Request("https://worker.example.test/v1/talent/" + action,{
    method:"POST",headers:{"Content-Type":"application/json"},body:"{}"
  }),{});
  const setup = await send("registered-schools");
  assert.equal(setup.status,401);
  assert.equal(setup.headers.get("cache-control"),"private, no-store");
  for (const action of ["my-programmes","admit","advance","passport"]) {
    assert.equal((await send(action)).status,503);
  }
});

test("student affiliation requires Firebase authentication and disables response caching", async () => {
  for (const action of ["", "/list", "/review"]) {
    const response = await worker.fetch(new Request("https://worker.example.test/v1/onboarding/student-affiliation" + action, {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({schoolCode:"KEFFI-01",registrationNumber:"MAT2026"})
    }), {});
    assert.equal(response.status,401);
    assert.equal(response.headers.get("cache-control"),"private, no-store");
  }
});


test("public assessment availability reports only delivery switches, without granting access", async () => {
  const send = env => worker.fetch(new Request("https://worker.example.test/v1/public/assessment-availability"),env);
  for (const [env, expected] of [
    [{},{examsEnabled:false,talentEnabled:false}],
    [{SPEAKOUT_TALENT_ENABLED:"true"},{examsEnabled:false,talentEnabled:false}],
    [{SPEAKOUT_EXAMS_ENABLED:"true",SPEAKOUT_TALENT_ENABLED:"true"},{examsEnabled:true,talentEnabled:true}]
  ]) {
    const response = await send(env);
    assert.equal(response.status,200);
    assert.equal(response.headers.get("cache-control"),"private, no-store");
    assert.deepEqual(await response.json(),expected);
  }
});


test("student workspace guest requests fail closed with private no-store and no template data",async()=>{
 const response=await worker.fetch(new Request("https://worker.example.test/v1/student-workspace/page",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({path:"/pages/student-advantage.html"})}),{});
 assert.equal(response.status,401);assert.equal(response.headers.get("cache-control"),"private, no-store");assert.equal((await response.json()).html,undefined);
});
