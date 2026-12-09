import test from "node:test";
import assert from "node:assert/strict";
import { createLibraryPublicationLifecycle } from "../workers/platform-api/src/library-publication-lifecycle.js";

const bookId = "sample-book";
const root = "libraryEditorial/" + bookId;
const pointer = "libraryPublicationPointers/" + bookId;
const catalogue = "libraryPublicBooks/" + bookId;
const publicText = "libraryPublicContent/" + bookId;
const events = id => "libraryPublicationEvents/" + id;
const revisions = id => root + "/revisions/" + id;
const reviews = id => root + "/reviews/" + id;
const fixedTime = "2026-01-02T03:04:05.000Z";
const seller = "https://sales.example.test/title";
const sourceUrl = "https://reading.example.test/book/demo";
const cover = "https://covers.example.test/title.jpg";

function fixture(id, { accessType = "free", clinical = false, text = "A synthetic chapter." } = {}) {
  const identity = { bookId, revisionId: id, accessType };
  const bound = { bookId, revisionId: id };
  return [
    { ...bound, authorUid: "writerA", clinicalReviewRequired: clinical, status: "approved",
      metadata: { accessType, title: "A synthetic title", author: "A synthetic contributor", coverUrl: cover,
        purchaseUrl: seller, price: 1500, currency: "NGN", authorEmail: "hidden@example.test",
        privateLocation: "internal-only" },
      freeContent: { ...bound, format: "plain-text-chapters-v1", chapters: [{ id: "one", title: "Chapter one", text }] } },
    { ...identity, editorialReviewed: true, rightsReviewed: true, clinicalReviewRequired: clinical,
      clinicalReview: clinical ? "approved" : "not_required", editorialReviewerUid: "editorA",
      rightsReviewerUid: "reviewerA", clinicalReviewerUid: clinical ? "clinicianA" : "",
      confidentialNote: "Synthetic internal reviewer note." }
  ];
}

function memoryTransaction() {
  const records = new Map();
  const history = [];
  let failCommit = false;
  const transact = async operation => {
    const snapshot = new Map(records);
    const reads = [];
    const changes = [];
    const firstWrite = () => changes.length > 0;
    const response = await operation({
      async get(path) { assert.equal(firstWrite(), false, "reads must precede writes"); reads.push(path); return snapshot.has(path) ? structuredClone(snapshot.get(path)) : null; },
      set(path, data) { changes.push({ path, value: structuredClone(data) }); },
      delete(path) { changes.push({ path, remove: true }); }
    });
    if (failCommit) { failCommit = false; throw Error("synthetic commit failure"); }
    // A real Firestore transaction aborts if any observed document changes.
    for (const path of reads) if (records.get(path) !== snapshot.get(path)) {
      throw Object.assign(Error("synthetic optimistic transaction conflict"), { code: "TRANSACTION_ABORTED" });
    }
    for (const change of changes) {
      if (change.remove) records.delete(change.path);
      else records.set(change.path, change.value);
    }
    history.push({ reads, changes });
    return response;
  };
  return { transact, records, history, rejectNextCommit() { failCommit = true; } };
}

function setup() {
  const db = memoryTransaction();
  const { records } = db;
  for (const [uid, profile] of [
    ["publisherA", { status: "approved", role: "admin" }],
    ["publisherB", { status: "approved", role: "super_admin" }],
    ["pendingA", { status: "pending", role: "admin" }],
    ["suspendedA", { status: "suspended", role: "admin" }],
    ["teacherA", { status: "approved", role: "teacher" }]
  ]) records.set("users/" + uid, profile);
  const put = (id, opts) => {
    records.set(root, { bookId, currentRevisionId: id });
    const [revision, review] = fixture(id, opts);
    records.set(revisions(id), revision);
    records.set(reviews(id), review);
    return { revision, review };
  };
  const run = createLibraryPublicationLifecycle({
    transact: db.transact, policy: { sellerUrls: [seller], coverUrls: [cover], sourceUrls: [sourceUrl] },
    now: () => new Date(fixedTime)
  });
  return { ...db, put,
    apply: (command, actorUid = "publisherA") => run({ command, actorUid }) };
}

