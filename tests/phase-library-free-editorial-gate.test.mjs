import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const worker = readFileSync(new URL("../workers/platform-api/src/index.js", import.meta.url), "utf8");
const functions = readFileSync(new URL("../functions/index.js", import.meta.url), "utf8");
const submissionPage = readFileSync(new URL("../submit-book.html", import.meta.url), "utf8");
const reviewPage = readFileSync(new URL("../admin-book-submissions.html", import.meta.url), "utf8");
const client = readFileSync(new URL("../js/platform-api.js", import.meta.url), "utf8");
const normalize = value => String(value ?? "").trim().toLowerCase();
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const reviewMarker = 'if (path === "/v1/admin/book-submissions/review")';
const externalMarker = 'if (path === "/v1/admin/external-learning/list")';
const workerBlock = worker.slice(worker.indexOf(reviewMarker), worker.indexOf(externalMarker));
const callableStart = functions.indexOf("const BOOK_REVIEW_DECISIONS =");
const callableEnd = functions.indexOf("\n});", functions.indexOf("exports.reviewBookSubmission =", callableStart));
const callableBlock = functions.slice(callableStart, callableEnd + "\n});".length);
const admin = { uid: "reviewer-id", role: "admin" };
const free = { title: "Synthetic book", status: "pending", accessType: "free", freeDistributionAttestation: true };
const releaseReview = { decision: "approved", rightsConfirmed: true, editorialConfirmed: true };
const now = "2026-12-09T00:00:00.000Z";

function workerHarness(submission, profile) {
  const writes = [];
  const handler = new AsyncFunction("path","env","data","user","requireAdmin","safeId","normalized","clean","runTransaction", workerBlock);
  const transaction = async (_, callback) => {
    const pending = [];
    const result = await callback({ get: async () => submission, set: (...values) => pending.push(values) });
    writes.push(...pending);
    return result;
  };
  return { writes, run: (decision) => handler("/v1/admin/book-submissions/review", {}, { submissionId:"fixture-id", ...decision }, profile,
    user => { if (user.role !== "admin") throw Error("Admin required"); },
    String, normalize, value=>String(value ?? "").trim(), transaction) };
}

function callableHarness(submission, profile) {
  const writes = [], exports = {};
  class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const db = {
    doc: path => path,
    runTransaction: async callback => {
      const pending = [];
      const result = await callback({
        get: async () => ({ exists: Boolean(submission), data: () => submission }),
        set: (...values) => pending.push(values),
      });
      writes.push(...pending);
      return result;
    }
  };
  new Function("exports","onCall","requireAuth","requireAdmin","norm","slugify","db","HttpsError","FieldValue",callableBlock)(
    exports, callback=>callback, request=>request.auth.uid,
    async uid=>{ if (profile.uid !== uid || profile.role !== "admin") throw Error("Admin required"); return profile; },
    normalize, ()=>"synthetic-book", db, HttpsError, { serverTimestamp: ()=>now },
  );
  return { writes, run: decision => exports.reviewBookSubmission({ auth:{ uid:profile.uid }, data:{ submissionId:"fixture-id", ...decision } }) };
}

for (const [label, harness] of [["Worker",workerHarness],["legacy callable",callableHarness]]) {
  test(label + ": free-book approval records a private review, never a public book", async () => {
    const priorId = "already-known-id";
    const {run,writes} = harness({...free, bookId:priorId}, admin);
    const result = await run(releaseReview);
    assert.equal(result.bookId, null);
    assert.equal(result.publicationStatus, "not_published");
    assert.equal(writes.length, 1);
    assert.equal(writes[0][0], "bookSubmissions/fixture-id");
    assert.equal(writes[0][1].bookId, priorId);
    assert.equal(writes[0][1].status, "approved");
    assert.equal(writes[0][1].publicationStatus, "not_published");
    assert.deepEqual(writes[0][1].freeBookReview, { rightsConfirmed:true, editorialConfirmed:true });
  });
  test(label + ": missing attestation, incomplete review and non-admin are denied without writes", async () => {
    for (const [row, action, profile] of [
      [{...free,freeDistributionAttestation:"true"}, releaseReview, admin],
      [free, {...releaseReview,rightsConfirmed:false}, admin],
      [free, {...releaseReview,editorialConfirmed:"true"}, admin],
      [free, {decision:"approved"}, admin],
      [free, releaseReview, {uid:"submitter",role:"user"}],
      [{...free,status:"approved"}, releaseReview, admin],
    ]) {
      const {run,writes} = harness(row, profile);
      await assert.rejects(run(action));
      assert.equal(writes.length,0);
    }
  });
  test(label + ": free rejection needs no attestation and paid listing workflow remains unchanged", async () => {
    const rejected = harness({...free,freeDistributionAttestation:false}, admin);
    assert.equal((await rejected.run({decision:"rejected"})).bookId, null);
    assert.deepEqual(rejected.writes.map(v=>v[0]), ["bookSubmissions/fixture-id"]);
    const paid = harness({...free,accessType:"paid",purchaseUrl:"https://example.org/book",price:1000}, admin);
    const result = await paid.run({decision:"approved"});
    assert.ok(result.bookId);
    assert.equal(result.publicationStatus,undefined);
    assert.equal(paid.writes.find(v=>v[0].startsWith("books/"))[1].status,"active");
  });
}

test("submission and admin interfaces distinguish private approval from publication", () => {
  assert.match(submissionPage, /id="freeDistributionAttestation" type="checkbox" required/);
  assert.match(submissionPage, /freeDistributionAttestation:true/);
  assert.match(reviewPage, /Approve privately/);
  assert.match(reviewPage, /Approved \(not published\)/);
  assert.match(reviewPage, /data-rights-confirmed/);
  assert.match(reviewPage, /data-editorial-confirmed/);
  assert.match(client, /rightsConfirmed: review\.rightsConfirmed, editorialConfirmed: review\.editorialConfirmed/);
});
