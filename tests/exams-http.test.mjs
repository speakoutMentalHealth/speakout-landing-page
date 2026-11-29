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