const initial = (options = {}) => ({
  action: "publish", bookId, revisionId: "revision-one", operationId: "op-initial",
  expectedVersion: 0, reason: "initial_release", ...options
});
const withdrawal = (options = {}) => ({
  action: "unpublish", bookId, revisionId: "revision-one", operationId: "op-withdraw",
  expectedVersion: 1, reason: "rights", ...options
});
function assertNoPublication(db) {
  for (const path of [pointer, catalogue, publicText, events("op-initial")]) assert.equal(db.records.has(path), false);
}

test("an explicit reviewed free release writes pointer, minimized listing, content and audit atomically", async () => {
  const db = setup();
  const original = db.put("revision-one", { clinical: true });
  assert.deepEqual(await db.apply(initial()), {
    ok: true, operationId: "op-initial", bookId, revisionId: "revision-one",
    appliedVersion: 1, appliedState: "published", replayed: false
  });
  assert.deepEqual(db.records.get(catalogue), {
    id: bookId, title: "A synthetic title", author: "A synthetic contributor", accessType: "free", coverUrl: cover
  });
  assert.deepEqual(db.records.get(publicText), {
    id: bookId, chapters: [{ id: "one", title: "Chapter one", text: "A synthetic chapter." }]
  });
  assert.deepEqual(db.records.get(events("op-initial")), {
    operationId: "op-initial", action: "publish", bookId, revisionId: "revision-one", actorUid: "publisherA",
    reason: "initial_release", expectedVersion: 0, appliedVersion: 1, previousState: "never_published",
    appliedState: "published", changedAt: fixedTime
  });
  assert.deepEqual(db.records.get(revisions("revision-one")), original.revision);
  assert.equal(db.history[0].changes.length, 4);
});

test("withdrawal deletes both public records without needing the editable content or review", async () => {
  const db = setup();
  db.put("revision-one");
  await db.apply(initial());
  for (const path of [root, revisions("revision-one"), reviews("revision-one")]) db.records.delete(path);
  const value = await db.apply(withdrawal(), "publisherB");
  assert.equal(value.appliedState, "unpublished");
  assert.equal(db.records.get(pointer).status, "unpublished");
  assert.equal(db.records.get(pointer).version, 2);
  assert.equal(db.records.has(catalogue), false);
  assert.equal(db.records.has(publicText), false);
  assert.equal(db.records.get(events("op-withdraw")).previousState, "published");
  assert.equal(db.history[1].reads.some(path => path.startsWith("libraryEditorial/")), false);
});

test("a paid external listing requires an approved seller and revokes prior free text on replacement", async () => {
  const db = setup();
  db.put("revision-one");
  await db.apply(initial());
  const { revision } = db.put("revision-two", { accessType: "paid" });
  const command = initial({ expectedVersion: 1, revisionId: "revision-two",
    operationId: "op-replace", reason: "revision_update" });
  revision.metadata.purchaseUrl = "https://other.example.test/title";
  await assert.rejects(db.apply(command), { code: "PUBLIC_PROJECTION_REJECTED" });
  assert.equal(db.records.get(pointer).revisionId, "revision-one");
  assert.equal(db.records.has(publicText), true);
  revision.metadata.purchaseUrl = seller;
  await db.apply(command);
  assert.deepEqual(db.records.get(catalogue), {
    id: bookId, title: "A synthetic title", author: "A synthetic contributor", accessType: "paid",
    coverUrl: cover, price: 1500, currency: "NGN", purchaseUrl: seller
  });
  assert.equal(db.records.has(publicText), false);
});

test("nonadministrators, nonapproved accounts and caller-supplied review data do not authorize writes", async () => {
  const db = setup();
  db.put("revision-one");
  for (const uid of ["pendingA", "suspendedA", "teacherA", "writerA"]) {
    await assert.rejects(db.apply(initial(), uid), { code: "ADMIN_REQUIRED" });
  }
  await assert.rejects(db.apply(initial(), "../publisher"), { code: "AUTH_REQUIRED" });
  await assert.rejects(db.apply(initial({ reviewerUid: "publisherA" })), { code: "INVALID_COMMAND" });
  assertNoPublication(db);
});

