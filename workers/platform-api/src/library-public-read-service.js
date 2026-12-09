// Unwired, read-only service. The sole writer is the trusted atomic publication
// lifecycle; separate storage rules must disallow direct client writes. Never
// point this service at manuscript, entitlement, editorial, or legacy records.
const LISTINGS = "libraryPublicBooks";
const POINTERS = "libraryPublicationPointers";
const CONTENT = "libraryPublicContent";
const BOOK_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}(?![\s\S])/;
const CURSOR = /^p1(?:[0-9a-f]{2}){1,128}(?![\s\S])/;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const STAGES = new Set(["nursery", "primary", "secondary", "tertiary"]);
const TRACKS = new Set(["school-curriculum", "supplementary"]);
const textFields = { category: 64, readingLevel: 64, subject: 80, shortDescription: 600 };
const listFields = {
  audience: [12, 48], tags: [16, 48], classLevels: [24, 48], educationStages: [4, 16, STAGES]
};
const listingFields = new Set(["id", "title", "author", "accessType", ...Object.keys(textFields),
  ...Object.keys(listFields), "contentTrack", "featured", "coverUrl", "purchaseUrl", "sourceUrl", "price", "currency"]);
const chapterFields = new Set(["id", "title", "text"]);
const artifactFields = new Set(["id", "chapters"]);
const optionsFields = new Set(["cursor", "limit"]);
const rowFields = new Set(["id", "data"]);
const bytes = value => new TextEncoder().encode(JSON.stringify(value)).byteLength;
const limits = Object.freeze({ document: 800000, listing: 18000, page: 910000 });
const has = (value, key) => Object.hasOwn(value, key);
const idOk = id => typeof id === "string" && BOOK_ID.test(id);

function record(value) {
  return !!value && typeof value === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}
