import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { libraryPublicationRoute } from "../workers/platform-api/src/library-publication-route.js";

const worker = readFileSync(new URL("../workers/platform-api/src/index.js", import.meta.url), "utf8");
const block = (start, end) => worker.slice(worker.indexOf(start), worker.indexOf(end, worker.indexOf(start)));
const runFirestoreTransaction = new Function(
  "firestoreRequest", "documentWrite", "documentPatch", "documentDelete", "decodeFields",
  block("const databaseName = ", "async function firestoreRequest") +
  block("async function getDocument", "async function listDocuments") +
  block("async function rollbackTransaction", "async function transactionalSet") +
  "return runTransaction;"
);
const stage = { FIREBASE_PROJECT_ID: "speakout-portal-staging", LIBRARY_PUBLICATION_STAGING_ENABLED: "true" };
const bookId = "test-book";
const revisionId = "one";
const editorial = "libraryEditorial/" + bookId;
const listing = "libraryPublicBooks/" + bookId;
const content = "libraryPublicContent/" + bookId;
const pointer = "libraryPublicationPointers/" + bookId;
const requestData = { bookId, revisionId, expectedVersion: 0, operationId: "create-op", reason: "initial_release" };
const actor = "stage-admin";

function staging() {
  const commandNames = { authorUid: "writer", bookId, revisionId };
  const records = new Map([
    ["users/" + actor, { role: "admin", status: "approved" }],
    ["libraryReleaseGrants/" + actor, { uid: actor, status: "approved", scope: "library_release", publish: true, unpublish: true }],
    [editorial, { bookId, currentRevisionId: revisionId }],
    [editorial + "/revisions/" + revisionId, {
      ...commandNames, status: "approved", clinicalReviewRequired: false,
      metadata: { accessType: "free", title: "Synthetic test only", author: "Sample writer" },
      freeContent: { bookId, revisionId, format: "plain-text-chapters-v1", chapters: [{ id: "first", title: "First", text: "Synthetic free chapter." }] }
    }],
    [editorial + "/reviews/" + revisionId, {
      bookId, revisionId, accessType: "free", clinicalReviewRequired: false, clinicalReview: "not_required",
      rightsReviewed: true, editorialReviewed: true, editorialReviewerUid: "editor", rightsReviewerUid: "rights"
    }]
  ]);
  const transactions = new Map();
  const traffic = [];
  let emptyCommit = false;
  let onCommit;
  let authCalls = 0;
  const firestoreRequest = async (env, rawUrl, init) => {
    assert.deepEqual(env, stage);
    const url = new URL(rawUrl);
    const path = decodeURIComponent(url.pathname.split("/documents")[1]);
    const body = init && JSON.parse(init.body);
    traffic.push({ path, body });
    if (path === ":beginTransaction") {
      assert.deepEqual(body, { options: { readWrite: {} } });
      const id = "tx-" + traffic.length;
      transactions.set(id, { reads: new Map(), snapshot: new Map(records) });
      return { transaction: id };
    }
    if (path === ":rollback") {
      transactions.delete(body.transaction);
      return {};
    }
    if (path === ":commit") {
      const tx = transactions.get(body.transaction);
      assert.ok(tx?.reads.has("libraryReleaseGrants/" + actor));
      assert.ok(tx?.reads.has("users/" + actor));
      if (emptyCommit) return null;
      if (onCommit) { const fn = onCommit; onCommit = null; fn(); }
      for (const [key, value] of tx.reads) if (records.get(key) !== value) {
        throw Object.assign(new Error("Synthetic optimistic conflict"), { firestoreStatus: "ABORTED" });
      }
      for (const change of body.writes) {
        if (change.delete) records.delete(change.delete);
        else records.set(change.path, change.data);
      }
      transactions.delete(body.transaction);
      return { commitTime: new Date().toISOString(), writeResults: body.writes.map(() => ({})) };
    }
    assert.match(path, /^\//);
    const tx = transactions.get(url.searchParams.get("transaction"));
    assert.ok(tx, "every read must have an open transaction, before its commit");
    const key = path.slice(1);
    const record = tx.snapshot.get(key);
    tx.reads.set(key, record);
    return record === undefined ? null : { name: key, fields: structuredClone(record) };
  };
  const transact = runFirestoreTransaction(firestoreRequest, (_env, path, data) => ({ path, data }),
    () => { assert.fail("publication must use replacement writes only"); },
    (_env, path) => ({ delete: path }), fields => fields);
  const invoke = (action, body = requestData, { env = stage, token = "approved-synthetic", method = "POST", origin } = {}) => {
    const request = new Request("https://worker.example.test/v1/admin/library-publication/" + action, {
      method, body: method === "POST" ? JSON.stringify(body) : undefined,
      headers: { "content-type": "application/json", ...(origin ? {origin} : {}),
        ...(token ? { authorization: "Bearer " + token } : {}) }
    });
    return libraryPublicationRoute({ request, env, headers: {},
      verifyIdentity: async () => { authCalls++; if (token !== "approved-synthetic") throw new Error("Private verifier error");
        return { uid: actor, profile: { role: "super_admin" }, authTime: 100 }; },
      transact: (runtime, operation) => transact(runtime, operation, 4, true) });
  };
  const nonemptyCommits = () => traffic.filter(({ path, body }) => path === ":commit" && body.writes.length);
  return { invoke, records, traffic, nonemptyCommits, transact, authCalls: () => authCalls,
    setEmptyCommit: () => { emptyCommit = true; }, beforeNextCommit: fn => { onCommit = fn; } };
}

test("worker registers only recognized publication routes before generic routing", () => {
  assert.match(worker, /if \(isLibraryPublicationPath\(path\)\) \{\s*return libraryPublicationRoute\(\{ request, env, headers, verifyIdentity: verifiedIdentity,\s*transact: \(runtime, operation\) => runTransaction\(runtime, operation, 4, true\)/);
});

test("default, production and unknown projects fail closed even with an attempted opt-in", async () => {
  const { invoke, traffic, authCalls } = staging();
  for (const env of [{}, { ...stage, LIBRARY_PUBLICATION_STAGING_ENABLED: undefined },
    { ...stage, LIBRARY_PUBLICATION_STAGING_ENABLED: "TRUE" },
    { ...stage, FIREBASE_PROJECT_ID: "speaakout-portal" }, { ...stage, FIREBASE_PROJECT_ID: "unknown-staging" }]) {
    for (const method of ["POST", "OPTIONS"]) {
      const res = await invoke("publish", requestData, { env, method });
      assert.equal(res.status, 404);
      assert.match(res.headers.get("cache-control"), /no-store/);
    }
  }
  assert.equal(authCalls(), 0);
  assert.deepEqual(traffic, []);
});

test("method, origin, bearer authentication and payload allowlist are enforced before database access", async () => {
  const { invoke, traffic } = staging();
  assert.equal((await invoke("unknown")).status, 404);
  assert.equal((await invoke("publish", requestData, { method: "GET" })).status, 405);
  assert.equal((await invoke("publish", requestData, { origin: "https://wrong.example.test" })).status, 403);
  for (const token of ["", "invalid"]) assert.equal((await invoke("publish", requestData, { token })).status, 401);
  for (const data of [{ ...requestData, actorUid: actor }, { ...requestData, action: "unpublish" },
    { ...requestData, rightsReviewed: true }, { ...requestData, review: {} }, [], null,
    { ...requestData, reason: "x".repeat(5000) }]) assert.equal((await invoke("publish", data)).status, 400);
  assert.deepEqual(traffic, []);
});

test("canonical approved admin authority and independently scoped actions are required", async () => {
  const app = staging();
  const grantKey = "libraryReleaseGrants/" + actor;
  const grant = app.records.get(grantKey);
  app.records.delete(grantKey);
  assert.equal((await app.invoke("publish")).status, 403);
  app.records.set(grantKey, { ...grant, publish: false });
  assert.equal((await app.invoke("publish")).status, 403);
  app.records.set(grantKey, grant);
  app.records.set("users/" + actor, { role: "teacher", status: "approved" });
  assert.equal((await app.invoke("publish")).status, 403);
  app.records.set("users/" + actor, { role: "admin", status: "pending" });
  assert.equal((await app.invoke("publish")).status, 403);
  assert.equal(app.nonemptyCommits().length, 0);
});

test("stored review controls publication; commit replaces artifacts and withdrawal revokes both", async () => {
  const app = staging();
  const reviewPath = editorial + "/reviews/" + revisionId;
  const approvedReview = app.records.get(reviewPath);
  app.records.set(reviewPath, { ...approvedReview, rightsReviewed: false });
  assert.equal((await app.invoke("publish")).status, 409);
  assert.equal(app.nonemptyCommits().length, 0);
  app.records.set(reviewPath, approvedReview);
  assert.equal((await app.invoke("publish")).status, 200);
  assert.equal(app.records.get(listing).title, "Synthetic test only");
  assert.equal(app.records.get(content).chapters[0].text, "Synthetic free chapter.");
  const written = app.nonemptyCommits()[0].body.writes;
  assert.equal(written.length, 4);
  assert.equal(written.some(entry => entry.path?.startsWith(editorial)), false);
  assert.deepEqual(app.traffic.slice(app.traffic.findLastIndex(entry => entry.path === ":beginTransaction") + 1, -1)
    .map(entry => entry.path), [
    "/libraryReleaseGrants/" + actor, "/users/" + actor, "/libraryPublicationEvents/create-op",
    "/" + pointer, "/" + pointer + "/revokedRevisions/" + revisionId, "/" + editorial,
    "/" + editorial + "/revisions/" + revisionId, "/" + reviewPath
  ]);
  app.records.delete(editorial);
  app.records.delete(reviewPath);
  const withdrawal = { ...requestData, expectedVersion: 1, operationId: "withdraw", reason: "rights" };
  assert.equal((await app.invoke("unpublish", withdrawal)).status, 200);
  assert.equal(app.records.has(listing) || app.records.has(content), false);
  assert.equal(app.records.get(pointer).status, "unpublished");
  const replayStart = app.traffic.length;
  const retry = await (await app.invoke("publish")).json();
  const replayPaths = app.traffic.slice(replayStart).map(entry => entry.path);
  assert.equal(replayPaths.at(-1), ":rollback");
  assert.equal(replayPaths.includes(":commit"), false);
  assert.equal(retry.replayed, true);
  assert.equal(retry.appliedState, "published");
  assert.equal((await app.invoke("publish", { ...requestData, operationId: "stale" })).status, 409);
  assert.equal((await app.invoke("publish", {
    ...requestData, expectedVersion: 2, operationId: "cannot-restore", reason: "revision_update"
  })).status, 409);
  assert.equal(app.nonemptyCommits().length, 2);
  assert.equal(app.records.has(listing) || app.records.has(content), false);
});

test("transaction abort rechecks the grant and a missing commit confirmation is never success", async () => {
  const app = staging();
  app.beforeNextCommit(() => app.records.delete("libraryReleaseGrants/" + actor));
  assert.equal((await app.invoke("publish")).status, 403);
  assert.equal(app.traffic.filter(entry => entry.path === ":beginTransaction").length, 2);
  assert.equal(app.records.has(content), false);
  const unavailable = staging();
  unavailable.setEmptyCommit();
  const response = await unavailable.invoke("publish");
  assert.equal(response.status, 503);
  assert.equal(unavailable.records.has(content), false);
  assert.match((await response.json()).error, /No change was confirmed/);
});


test("strict publication rejects a zero-write result without the historical replay marker", async () => {
  const app = staging();
  await assert.rejects(app.transact(stage, async () => ({ ok: true }), 4, true), /No publication write was queued/);
  assert.deepEqual(app.traffic.map(entry => entry.path), [":beginTransaction", ":rollback"]);
});