test("required rights, editorial, independent reviewers and exact clinical revision are all enforced", async () => {
  for (const mutate of [
    (_, r) => r.editorialReviewed = false,
    (_, r) => r.rightsReviewed = false,
    (_, r) => r.revisionId = "different-revision",
    (_, r) => r.accessType = "paid",
    (_, r) => r.editorialReviewerUid = "writerA",
    (_, r) => r.rightsReviewerUid = "writerA",
    (_, r) => r.clinicalReviewRequired = false,
    (_, r) => r.clinicalReview = "not_required",
    (_, r) => r.clinicalReviewerUid = "writerA",
    (a) => a.status = "draft"
  ]) {
    const db = setup();
    const { revision, review } = db.put("revision-one", { clinical: true });
    mutate(revision, review);
    await assert.rejects(db.apply(initial()), { code: "REVISION_NOT_APPROVED" });
    assertNoPublication(db);
  }
});

test("UTF-8 byte size is bounded before writes even when UTF-16 size would pass", async () => {
  const db = setup();
  const { revision } = db.put("revision-one");
  revision.freeContent.chapters = Array.from({ length: 3 }, (_, i) => ({
    id: "chapter-" + i, title: "Synthetic text", text: "界".repeat(95000)
  }));
  await assert.rejects(db.apply(initial()), { code: "PUBLIC_PROJECTION_REJECTED" });
  assertNoPublication(db);
  assert.equal(db.history.length, 0);
  revision.freeContent.chapters.pop();
  await db.apply(initial());
  assert.equal(db.records.get(publicText).chapters.length, 2);
});

test("replay is authenticated and immutable and cannot resurrect a withdrawn revision", async () => {
  const db = setup();
  db.put("revision-one");
  await db.apply(initial());
  assert.equal((await db.apply(initial())).replayed, true);
  await assert.rejects(db.apply(initial(), "publisherB"), { code: "OPERATION_ALREADY_USED" });
  await assert.rejects(db.apply(initial({ revisionId:"revision-two" })), { code: "OPERATION_ALREADY_USED" });
  await db.apply(withdrawal());
  const replay = await db.apply(initial());
  assert.equal(replay.appliedVersion, 1);
  assert.equal(db.records.get(pointer).status, "unpublished");
  assert.equal(db.records.has(catalogue), false);
  assert.equal(db.records.has(publicText), false);
  db.records.set("users/publisherA", { status: "suspended", role: "admin" });
  await assert.rejects(db.apply(initial()), { code: "ADMIN_REQUIRED" });
});

test("stale versions, changed candidates and withdrawal of the wrong publication are rejected", async () => {
  const db = setup();
  db.put("revision-two");
  await assert.rejects(db.apply(initial()), { code: "CANDIDATE_CHANGED" });
  db.put("revision-one");
  await db.apply(initial());
  await assert.rejects(db.apply(withdrawal({ expectedVersion: 0 })), { code: "PUBLICATION_CONFLICT" });
  await assert.rejects(db.apply(withdrawal({ revisionId:"revision-two" })), { code: "INVALID_TRANSITION" });
  assert.equal(db.records.get(pointer).status, "published");
  assert.equal(db.records.has(catalogue), true);
  assert.equal(db.records.has(publicText), true);
});

