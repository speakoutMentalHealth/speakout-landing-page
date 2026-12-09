// Explicit opt-in only. Run in a disposable checkout, from the repository root:
// firebase emulators:exec --project demo-speakout-library-acceptance --only firestore,auth \
//   "node --test tests/library-publication-firestore-emulator.test.mjs"
// Start the Auth emulator on 127.0.0.1 as well as Firestore. The rules test
// intentionally fails until release collections are protected by explicit rules.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { request as httpRequest } from "node:http";
import { createLibraryPublicationLifecycle } from "../workers/platform-api/src/library-publication-lifecycle.js";

const PROJECT = "demo-speakout-library-acceptance";
const env = Object.freeze({ FIREBASE_PROJECT_ID: PROJECT });
const source = readFileSync(new URL("../workers/platform-api/src/index.js", import.meta.url), "utf8");
function section(first, last) {
  const start = source.indexOf(first);
  const end = source.indexOf(last, start);
  assert.ok(start >= 0 && end > start, "Worker transaction helper boundaries changed");
  return source.slice(start, end);
}
function requireLoopback(value, key) {
  assert.match(value || "", /^127\.0\.0\.1:[1-9]\d{0,4}$/, key + " must specify a numeric IPv4 loopback address");
  assert.ok(Number(value.split(":")[1]) <= 65535, key + " must name a valid port");
  return "http://" + value;
}
const firestoreOrigin = requireLoopback(process.env.FIRESTORE_EMULATOR_HOST, "FIRESTORE_EMULATOR_HOST");
const authOrigin = requireLoopback(process.env.FIREBASE_AUTH_EMULATOR_HOST, "FIREBASE_AUTH_EMULATOR_HOST");
assert.notEqual(firestoreOrigin, authOrigin, "Auth and Firestore must use distinct loopback ports");
const database = "/v1/projects/" + PROJECT + "/databases/(default)";
const firestoreBase = database + "/documents";
const authSignup = "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-only";
async function localRequest(origin, path, { method = "GET", body, token } = {}) {
  assert.ok(origin === firestoreOrigin || origin === authOrigin);
  const url = new URL(path, origin);
  assert.equal(url.origin, origin, "all network requests must stay on the configured loopback origin");
  if (origin === firestoreOrigin) {
    assert.ok(url.pathname === firestoreBase || url.pathname.startsWith(firestoreBase + "/") ||
      [":beginTransaction", ":batchGet", ":commit", ":rollback"].some(action => url.pathname === firestoreBase + action),
    "Firestore requests must use the isolated demo database");
  } else {
    assert.equal(url.pathname + url.search, authSignup);
  }
  return new Promise((resolve, reject) => {
    // node:http does not honor fetch proxy settings, has no redirects, and
    // connects to the numeric loopback address without a name lookup.
    const request = httpRequest(url, {
      method, agent: false, signal: AbortSignal.timeout(45000),
      headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }
    }, response => {
      const chunks = [];
      response.on("data", chunk => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () => {
        let data = {};
        try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch {}
        resolve({ status: response.statusCode, ok: response.statusCode >= 200 && response.statusCode < 300, data });
      });
    });
    request.on("error", reject);
    request.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

function workerHelpers({ failNextCommit = () => false } = {}) {
  const transport = async (runtime, originalUrl, init) => {
    assert.equal(runtime, env);
    const remote = new URL(originalUrl);
    assert.equal(remote.origin, "https://firestore.googleapis.com");
    // Never fetch originalUrl. Its demo resource path is re-bound to loopback.
    const body = init?.body ? JSON.parse(init.body) : undefined;
    const transaction = remote.searchParams.get("transaction");
    if (!init?.method && transaction) {
      assert.ok(remote.pathname.startsWith(firestoreBase + "/"));
      // This emulator's REST adapter cannot transcode bytes in the GetDocument
      // query. Send the same existing transaction ID in the BatchGet JSON body.
      const result = await localRequest(firestoreOrigin, firestoreBase + ":batchGet", {
        method: "POST", token: "owner", body: { documents: [remote.pathname.slice(4)], transaction }
      });
      if (!result.ok) throw Object.assign(new Error("Emulator transaction read failed."), {
        firestoreStatus: result.data.error?.status, status: result.status
      });
      const row = Array.isArray(result.data) ? result.data[0] : result.data;
      assert.ok(row?.found || row?.missing, "emulator transaction read must return exactly the requested document");
      return row.found || null;
    }
    if (remote.pathname === firestoreBase + ":commit" && body?.writes?.length && failNextCommit()) {
      // Add a deliberately failing existence precondition to the otherwise valid batch.
      body.writes.push({
        update: { name: database.slice(4) + "/documents/acceptanceTestLocks/missing", fields: {} },
        currentDocument: { exists: true }
      });
    }
    const result = await localRequest(firestoreOrigin, remote.pathname + remote.search, {
      method: init?.method, body, token: "owner"
    });
    if (result.status === 404 && init?.method !== "POST") return null;
    if (!result.ok) throw Object.assign(new Error("Emulator transaction failed."), {
      firestoreStatus: result.data.error?.status, status: result.status
    });
    return result.data;
  };
  return new Function("firestoreRequest",
    section("function toFirestore(", "let firebaseAccessTokenMemory") +
    section("const databaseName = ", "async function firestoreRequest") +
    section("async function getDocument", "async function listDocuments") +
    section("function documentWrite(", "async function transactionalSet") +
    "return { runTransaction, encodeFields, decodeFields };")(transport);
}

const helpers = workerHelpers();
const adminRead = path => localRequest(firestoreOrigin, firestoreBase + "/" + path, { token: "owner" });
const clientRead = (path, token) => localRequest(firestoreOrigin, firestoreBase + "/" + path, { token });
const put = (path, record, token = "owner") => localRequest(firestoreOrigin, firestoreBase + "/" + path, {
  method: "PATCH", token, body: { fields: helpers.encodeFields(record) }
});
const erase = path => localRequest(firestoreOrigin, firestoreBase + "/" + path, { method: "DELETE", token: "owner" });
const createdPaths = new Set();

async function syntheticUser(role) {
  const created = await localRequest(authOrigin, authSignup, { method: "POST",
    body: { email: randomUUID() + "@synthetic.example.test", password: randomUUID(), returnSecureToken: true } });
  assert.ok(created.ok, "local Auth emulator must create the synthetic account");
  const { idToken, localId: uid } = created.data;
  assert.ok(uid && idToken);
  const tokenClaims = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url"));
  assert.equal(tokenClaims.aud, PROJECT);
  await seed("users/" + uid, { uid, role, status: "approved" });
  return { uid, token: idToken };
}
async function seed(path, data) {
  assert.ok((await put(path, data)).ok, "owner fixture creation must succeed in the emulator");
  createdPaths.add(path);
}
function example() {
  const bookId = "emu-" + randomUUID();
  const revisionId = "test-revision";
  const editorial = "libraryEditorial/" + bookId;
  const pointer = "libraryPublicationPointers/" + bookId;
  return {
    bookId, revisionId, editorial, pointer, listing: "libraryPublicBooks/" + bookId, content: "libraryPublicContent/" + bookId,
    review: editorial + "/reviews/" + revisionId, revision: editorial + "/revisions/" + revisionId,
    revoked: pointer + "/revokedRevisions/" + revisionId
  };
}
function command(fixture, action, expectedVersion, operationId = "emu-" + randomUUID()) {
  createdPaths.add("libraryPublicationEvents/" + operationId);
  return {
    operationId, action, expectedVersion, bookId: fixture.bookId, revisionId: fixture.revisionId,
    reason: action === "unpublish" ? "editorial" : expectedVersion === 0 ? "initial_release" : "revision_update"
  };
}
async function seedApproved(actor) {
  const fixture = example();
  const { bookId, revisionId, editorial, review, revision } = fixture;
  const binding = { bookId, revisionId };
  for (const key of ["listing", "content", "pointer", "revoked"]) createdPaths.add(fixture[key]);
  await seed(editorial, { bookId, currentRevisionId: revisionId });
  await seed(revision, { ...binding, status: "approved", authorUid: "synthetic-writer", clinicalReviewRequired: false,
    metadata: { title: "Synthetic fixture", author: "Test author", accessType: "free" },
    freeContent: { ...binding, format: "plain-text-chapters-v1", chapters: [{ id: "first", title: "Chapter One", text: "A synthetic chapter." }] } });
  await seed(review, { ...binding, accessType: "free", editorialReviewed: true, rightsReviewed: true,
    clinicalReviewRequired: false, clinicalReview: "not_required", editorialReviewerUid: "test-editor", rightsReviewerUid: "test-rights" });
  await seed("libraryReleaseGrants/" + actor.uid, { uid: actor.uid, status: "approved",
    scope: "library_release", publish: true, unpublish: true });
  return fixture;
}
function runner(actor, firestoreHelpers = helpers) {
  const apply = createLibraryPublicationLifecycle({
    transact: operation => firestoreHelpers.runTransaction(env, async tx => {
      const grant = await tx.get("libraryReleaseGrants/" + actor.uid);
      assert.equal(grant.scope, "library_release");
      return operation(tx);
    }, 4, true)
  });
  return input => apply({ actorUid: actor.uid, command: input });
}

test("isolated emulator publication acceptance", { timeout: 150000 }, async t => {
  try {
    await t.test("failed atomic commit leaves no audit, pointer, catalogue or content", async () => {
      const actor = await syntheticUser("admin");
      const fixture = await seedApproved(actor);
      let failurePending = true;
      const run = runner(actor, workerHelpers({ failNextCommit() {
        const pending = failurePending;
        failurePending = false;
        return pending;
      } }));
      const input = command(fixture, "publish", 0);
      await assert.rejects(run(input), error => ["FAILED_PRECONDITION", "NOT_FOUND"].includes(error.firestoreStatus));
      for (const path of [fixture.listing, fixture.content, fixture.pointer, "libraryPublicationEvents/" + input.operationId]) {
        assert.equal((await adminRead(path)).status, 404);
      }
    });

    await t.test("concurrent changes serialize; fresh reads and retries cannot restore withdrawn text", async () => {
      const actor = await syntheticUser("admin");
      const fixture = await seedApproved(actor);
      const run = runner(actor);
      const inputs = [command(fixture, "publish", 0), command(fixture, "publish", 0)];
      const outcomes = await Promise.allSettled(inputs.map(run));
      const success = outcomes.findIndex(outcome => outcome.status === "fulfilled");
      assert.notEqual(success, -1);
      assert.equal(outcomes.filter(outcome => outcome.status === "fulfilled").length, 1);
      assert.equal(outcomes[1 - success].reason.code, "PUBLICATION_CONFLICT");
      assert.equal((await adminRead(fixture.listing)).status, 200);
      assert.equal((await adminRead(fixture.content)).status, 200);
      assert.equal((await run(command(fixture, "unpublish", 1))).appliedState, "unpublished");
      assert.equal((await run(inputs[success])).replayed, true);
      await assert.rejects(run(command(fixture, "publish", 2)), { code: "REVISION_WITHDRAWN" });
      for (const path of [fixture.listing, fixture.content]) assert.equal((await adminRead(path)).status, 404);
      assert.equal((await adminRead(fixture.revoked)).status, 200);
      const pointer = helpers.decodeFields((await adminRead(fixture.pointer)).data.fields);
      assert.equal(pointer.status, "unpublished");
    });

    await t.test("a fresh anonymous request cannot recover withdrawn projections", async () => {
      const actor = await syntheticUser("admin");
      const fixture = await seedApproved(actor);
      const run = runner(actor);
      await run(command(fixture, "publish", 0));
      assert.equal((await adminRead(fixture.listing)).status, 200);
      assert.equal((await adminRead(fixture.content)).status, 200);
      const before = await Promise.all([fixture.listing, fixture.content].map(path => clientRead(path)));
      assert.ok(before.every(result => result.status === 403), "direct anonymous projections remain Worker-only even when published");
      await run(command(fixture, "unpublish", 1));
      const after = await Promise.all([fixture.listing, fixture.content].map(path => clientRead(path)));
      assert.ok(after.every(result => result.status === 403), "direct anonymous collection access remains denied after withdrawal");
    });

    await t.test("ordinary and privileged browser clients cannot create or edit release-only records", async () => {
      const actors = await Promise.all([syntheticUser("student"), syntheticUser("admin"), syntheticUser("super_admin")]);
      const fixture = await seedApproved(actors[1]);
      const data = { synthetic: true };
      const paths = [["libraryReleaseGrants/" + actors[1].uid, "grant"], [fixture.review, "review"],
        [fixture.listing, "listing"], [fixture.content, "reader projection"]];
      for (const [path] of paths) await seed(path, data);
      const failures = [];
      for (const actor of actors) {
        for (const [existing, label] of paths) {
          for (const [path, action] of [[existing, "update"], [existing + "-" + randomUUID(), "create"]]) {
            createdPaths.add(path);
            const result = await put(path, { synthetic: false }, actor.token);
            if (result.status !== 403 || result.data.error?.status !== "PERMISSION_DENIED") {
              failures.push({ label, action, status: result.status });
            }
          }
        }
      }
      assert.deepEqual(failures, [], "release-only records require server-only write rules");
    });
  } finally {
    await Promise.all([...createdPaths].map(erase));
  }
});
