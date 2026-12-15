import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const ui = read("../submit-book.html");
const worker = read("../workers/platform-api/src/index.js");
const reviewPath = "/v1/admin/book-submissions/review";
const origin = "https://library-acceptance.invalid";
const submitter = { uid: "synthetic-creator", email: "synthetic@example.test", profile: { role: "user" } };
const reviewer = { uid: "synthetic-reviewer", profile: { role: "admin" } };
const confirmations = { decision: "approved", rightsConfirmed: true, editorialConfirmed: true };

function segment(source, start, end) {
  const from = source.indexOf(start);
  const until = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && until > from, "Reconcile this fixture with changed application entry points");
  return source.slice(from, until);
}

function harness(t) {
  // Hardware, identity and database transport are isolated. Production or
  // staging addresses, tokens and service accounts are never consulted.
  const docs = new Map();
  const commits = [];
  t.after(() => { docs.clear(); commits.length = 0; });
  const get = key => structuredClone(docs.get(key));
  const create = (key, doc) => {
    assert.match(key, /^bookSubmissions\/synthetic-creator_\d+$/);
    assert.ok(!docs.has(key), "Fixture must not overwrite a record");
    docs.set(key, structuredClone(doc));
  };
  const runTransaction = async (_env, callback) => {
    const staged = [];
    const result = await callback({ get, set: (path, doc) => staged.push([path, structuredClone(doc)]) });
    for (const [key, doc] of staged) {
      assert.match(key, /^(bookSubmissions|books)\/[A-Za-z0-9_-]+$/);
      docs.set(key, doc);
      commits.push(key);
    }
    return result;
  };

  // Run the actual submit event handler with only browser primitives replaced.
  const submitCode = segment(ui, 'submissionForm.addEventListener("submit"', "onAuthStateChanged(auth,user");
  async function submit(attestation) {
    const inputs = {
      title: "Synthetic staging acceptance book", authorName: "Synthetic author",
      contactEmail: submitter.email, category: "general",
      shortDescription: "Synthetic summary", description: "Synthetic description",
      price: "", currency: "NGN", purchasePlatform: "", purchaseUrl: ""
    };
    let handler;
    const result = { style: {} };
    const captureForm = { addEventListener(event, fn) { assert.equal(event, "submit"); handler = fn; }, reset() {} };
    const fields = key => ({ value: inputs[key], checked: key === "freeDistributionAttestation" && attestation });
    new Function("submissionForm", "currentUser", "submitButton", "resultBox", "$", "accessPaid",
      "document", "coverFile", "setDoc", "doc", "db", "serverTimestamp", "coverPreview",
      "updateAccessFields", "console", submitCode)(
      captureForm, submitter, {}, result, fields, { checked: false },
      { querySelectorAll: () => [] }, { files: [] }, create, (_db, collection, id) => collection + "/" + id,
      Object.freeze({}), () => "2026-12-09T00:00:00.000Z", { style: {}, removeAttribute() {} },
      () => {}, { error() {} }
    );
    await handler({ preventDefault() {} });
    return result;
  }

  const auth = {
    "synthetic-creator-fixture": submitter,
    "synthetic-reviewer-fixture": reviewer
  };
  const fetchCode = segment(worker, "export default {", "\n};").slice("export default ".length) + "\n}";
  const helpers = [
    segment(worker, "const json =", "\nfunction corsHeaders"),
    segment(worker, "const clean =", "\n"),
    segment(worker, "const normalized = value => clean(value).toLowerCase();", "\n"),
    segment(worker, "function safeId(", "\n\n"),
    segment(worker, "function requireAdmin(", "\n\n")
  ].join("\n");
  const review = segment(worker, 'if (path === "' + reviewPath + '")', 'if (path === "/v1/admin/external-learning/list")');
  const service = new Function("runTransaction", "auth", "console", helpers +
    "\nconst corsHeaders = () => ({});" +
    "\nasync function route(request, env, path, data) {" +
    "\n if (path !== " + JSON.stringify(reviewPath) + ") throw Error('Unexpected fixture route');" +
    "\n const bearer = request.headers.get('authorization')?.slice(7);" +
    "\n const user = Object.hasOwn(auth, bearer) ? auth[bearer] : null;" +
    "\n if (!user) throw Object.assign(new Error('Fixture identity required'), {status:401});" +
    "\n" + review + "\n}\nreturn (" + fetchCode + ");"
  )(runTransaction, auth, { error() {} });
  function approve(key, identity, data = confirmations) {
    return service.fetch(new Request(origin + reviewPath, {
      method: "POST",
      headers: { "content-type": "application/json", ...(identity ? { authorization: "Bearer " + identity } : {}) },
      body: JSON.stringify({ submissionId: key.slice(key.indexOf("/") + 1), ...data })
    }), Object.freeze({}));
  }

  return { docs, get, submit, approve, commits };
}

test("synthetic staging contract: submit and review without publishing", async t => {
  const api = harness(t);
  assert.match((await api.submit(true)).textContent, /pending private review and has not been published/);
  assert.equal(api.docs.size, 1);
  const [key] = api.docs.keys();
  assert.equal(api.get(key).status, "pending");
  assert.equal(api.get(key).freeDistributionAttestation, true);
  assert.equal((await api.approve(key, null)).status, 401);
  assert.equal((await api.approve(key, "synthetic-creator-fixture")).status, 403);
  assert.equal((await api.approve(key, "synthetic-reviewer-fixture", { ...confirmations, editorialConfirmed:false })).status, 409);
  assert.equal((await api.approve(key, "synthetic-reviewer-fixture", { ...confirmations, rightsConfirmed:false })).status, 409);
  assert.equal(api.get(key).status, "pending");
  assert.deepEqual(api.commits, []);

  const result = await api.approve(key, "synthetic-reviewer-fixture");
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), {
    ok:true, decision:"approved", bookId:null, publicationStatus:"not_published"
  });
  assert.deepEqual(api.commits, [key]);
  assert.equal(api.get(key).status, "approved");
  assert.equal(api.get(key).publicationStatus, "not_published");
  assert.deepEqual(api.get(key).freeBookReview, { editorialConfirmed:true, rightsConfirmed:true });
  assert.equal(api.get(key).reviewedBy, reviewer.uid);
  assert.equal([...api.docs.keys()].filter(k => k.startsWith("books/")).length, 0);
});

test("synthetic staging contract: no consent blocks submission and existing un-attested review", async t => {
  const api = harness(t);
  assert.match((await api.submit(false)).textContent, /permission for free distribution/);
  assert.equal(api.docs.size, 0);
  const key = "bookSubmissions/synthetic-legacy";
  const legacy = { status: "pending", accessType: "free" };
  api.docs.set(key, legacy);
  assert.equal((await api.approve(key, "synthetic-reviewer-fixture")).status, 409);
  assert.deepEqual(api.commits, []);
  assert.deepEqual(api.get(key), legacy);
});
