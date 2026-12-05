import assert from "node:assert/strict";
import test from "node:test";
import { studentOpportunityRoute } from "../workers/platform-api/src/student-opportunities.js";
import { starterOpportunities } from "../workers/platform-api/src/student-opportunity-starter.js";
import { memoryStore } from "./exams-fixture.mjs";

const draft = {
  title: "Synthetic scholarship", organisation: "Example provider", category: "scholarship",
  eligibility: "Example criteria for a test fixture", deadline: "2030-06-30",
  sourceUrl: "https://example.org/source", applicationUrl: "https://example.org/apply"
};

async function fixture() {
  const store = memoryStore();
  await store.set("users/publisher", { role: "admin", status: "approved" });
  let clock = Date.parse("2030-06-29T00:00:00Z");
  const admin = { uid: "publisher", profile: { role: "admin" } };
  const run = (action, data = {}, user = action === "public" ? null : admin) =>
    studentOpportunityRoute({ ...store, action, data, user, now: () => clock });
  return { ...store, run, advance: time => { clock = Date.parse(time); } };
}

test("only verified published opportunities appear and are hidden at the WAT deadline", async () => {
  const f = await fixture();
  const { id, revision } = await f.run("save", draft);
  assert.deepEqual((await f.run("public")).listings, []);
  await assert.rejects(f.run("publish", { id, revision }), { status: 409 });
  const published = await f.run("publish", { id, revision, confirmVerification: true });
  assert.equal(published.status, "published");
  const [row] = (await f.run("public")).listings;
  assert.equal(row.id, id);
  assert.equal(row.applicationUrl, draft.applicationUrl);
  assert.equal(row.eligibility, draft.eligibility);
  assert.ok(row.verifiedAt);
  assert.ok(!Object.hasOwn(row, "verifiedBy"));
  assert.deepEqual((await f.run("public", { category: "internship" })).listings, []);
  f.advance("2030-06-30T22:59:59Z");
  assert.equal((await f.run("public")).listings.length, 1);
  f.advance("2030-06-30T23:00:00Z");
  assert.deepEqual((await f.run("public")).listings, []);
});

test("invalid sources and dates, unauthorised actors and stale writes are rejected", async () => {
  const f = await fixture();
  await assert.rejects(f.run("save", { ...draft, applicationUrl: "javascript:alert(1)" }), { status: 400 });
  await assert.rejects(f.run("save", { ...draft, deadline: "2030-02-30" }), { status: 400 });
  await assert.rejects(f.run("list", {}, { uid: "teacher", profile: { role: "teacher" } }), { status: 403 });
  const { id, revision } = await f.run("save", draft);
  await assert.rejects(f.run("publish", { id, revision: 0, confirmVerification: true }), { status: 409 });
  await f.set("users/publisher", { role: "admin", status: "suspended" });
  await assert.rejects(f.run("publish", { id, revision, confirmVerification: true }), { status: 403 });
});

test("withdrawal removes the listing and preserves its publication history", async () => {
  const f = await fixture();
  const saved = await f.run("save", draft);
  const live = await f.run("publish", { ...saved, confirmVerification: true });
  const withdrawn = await f.run("withdraw", live);
  assert.equal(withdrawn.status, "withdrawn");
  assert.deepEqual((await f.run("public")).listings, []);
  assert.equal((await f.get("studentOpportunities/" + live.id + "/history/2")).action, "publish");
  assert.equal((await f.get("studentOpportunities/" + live.id + "/history/3")).action, "withdraw");
});


test("provider timed deadlines expire at the stated WAT minute, including midnight", async () => {
  const f = await fixture();
  for (const invalid of ["24:00","12:60","noon",12]) {
    await assert.rejects(f.run("save", { ...draft, deadlineWAT: invalid }), { status: 400 });
  }
  const saved = await f.run("save", { ...draft, deadlineWAT: "12:00" });
  await f.run("publish", { ...saved, confirmVerification: true });
  f.advance("2030-06-30T10:59:59Z");
  const [row] = (await f.run("public")).listings;
  assert.equal(row.deadlineWAT, "12:00");
  assert.equal(row.deadlineAt, Date.parse("2030-06-30T11:00:00Z"));
  f.advance("2030-06-30T11:00:00Z");
  assert.deepEqual((await f.run("public")).listings, []);
  const midnight = await f.run("save", { ...draft, deadlineWAT: "00:00" });
  await assert.rejects(f.run("publish", { ...midnight, confirmVerification: true }), { status: 409 });
});


test("starter publication is admin-confirmed, bounded, repeatable and never restores withdrawn records", async () => {
  const f = await fixture();
  f.advance("2026-12-04T06:00:00Z");
  const preview = await f.run("starter-preview");
  assert.equal(preview.listings.length, 24);
  const reviewedIds = preview.listings.map(row => row.id);
  await assert.rejects(f.run("publish-starter"), { status: 409 });
  await assert.rejects(f.run("publish-starter", { confirmVerification: true, reviewedIds }, { uid: "student", profile: { role: "student" } }), { status: 403 });
  await assert.rejects(f.run("publish-starter", { confirmVerification: true }), { status: 400 });
  await assert.rejects(f.run("publish-starter", { confirmVerification: true, reviewedIds: ["unknown"] }), { status: 400 });
  await assert.rejects(f.run("publish-starter", { confirmVerification: true, reviewedIds: [reviewedIds[0], reviewedIds[0]] }), { status: 400 });
  assert.equal((await f.run("public")).listings.length, 0);
  const batch = await f.run("publish-starter", { confirmVerification: true, reviewedIds });
  assert.equal(batch.published.length, 24);
  assert.equal((await f.run("public")).listings.length, 24);
  const id = batch.published[0];
  assert.equal((await f.get("studentOpportunities/" + id + "/history/1")).action, "publish-starter");
  await f.run("withdraw", { id, revision: 1 });
  const repeated = await f.run("publish-starter", { confirmVerification: true, reviewedIds });
  assert.equal(repeated.published.length, 0);
  assert.equal((await f.run("public")).listings.length, 23);
});

test("starter batch skips expired items and existing application links", async () => {
  const f = await fixture();
  f.advance("2026-12-08T00:00:00Z");
  const preview = (await f.run("starter-preview")).listings;
  assert.equal(preview.length, 23);
  await f.run("save", { ...preview[0], id: undefined });
  const result = await f.run("publish-starter", { confirmVerification: true, reviewedIds: starterOpportunities.map(row => row.id) });
  assert.equal(result.published.length, 22);
  assert.equal(result.skipped.length, 2);
  assert.ok(result.skipped.some(row => row.reason === "expired"));
  assert.ok(result.skipped.some(row => row.reason === "existing"));
});

test("selected replenishment records alone can be published and an unapproved actor cannot publish", async () => {
  const f = await fixture();
  f.advance("2026-12-04T06:00:00Z");
  const reviewedIds = ["femi-bewaji-2027", "europubhealth-2027"];
  await f.set("users/publisher", { role: "admin", status: "pending" });
  await assert.rejects(f.run("publish-starter", { confirmVerification: true, reviewedIds }), { status: 403 });
  await f.set("users/publisher", { role: "admin", status: "approved" });
  const result = await f.run("publish-starter", { confirmVerification: true, reviewedIds, eligibility: "untrusted override" });
  assert.deepEqual(new Set(result.published), new Set(reviewedIds));
  const published = (await f.run("public")).listings;
  assert.equal(published.length, 2);
  assert.ok(published.every(row => row.eligibility !== "untrusted override"));
  assert.ok(!published.some(row => row.id === "total-nmss-2026"));
});