test("parallel commands commit only once and a failed transaction leaves no partial publication", async () => {
  const db = setup();
  db.put("revision-one");
  db.rejectNextCommit();
  await assert.rejects(db.apply(initial()), /synthetic commit failure/);
  assertNoPublication(db);
  const competing = await Promise.allSettled([db.apply(initial()), db.apply(initial({ operationId: "op-competing" }))]);
  assert.equal(competing.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(competing.filter(item => item.status === "rejected").length, 1);
  assert.equal(db.records.get(pointer).version, 1);
  assert.equal(db.records.has(catalogue), true);
  assert.equal(db.records.has(publicText), true);
  assert.equal(Number(db.records.has(events("op-initial"))) + Number(db.records.has(events("op-competing"))), 1);
});

test("an explicit newer-version command cannot restore a withdrawn revision", async () => {
  const db = setup();
  db.put("revision-one");
  await db.apply(initial());
  await db.apply(withdrawal());
  const revokedPath = pointer + "/revokedRevisions/revision-one";
  assert.deepEqual(db.records.get(revokedPath),
    { bookId, revisionId: "revision-one", operationId: "op-withdraw", changedAt: fixedTime });
  await assert.rejects(db.apply(initial({
    expectedVersion: 2, operationId: "op-restore", reason: "revision_update"
  })), { code: "REVISION_WITHDRAWN" });
  assert.equal(db.records.has(catalogue), false);
  assert.equal(db.records.has(publicText), false);
  db.put("revision-two");
  await db.apply(initial({ revisionId: "revision-two", expectedVersion: 2, operationId: "op-release-replacement",
    reason: "revision_update" }));
  assert.equal(db.records.get(pointer).revisionId, "revision-two");
  db.put("revision-one");
  await assert.rejects(db.apply(initial({
    expectedVersion: 3, operationId: "op-restore-later", reason: "revision_update"
  })), { code: "REVISION_WITHDRAWN" });
  assert.equal(db.records.get(pointer).revisionId, "revision-two");
});

test("a withdrawal racing a stale replacement never allows both to commit", async () => {
  const db = setup();
  db.put("revision-one");
  await db.apply(initial());
  db.put("revision-two");
  const replacement = initial({ expectedVersion: 1, revisionId: "revision-two",
    operationId: "op-racing-replace", reason: "revision_update" });
  const race = await Promise.allSettled([db.apply(withdrawal()), db.apply(replacement)]);
  assert.equal(race[0].status, "fulfilled");
  assert.equal(race[1].status, "rejected");
  await assert.rejects(db.apply(replacement), { code: "PUBLICATION_CONFLICT" });
  const replay = await db.apply(withdrawal());
  assert.equal(replay.replayed, true);
  assert.equal(replay.appliedState, "unpublished");
  assert.equal(db.records.has(catalogue), false);
  assert.equal(db.records.has(publicText), false);
});

test("external-only free release replaces existing free text in the same transaction", async () => {
  const db = setup();
  db.put("revision-one");
  await db.apply(initial());
  const { revision } = db.put("revision-two");
  delete revision.freeContent;
  revision.metadata.sourceUrl = sourceUrl;
  await db.apply(initial({expectedVersion: 1, operationId: "swap-external",
    revisionId: "revision-two", reason: "revision_update"}));
  assert.equal(db.records.get(catalogue).id, bookId);
  assert.equal(db.records.get(catalogue).sourceUrl, sourceUrl);
  assert.equal(db.records.has(publicText), false);
  assert.ok(db.history.at(-1).changes.some(change => change.path === publicText && change.remove));
});

test("an approved source does not mask a malformed chapter artifact", async () => {
  for (const bad of [null, undefined, {chapters: []}, {format: "HTML"}]) {
    const db = setup();
    const { revision } = db.put("revision-one");
    revision.metadata.sourceUrl = sourceUrl;
    revision.freeContent = bad;
    await assert.rejects(db.apply(initial()), { code: "PUBLIC_PROJECTION_REJECTED" });
    assertNoPublication(db);
  }
});

test("a missing approved source does not permit a free release without chapters", async () => {
  const db = setup();
  const { revision } = db.put("revision-one");
  delete revision.freeContent;
  revision.metadata.sourceUrl = sourceUrl + "-unapproved";
  await assert.rejects(db.apply(initial()), { code: "PUBLIC_PROJECTION_REJECTED" });
  assertNoPublication(db);
});

test("a rejected external replacement does not remove current text", async () => {
  const db = setup();
  db.put("revision-one");
  await db.apply(initial());
  const { revision } = db.put("revision-two");
  revision.metadata.sourceUrl = sourceUrl;
  revision.freeContent = null;
  await assert.rejects(db.apply(initial({expectedVersion: 1, operationId: "invalid-external",
    revisionId: "revision-two", reason: "revision_update"})), {code: "PUBLIC_PROJECTION_REJECTED"});
  assert.equal(db.records.get(pointer).revisionId, "revision-one");
  assert.equal(Object.hasOwn(db.records.get(catalogue), "sourceUrl"), false);
  assert.equal(db.records.has(publicText), true);
});
