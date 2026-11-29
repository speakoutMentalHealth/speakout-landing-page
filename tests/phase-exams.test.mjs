import assert from "node:assert/strict";
import test from "node:test";
import {base,examId,root,examPath,examScenario,memoryStore,correctResponses,digest,people} from "./exams-fixture.mjs";

test("bank and exam creation are idempotent, approval is independent and school scope comes from the profile", async () => {
  const f = await examScenario(memoryStore());
  await f.run("teacher","import-bank",f.bank);
  await f.run("teacher","create",f.draft);
  assert.equal((await f.list(root + "/audit")).documents.length,2);
  await assert.rejects(f.run("teacher","import-bank",{...f.bank,title:"Different bank"}),{status:409});
  await assert.rejects(f.run("teacher","import-bank",{bankId:"bad",title:"Bad",questions:[
    {type:"multiple",question:"Invalid key",options:["A","B"],correct:[1,1]}
  ]}),{status:400});
  await f.run("schoolAdmin","create",{...f.draft,examId:"self"});
  await assert.rejects(f.run("schoolAdmin","approve",{examId:"self"}),{status:409});
  await assert.rejects(f.run("teacher","approve"),{status:403});
  await assert.rejects(f.run("outsider","approve",{schoolId:"school-a"}),{status:404});
  assert.deepEqual((await f.run("student","list")).exams,[]);
  const {key} = await f.run("schoolAdmin","approve");
  assert.equal((await f.get(examPath + "/private/key")).digest,await digest("exams:school-a:exam-a:" + key));
  assert.ok(!JSON.stringify(await f.run("student","list")).includes(key));
  assert.ok(!JSON.stringify(await f.run("teacher","banks")).includes("Which answer is even"));
  await assert.rejects(f.run("student","start",{key}),{status:409});
  const replacement = (await f.run("schoolAdmin","rotate-key")).key;
  f.advance(base + 1000);
  await assert.rejects(f.run("student","start",{key}),{status:403});
  await assert.rejects(f.run("wrongClass","start",{key:replacement}),{status:403});
  await assert.rejects(f.run("student","start",{key:replacement,examId:"../other"}),{status:400});
  const view = await f.run("student","start",{key:replacement});
  assert.match(JSON.stringify(view),/Which answer is even/);
  assert.ok(!JSON.stringify(view).includes('"correct"'));
  assert.deepEqual((await f.run("student","start")).questions,view.questions);
  await f.set("users/student",{...people.student,actualRole:"super_admin"});
  await assert.rejects(f.run("student","monitor",{schoolId:"school-a"}),{status:403});
  await f.set("users/student",{...people.student,status:"suspended"});
  await assert.rejects(f.run("student","resume"),{status:403});
});

test("reconnection restores saved revision, ignores stale clients, and reconciles duplicate submits", async () => {
  const f = await examScenario(memoryStore());
  const {key} = await f.run("schoolAdmin","approve");
  f.advance(base + 1000);
  const attempt = await f.run("student","start",{key});
  const payload = {revision:0,operationId:"save-1",answers:correctResponses(attempt.questions)};
  const saved = await f.run("student","save",payload);
  assert.equal(saved.revision,1);
  assert.deepEqual(await f.run("student","save",payload),saved);
  assert.deepEqual(await f.run("student","resume"),saved);
  await assert.rejects(f.run("student","save",{...payload,operationId:"stale"}),{status:409});
  const results = await Promise.all(Array.from({length:3},() =>
    f.run("student","submit",{revision:1,answers:payload.answers})));
  assert.deepEqual(results[0],results[1]);
  assert.deepEqual(results[1],results[2]);
  assert.equal(results[0].status,"submitted");
  assert.equal(results[0].result,null);
  assert.equal(results[0].questions,undefined);
  const audit = await f.list(root + "/audit");
  assert.equal(audit.documents.filter(row => row.event === "exam_submitted").length,1);
  assert.equal((await f.get(examPath + "/attempts/student")).objective,6);
});

test("expired attempts grade only confirmed answers and block early or unapproved release", async () => {
  const f = await examScenario(memoryStore());
  const {key} = await f.run("schoolAdmin","approve");
  f.advance(base+1000);
  const attempt = await f.run("student","start",{key});
  assert.equal(attempt.deadline,base+121000);
  await assert.rejects(f.run("teacher","collect",{studentId:"student"}),{status:409});
  f.advance(attempt.deadline);
  const expired = await f.run("student","submit",{revision:0,answers:correctResponses(attempt.questions)});
  assert.equal(expired.status,"submitted");
  assert.equal((await f.get(examPath + "/attempts/student")).objective,0);
  await assert.rejects(f.run("teacher","theory",{studentId:"student"}),{status:409});
  f.advance(base+181000);
  const theory = await f.run("teacher","theory",{studentId:"student"});
  assert.equal(theory.theory[0].answer,"");
  await assert.rejects(f.run("teacher","grade",{studentId:"student",marks:{[theory.theory[0].position]:5}}),{status:400});
  await f.run("teacher","grade",{studentId:"student",marks:{[theory.theory[0].position]:3}});
  await assert.rejects(f.run("schoolAdmin","release-result",{studentId:"student"}),{status:409});
  await assert.rejects(f.run("student","result"),{status:404});
  assert.deepEqual((await f.run("student","report-card")).results,[]);
  await f.run("schoolAdmin","approve-result",{studentId:"student"});
  await f.run("schoolAdmin","release-result",{studentId:"student"});
  assert.equal((await f.run("student","result")).result.score,3);
  assert.equal((await f.run("student","report-card")).results[0].score,3);
  await f.run("student","save-notice-settings",{schedule:false,results:true});
  assert.deepEqual((await f.run("student","report-card")).settings,{schedule:false,results:true});
  await assert.rejects(f.run("alternate","result",{studentId:"student"}),{status:404});
  await assert.rejects(f.run("parent","result",{studentId:"student"}),{status:403});
  const parentLink = "parentStudentLinks/" + await digest("parent:student");
  await f.set(parentLink,{parentId:"parent",studentId:"student",status:"approved"});
  assert.equal((await f.run("parent","result",{studentId:"student"})).result.score,3);
  assert.equal((await f.run("parent","report-card",{studentId:"student"})).results[0].score,3);
  assert.deepEqual((await f.run("central","monitor",{schoolId:"school-a"})).attempts,[]);
  await f.set(parentLink,{parentId:"parent",studentId:"student",status:"rejected"});
  await assert.rejects(f.run("parent","report-card",{studentId:"student"}),{status:403});
  await assert.rejects(f.run("parent","result",{studentId:"student"}),{status:403});
});
