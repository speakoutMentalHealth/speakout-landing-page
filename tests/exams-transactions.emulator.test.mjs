import assert from "node:assert/strict";
import test from "node:test";
import {createRequire} from "node:module";
import {base,root,examPath,examScenario,correctResponses} from "./exams-fixture.mjs";

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Firestore emulator is required.");
const require = createRequire(new URL("../functions/package.json",import.meta.url));
const {initializeApp,deleteApp} = require("firebase-admin/app");
const {getFirestore} = require("firebase-admin/firestore");

test("Firestore transactions commit one final exam submission under concurrent retries",async () => {
  const app = initializeApp({projectId:"demo-speakout-rules"},"exam-synthetic-only");
  const db = getFirestore(app);
  const get = async path => (await db.doc(path).get()).data() ?? null;
  const set = (path,value) => db.doc(path).set(value);
  const list = async path => ({documents:(await db.collection(path).get()).docs.map(row => ({...row.data(),id:row.id}))});
  const transaction = work => db.runTransaction(tx => work({
    get:async path => (await tx.get(db.doc(path))).data() ?? null,
    set:(path,row) => tx.set(db.doc(path),row),
    patch:(path,row) => tx.update(db.doc(path),row)
  }));
  try {
    const f = await examScenario({get,set,list,transaction});
    await f.run("teacher","import-bank",f.bank);
    const {key} = await f.run("schoolAdmin","approve");
    f.advance(base+1000);
    const starts = await Promise.all(Array.from({length:3},() => f.run("student","start",{key})));
    assert.deepEqual(starts[0].questions,starts[2].questions);
    const body = {revision:0,answers:correctResponses(starts[0].questions)};
    const receipts = await Promise.all(Array.from({length:4},() => f.run("student","submit",body)));
    assert.ok(receipts.every(receipt => receipt.status === "submitted" && receipt.revision === 1));
    assert.equal((await get(examPath + "/attempts/student")).objective,6);
    assert.equal((await list(root + "/audit")).documents.filter(row => row.event === "exam_started").length,1);
    assert.equal((await list(root + "/audit")).documents.filter(row => row.event === "exam_submitted").length,1);
    f.advance(base+181000);
    const {theory}=await f.run("teacher","theory",{studentId:"student"});
    await f.run("teacher","grade",{studentId:"student",marks:{[theory[0].position]:3}});
    await f.run("schoolAdmin","approve-result",{studentId:"student"});
    assert.deepEqual((await f.run("student","report-card")).results,[]);
    await Promise.all([1,2].map(()=>f.run("schoolAdmin","release-result",{studentId:"student"})));
    const fresh=initializeApp({projectId:"demo-speakout-rules"},"exam-snapshot-reader");
    try {
      const snapshot=await getFirestore(fresh).collection(root+"/candidateResults/student/records").get();
      assert.equal(snapshot.size,1);
      const row=snapshot.docs[0].data();
      assert.equal(row.score,9);
      assert.equal(row.written,3);
      assert.equal(row.objective,6);
      assert.equal(row.gradedBy,"teacher");
      assert.equal(row.releasedBy,"schoolAdmin");
      const [report]=(await f.run("student","report-card")).results;
      assert.equal(report.score,9);
      assert.equal(report.gradedBy,undefined);
      assert.deepEqual((await f.run("alternate","report-card")).results,[]);
    } finally { await deleteApp(fresh); }
  } finally {
    await deleteApp(app);
  }
});