function shape(value, keys, required = []) {
  return record(value) && Reflect.ownKeys(value).every(key => keys.has(key) &&
    "value" in Object.getOwnPropertyDescriptor(value, key)) && required.every(key => has(value, key));
}
function plain(value, max, multiline = false) {
  return typeof value === "string" && value.length > 0 && value.length <= max &&
    value === value.trim() && !CONTROL.test(value) && (multiline || !/[\r\n\t]/.test(value));
}
function httpsUrl(value) {
  if (typeof value !== "string" || value.length > 2048 || !value.startsWith("https://") ||
      /[\s\\?#]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.href === value && url.origin === "https://" + url.hostname &&
      !url.username && !url.password && url.pathname !== "/";
  } catch { return false; }
}
function cursorFor(id) {
  return "p1" + Array.from(id, char => char.charCodeAt(0).toString(16).padStart(2, "0")).join("");
}
function cursorId(token) {
  if (typeof token !== "string" || !CURSOR.test(token)) return null;
  const id = String.fromCharCode(...token.slice(2).match(/../g).map(part => parseInt(part, 16)));
  return idOk(id) && cursorFor(id) === token ? id : null;
}
function problem(code, status, message) {
  return Object.assign(new Error(message), { code, status });
}
const invalidId = () => problem("INVALID_LIBRARY_ID", 400, "Invalid library book identifier.");
const invalidPage = () => problem("INVALID_LIBRARY_PAGE", 400, "Invalid library page.");
const unavailable = () => problem("PUBLIC_LIBRARY_UNAVAILABLE", 503, "Public library is temporarily unavailable.");

function copyListing(value, expectedId, sourceApproval) {
  if (!shape(value, listingFields, ["id", "title", "author", "accessType"]) ||
      value.id !== expectedId || !plain(value.title, 200) || !plain(value.author, 160) ||
      !["free", "paid"].includes(value.accessType)) return null;
  const paid = value.accessType === "paid";
  const dto = { id: expectedId, title: value.title, author: value.author, accessType: value.accessType };
  for (const [key, max] of Object.entries(textFields)) {
    if (!has(value, key)) continue;
    if (!plain(value[key], max)) return null;
    dto[key] = value[key];
  }
  for (const [key, [count, max, allowed]] of Object.entries(listFields)) {
    if (!has(value, key)) continue;
    if (!Array.isArray(value[key]) || !value[key].length || value[key].length > count) return null;
    const items = Array.from(value[key]);
    if (items.some(item => !plain(item, max) || (allowed && !allowed.has(item))) ||
        new Set(items).size !== items.length) return null;
    dto[key] = items;
  }
  if (has(value, "contentTrack")) {
    if (!TRACKS.has(value.contentTrack)) return null;
    dto.contentTrack = value.contentTrack;
  }
  if (has(value, "featured")) {
    if (value.featured !== true) return null;
    dto.featured = true;
  }
  if (has(value, "coverUrl")) {
    if (!httpsUrl(value.coverUrl)) return null;
    dto.coverUrl = value.coverUrl;
  }
  if (has(value, "purchaseUrl")) {
    if (!paid || !httpsUrl(value.purchaseUrl)) return null;
    dto.purchaseUrl = value.purchaseUrl;
  }
  if (has(value, "sourceUrl")) {
    if (paid || !httpsUrl(value.sourceUrl)) return null;
    if (sourceApproval.has(value.sourceUrl)) dto.sourceUrl = value.sourceUrl;
  }
  if (has(value, "price") || has(value, "currency")) {
    if (!paid || !has(value, "price") || !has(value, "currency") || !Number.isFinite(value.price) ||
        value.price <= 0 || value.price > 1000000 || typeof value.currency !== "string" ||
        !/^[A-Z]{3}(?![\s\S])/.test(value.currency)) return null;
    dto.price = value.price;
    dto.currency = value.currency;
  }
  return bytes(dto) <= limits.listing ? dto : null;
}

function copyChapters(value, id) {
  if (!shape(value, artifactFields, ["id", "chapters"]) || value.id !== id ||
      !Array.isArray(value.chapters) || value.chapters.length < 1 || value.chapters.length > 100) return null;
  let length = 0;
  const chapters = [], seen = new Set();
  for (const chapter of value.chapters) {
    if (!shape(chapter, chapterFields, ["id", "title", "text"]) || !idOk(chapter.id) ||
        seen.has(chapter.id) || !plain(chapter.title, 200) || !plain(chapter.text, 100000, true)) return null;
    length += chapter.text.length;
    if (length > 600000) return null;
    seen.add(chapter.id);
    chapters.push({ id: chapter.id, title: chapter.title, text: chapter.text });
  }
  const dto = { id, chapters };
  return bytes(dto) <= limits.document ? dto : null;
}

function currentPointer(pointer, id) {
  return record(pointer) && ["bookId", "revisionId", "version", "status", "accessType"].every(key =>
    has(pointer, key) && "value" in Object.getOwnPropertyDescriptor(pointer, key)) &&
    pointer.bookId === id && idOk(pointer.revisionId) && Number.isSafeInteger(pointer.version) &&
    pointer.version > 0 && pointer.status === "published" && ["free", "paid"].includes(pointer.accessType);
}

// The trusted query MUST use document ID (__name__) ASC, after the supplied ID
// exclusively, with the given database LIMIT, never a client-provided field or
// an unbounded collection scan. Allowed IDs are ASCII: JS relational string
// order matches UTF-8 byte order for this set and the shared collection prefix
// in Firestore document names. The service validates returned order and shapes,
// but cannot itself enforce the remote query implementation or refresh its data.
// withReadSnapshot MUST supply one freshly opened consistent read-only snapshot
// per call (no cross-request cache), resolving null for missing documents.
// Publish/unpublish atomically replaces/deletes listing/content and pointer;
// the artifacts lack revision IDs and rely on that exclusive writer invariant.
// A future HTTP route MUST prevent caches from replaying previous data (e.g.
// Cache-Control: no-store, including errors, and no Cloudflare Cache API).
export function createPublicLibraryReadService({
  queryPublicListings, withReadSnapshot, approvedFreeSourceUrls = []
} = {}) {
  if (typeof queryPublicListings !== "function" || typeof withReadSnapshot !== "function" ||
      !Array.isArray(approvedFreeSourceUrls) || approvedFreeSourceUrls.some(url => !httpsUrl(url))) {
    throw new TypeError("Trusted public library read dependencies are required.");
  }
  const sourceApproval = new Set(approvedFreeSourceUrls);

  async function list(options = {}) {
    if (!shape(options, optionsFields)) throw invalidPage();
    const limit = has(options, "limit") ? options.limit : 24;
    const cursor = has(options, "cursor") ? options.cursor : null;
    const after = cursor === null ? null : cursorId(cursor);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50 || (cursor !== null && after === null)) {
      throw invalidPage();
    }
    try {
      const rows = await queryPublicListings({ collection: LISTINGS, orderBy: "__name__",
        startAfter: after, limit: limit + 1 });
      if (!Array.isArray(rows) || rows.length > limit + 1) throw unavailable();
      const items = [];
      let previous = after;
      for (const row of rows) {
        if (!shape(row, rowFields, ["id", "data"]) || !idOk(row.id) ||
            (previous !== null && row.id <= previous)) throw unavailable();
        previous = row.id;
        const projected = copyListing(row.data, row.id, sourceApproval);
        if (!projected) throw unavailable();
        if (items.length < limit) items.push(projected);
      }
      const nextCursor = rows.length > limit ? cursorFor(items[items.length - 1].id) : null;
      const page = { items, nextCursor };
      if (bytes(page) > limits.page) throw unavailable();
      return page;
    } catch { throw unavailable(); }
  }

  async function pointRead(id, chapters) {
    if (!idOk(id)) throw invalidId();
    try {
      return await withReadSnapshot(async snapshot => {
        const pointer = await snapshot.get(POINTERS + "/" + id);
        if (!currentPointer(pointer, id) || (chapters && pointer.accessType !== "free")) return null;
        const listing = copyListing(await snapshot.get(LISTINGS + "/" + id), id, sourceApproval);
        if (!listing || listing.accessType !== pointer.accessType) return null;
        if (!chapters) return listing;
        return copyChapters(await snapshot.get(CONTENT + "/" + id), id);
      });
    } catch { throw unavailable(); }
  }

  return Object.freeze({ list, details: id => pointRead(id, false), freeChapters: id => pointRead(id, true) });
}
