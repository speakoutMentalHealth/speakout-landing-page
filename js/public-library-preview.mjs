import { createPublicLibraryAdapter } from "./public-library-data.mjs";

// Replaced only in a separate, local synthetic preview build. Never derive this
// value from URL state or persist it in browser storage.
const PREVIEW_BUILD = null;
const fixturePrefix = "/__projected-library-fixture__";
const maxResponseBytes = 2500000;

async function parseBounded(response) {
  if (!response.body) throw new Error("Missing preview response body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) throw new Error("Oversized preview response");
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export function createPreviewLibrary({ build, pageOrigin, fetcher } = {}) {
  if (build === null || build === undefined) return null;
  // The synthetic preview is restricted to an explicitly declared loopback
  // origin. An invalid enabled build stops; it cannot fall through to legacy.
  if (build.kind !== "synthetic-library-preview" || build.origin !== pageOrigin ||
      !/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}(?![\s\S])/.test(pageOrigin) ||
      typeof fetcher !== "function") throw new Error("Invalid projected library preview build");
  async function request(path, allowMissing) {
    const response = await fetcher(build.origin + fixturePrefix + path, {
      credentials: "omit", cache: "no-store", redirect: "error", headers: { accept: "application/json" }
    });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") || "")) {
      throw new Error("Projected library preview unavailable");
    }
    return parseBounded(response);
  }
  const adapter = createPublicLibraryAdapter({ transport: {
    list: ({ limit }) => request("/books?limit=" + limit, false),
    details: id => request("/books/" + encodeURIComponent(id), true),
    freeChapters: id => request("/books/" + encodeURIComponent(id) + "/chapters", true)
  }});
  return Object.freeze({
    // Search is global across this complete bounded synthetic dataset, never
    // partial, infinite, or implicitly paged. This isn't a production search.
    async catalogue() {
      const page = await adapter.list({ limit: 24, cursor: null });
      if (!page.ok) return page;
      return page.data.nextCursor === null ? { ok: true, data: page.data.items } :
        { ok: false, reason: "fixture_not_complete" };
    },
    details: adapter.details,
    freeChapters: adapter.freeChapters
  });
}

export function previewLibrary() {
  return createPreviewLibrary({ build: PREVIEW_BUILD, pageOrigin: location.origin, fetcher: fetch });
}
