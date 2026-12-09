import test from "node:test";
import assert from "node:assert/strict";
import { createPublicLibraryAdapter } from "../js/public-library-data.mjs";

const id = "History_ID-004";
const book = { id, title: "Synthetic guide", author: "QA Author", accessType: "free",
  educationStages: ["primary"], coverUrl: "https://assets.example.test/synthetic.webp" };
const body = { id, chapters: [{ id: "ch_01", title: "First", text: "Plain text.\n\nSecond paragraph." }] };

const page = (items, nextCursor = null) => ({ items, nextCursor });

function setup(overrides = {}) {
  const calls = [];
  const adapter = createPublicLibraryAdapter({ transport: {
    list: async options => { calls.push(["list", options]); return page([book]); },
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
  assert.deepEqual(all, { ok: true, data: page([book]) });
  all.data.items[0].educationStages.push("secondary");
  assert.deepEqual(await adapter.details(id), { ok: true, data: book });
  assert.deepEqual(book.educationStages, ["primary"]);
  assert.deepEqual(await adapter.freeChapters(id), { ok: true, data: body });
  assert.deepEqual(calls, [["list", { limit: 24, cursor: null }], ["details", id], ["details", id], ["freeChapters", id]]);
  assert.deepEqual(await setup({ list: () => page([]) }).adapter.list(), { ok: true, data: page([]) });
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
    const { adapter, calls } = setup({ details: () => invalid, list: () => page([book, invalid]) });
    assert.deepEqual(await adapter.list(), missing("invalid_payload"));
    assert.deepEqual(await adapter.freeChapters(id), missing("invalid_payload"));
    assert.deepEqual(calls, []);
  }
  assert.deepEqual(await setup({ list: () => page([book, book]) }).adapter.list(), missing("invalid_payload"));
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

test("one bounded page per explicit request, with cursor validation in both directions", async () => {
  const calls = [];
  const { adapter } = setup({ list: options => {
    calls.push(options);
    return page([book], options.cursor === null ? "Page_2-Token" : null);
  } });
  assert.deepEqual(await adapter.list({limit: 1}), { ok: true, data: page([book], "Page_2-Token") });
  assert.deepEqual(calls, [{ limit: 1, cursor: null }]);
  assert.deepEqual(await adapter.list({limit: 50, cursor: "Page_2-Token"}), { ok: true, data: page([book]) });
  for (const options of [{limit: 0}, {limit: 51}, {limit: 1.2}, {limit: "24"}, null,
    {cursor: ""}, {cursor: "a\n"}, {cursor: "base64="}, {cursor: "a".repeat(513)}, {extras: true}]) {
    assert.deepEqual(await adapter.list(options), missing("invalid_page"));
  }
  assert.equal(calls.length, 2);

  for (const response of [[book], page([book, {...book, id: "Other"}]), page([book], "loop"),
    page([book], "bad cursor"), page([book], "a".repeat(513)), page([], "nonterminal"),
    {...page([book]), totalCount: 1}, {items: [book]}]) {
    assert.deepEqual(await setup({list: () => response}).adapter.list({limit: 1, cursor: "loop"}),
      missing("invalid_payload"));
  }
});

test("an approved free external source is an explicit action, not a redirect or chapter fallback", async () => {
  const sourceUrl = "https://reading.example.test/books/guide";
  const external = {...book, sourceUrl};
  const { adapter, calls } = setup({details: () => external, freeChapters: key => {
    calls.push(["freeChapters", key]);
    return null;
  }});
  assert.deepEqual(await adapter.details(id), {ok: true, data: external});
  assert.deepEqual(calls, []);
  assert.deepEqual(await adapter.freeChapters(id), missing("chapters_unavailable"));
  assert.deepEqual(calls, [["freeChapters", id]]);
  for (const bad of ["http://reading.example.test/books/guide", sourceUrl + "#part",
    sourceUrl + "?token=private", sourceUrl + "\n", "https://reading.example.test:443/books/guide"]) {
    assert.deepEqual(await setup({details: () => ({...external, sourceUrl: bad})}).adapter.details(id),
      missing("invalid_payload"));
  }
  assert.deepEqual(await setup({details: () => ({...external, accessType: "paid"})}).adapter.details(id),
    missing("invalid_payload"));
});
