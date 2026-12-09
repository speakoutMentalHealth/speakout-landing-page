import test from "node:test";
import assert from "node:assert/strict";
import { createPublicLibraryAdapter } from "../js/public-library-data.mjs";

const id = "History_ID-004";
const book = { id, title: "Synthetic guide", author: "QA Author", accessType: "free",
  educationStages: ["primary"], coverUrl: "https://assets.example.test/synthetic.webp" };
const body = { id, chapters: [{ id: "ch_01", title: "First", text: "Plain text.\n\nSecond paragraph." }] };

function setup(overrides = {}) {
  const calls = [];
  const adapter = createPublicLibraryAdapter({ transport: {
    list: async () => { calls.push(["list"]); return [book]; },
    details: async key => { calls.push(["details", key]); return key === id ? book : null; },
    freeChapters: async key => { calls.push(["freeChapters", key]); return key === id ? body : null; },
    legacy: () => assert.fail("No alternate transport is allowed."),
    ...overrides
  }});
  return { adapter, calls };
}
const missing = reason => ({ ok: false, reason });

test("requires an explicit configured transport", () => {
  assert.throws(() => createPublicLibraryAdapter(), TypeError);
  assert.throws(() => createPublicLibraryAdapter({ transport: { list() {} } }), TypeError);
});

test("lists and reads projected data, retaining historic exact IDs, chapter order and plain text", async () => {
  const { adapter, calls } = setup();
  const all = await adapter.list();
  assert.deepEqual(all, { ok: true, data: [book] });
  all.data[0].educationStages.push("secondary");
  assert.deepEqual(await adapter.details(id), { ok: true, data: book });
  assert.deepEqual(book.educationStages, ["primary"]);
  assert.deepEqual(await adapter.freeChapters(id), { ok: true, data: body });
  assert.deepEqual(calls, [["list"], ["details", id], ["details", id], ["freeChapters", id]]);
  assert.deepEqual(await setup({ list: () => [] }).adapter.list(), { ok: true, data: [] });
});

test("rejects invalid IDs before transport and never substitutes other IDs on a miss", async () => {
  const { adapter, calls } = setup();
  for (const invalid of [id + "\n", " " + id, "../book", id + "/chapter", "", null]) {
    assert.deepEqual(await adapter.details(invalid), missing("invalid_id"));
    assert.deepEqual(await adapter.freeChapters(invalid), missing("invalid_id"));
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(await adapter.freeChapters(id.toLowerCase()), missing("not_found"));
  assert.deepEqual(calls, [["details", id.toLowerCase()]]);
});

test("rejects malformed and unexpected listing fields as a whole", async () => {
  for (const unexpected of [
    { chapters: [] }, { status: "published" }, { authorEmail: "nobody@example.test" },
    { readingLevel: null }, { title: " " }, { educationStages: Array(1) }, { accessType: "unknown" },
    { purchaseUrl: "https://seller.example.test/books/title" },
    { coverUrl: "https://person@assets.example.test/synthetic.webp" },
    { coverUrl: "https://assets.example.test/synthetic.webp?secret=1" }
  ]) {
    const invalid = { ...book, ...unexpected };
    const { adapter, calls } = setup({ details: () => invalid, list: () => [book, invalid] });
    assert.deepEqual(await adapter.list(), missing("invalid_payload"));
    assert.deepEqual(await adapter.freeChapters(id), missing("invalid_payload"));
    assert.deepEqual(calls, []);
  }
  assert.deepEqual(await setup({ list: () => [book, book] }).adapter.list(), missing("invalid_payload"));
  assert.deepEqual(await setup({ details: () => ({...book, id: "Different"}) }).adapter.details(id), missing("invalid_payload"));
});

test("displays approved paid listing metadata without requesting text", async () => {
  const paid = { ...book, accessType: "paid", price: 1200, currency: "NGN",
    purchaseUrl: "https://seller.example.test/books/title" };
  const { adapter, calls } = setup({ details: () => paid });
  assert.deepEqual(await adapter.details(id), { ok: true, data: paid });
  assert.deepEqual(await adapter.freeChapters(id), missing("not_free"));
  assert.deepEqual(calls, []);
});

test("distinguishes missing chapters, malformed content, and network failure", async () => {
  assert.deepEqual(await setup({ freeChapters: () => null }).adapter.freeChapters(id), missing("chapters_unavailable"));
  for (const invalid of [
    { ...body, id: "Wrong_ID" }, { ...body, chapters: [] }, { ...body, revisionId: "internal" },
    { ...body, chapters: [body.chapters[0], body.chapters[0]] },
    { ...body, chapters: [{ ...body.chapters[0], notes: "not public" }] },
    { ...body, chapters: [{ ...body.chapters[0], text: { html: "<b>invalid</b>" } }] }
  ]) {
    assert.deepEqual(await setup({ freeChapters: () => invalid }).adapter.freeChapters(id), missing("invalid_payload"));
  }
  const error = () => { throw new Error("Never expose raw staging errors."); };
  const { adapter } = setup({ list: error, details: error, freeChapters: error });
  assert.deepEqual(await adapter.list(), missing("transport_unavailable"));
  assert.deepEqual(await adapter.freeChapters(id), missing("transport_unavailable"));
  assert.deepEqual(await setup({ freeChapters: error }).adapter.freeChapters(id), missing("transport_unavailable"));
});
