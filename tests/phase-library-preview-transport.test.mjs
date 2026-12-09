import test from "node:test";
import assert from "node:assert/strict";
import { createPreviewLibrary, previewLibrary } from "../js/public-library-preview.mjs";

const origin = "http://127.0.0.1:8725";
const build = { kind: "synthetic-library-preview", origin };
const row = { id: "Historical-01", title: "Fixture", author: "QA", accessType: "free" };
const response = data => Response.json(data);
const fresh = fetcher => createPreviewLibrary({ build, pageOrigin: origin, fetcher });
const fail = reason => ({ ok: false, reason });

test("default build remains off and invalid activated origins stop", () => {
  let count = 0;
  const fetcher = () => { count += 1; };
  assert.equal(createPreviewLibrary({ build: null, pageOrigin: origin, fetcher }), null);
  assert.throws(() => createPreviewLibrary({ build, pageOrigin: "https://example.test", fetcher }), /Invalid/);
  globalThis.location = { origin, search: "?preview=1&projection=1" };
  const original = globalThis.fetch;
  try { globalThis.fetch = fetcher; assert.equal(previewLibrary(), null); }
  finally { globalThis.fetch = original; delete globalThis.location; }
  assert.equal(count, 0);
});

test("complete collection is one bounded synthetic read, with no credentials, cache, or redirects", async () => {
  const calls = [];
  const adapter = fresh((url, opts) => {
    calls.push([url, opts]);
    return response({ items: [row], nextCursor: null });
  });
  assert.deepEqual(await adapter.catalogue(), { ok: true, data: [row] });
  assert.deepEqual(calls, [[origin + "/__projected-library-fixture__/books?limit=24", {
    credentials: "omit", cache: "no-store", redirect: "error", headers: { accept: "application/json" }
  }]]);
  let requests = 0;
  const paginated = fresh(() => { requests++; return response({ items: [row], nextCursor: "Next" }); });
  assert.deepEqual(await paginated.catalogue(), fail("fixture_not_complete"));
  assert.equal(requests, 1);
});

test("transport rejects unexpectedly large or invalid media before it can become catalogue content", async () => {
  assert.deepEqual(await fresh(() => new Response("fake", { headers: { "content-type": "text/html" } })).catalogue(),
    fail("transport_unavailable"));
  assert.deepEqual(await fresh(() => response("x".repeat(2500001))).catalogue(), fail("transport_unavailable"));
});

test("missing projected book does not consult alternate paths or content", async () => {
  const calls = [];
  const adapter = fresh(url => { calls.push(url); return new Response("", { status: 404 }); });
  assert.deepEqual(await adapter.freeChapters(row.id), fail("not_found"));
  assert.deepEqual(calls, [origin + "/__projected-library-fixture__/books/" + row.id]);
});
