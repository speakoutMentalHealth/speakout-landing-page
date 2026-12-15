// Unwired adapter for the projected catalogue. Transport methods return JSON
// DTOs (or null for a missing detail/content); transport failures throw.
// The transport remains responsible for checking current publication/access.
const identifier = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}(?![\s\S])/.test(value);
const validText = (value, max, multiline = false) => typeof value === "string" &&
  value.length > 0 && value.length <= max && value === value.trim() &&
  !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value) &&
  (multiline || !/[\r\n\t]/.test(value));

const textFields = { category: 64, readingLevel: 64, subject: 80, shortDescription: 600 };
const listFields = {
  audience: [12, 48], tags: [16, 48], classLevels: [24, 48],
  educationStages: [4, 16, new Set(["nursery", "primary", "secondary", "tertiary"])]
};
const listingKeys = new Set(["id", "title", "author", "accessType", ...Object.keys(textFields),
  ...Object.keys(listFields), "contentTrack", "coverUrl", "featured", "price", "currency", "purchaseUrl", "sourceUrl"]);
const own = (value, field) => Object.hasOwn(value, field);
const shape = (value, keys, required) => value !== null && typeof value === "object" &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
  Reflect.ownKeys(value).every(key => keys.has(key) &&
    own(Object.getOwnPropertyDescriptor(value, key), "value")) &&
  required.every(key => own(value, key));

function httpsUrl(value) {
  if (typeof value !== "string" || value.length > 2048 || /[\s\\?#]/.test(value) || !value.startsWith("https://")) return false;
  try {
    const url = new URL(value);
    return url.href === value && url.origin === "https://" + url.hostname &&
      !url.username && !url.password && url.pathname !== "/";
  } catch { return false; }
}

function listing(value, id) {
  if (!shape(value, listingKeys, ["id", "title", "author", "accessType"]) ||
      !identifier(value.id) || (id !== undefined && value.id !== id) ||
      !validText(value.title, 200) || !validText(value.author, 160) ||
      !["free", "paid"].includes(value.accessType)) return null;
  const copy = { id: value.id, title: value.title, author: value.author, accessType: value.accessType };
  for (const [key, max] of Object.entries(textFields)) {
    if (!own(value, key)) continue;
    if (!validText(value[key], max)) return null;
    copy[key] = value[key];
  }
  for (const [key, [limit, max, allowed]] of Object.entries(listFields)) {
    if (!own(value, key)) continue;
    const entries = value[key];
    if (!Array.isArray(entries) || entries.length === 0 || entries.length > limit) return null;
    const items = [...entries];
    if (!items.every(item => validText(item, max) && (!allowed || allowed.has(item))) ||
        new Set(items).size !== items.length) return null;
    copy[key] = items;
  }
  if (own(value, "contentTrack")) {
    if (!["school-curriculum", "supplementary"].includes(value.contentTrack)) return null;
    copy.contentTrack = value.contentTrack;
  }
  if (own(value, "featured")) {
    if (value.featured !== true) return null;
    copy.featured = true;
  }
  const paid = value.accessType === "paid";
  for (const key of ["coverUrl", "purchaseUrl", "sourceUrl"]) {
    if (!own(value, key)) continue;
    if ((key === "purchaseUrl" && !paid) || (key === "sourceUrl" && paid) || !httpsUrl(value[key])) return null;
    copy[key] = value[key];
  }
  if (own(value, "price") || own(value, "currency")) {
    if (!paid || !own(value, "price") || !own(value, "currency") || !Number.isFinite(value.price) ||
        value.price <= 0 || value.price > 1000000 || typeof value.currency !== "string" ||
        !/^[A-Z]{3}(?![\s\S])/.test(value.currency)) return null;
    copy.price = value.price;
    copy.currency = value.currency;
  }
  return copy;
}

const pageKeys = new Set(["items", "nextCursor"]);
const pageOptions = new Set(["limit", "cursor"]);
const validCursor = value => value === null ||
  (typeof value === "string" && /^[A-Za-z0-9_-]{1,512}(?![\s\S])/.test(value));
const contentKeys = new Set(["id", "chapters"]);
const chapterKeys = new Set(["id", "title", "text"]);

function chapters(value, id) {
  if (!shape(value, contentKeys, ["id", "chapters"]) || value.id !== id ||
      !Array.isArray(value.chapters) || !value.chapters.length || value.chapters.length > 100) return null;
  const seen = new Set();
  const items = [];
  let size = 0;
  for (const chapter of value.chapters) {
    if (!shape(chapter, chapterKeys, ["id", "title", "text"]) || !identifier(chapter.id) ||
        seen.has(chapter.id) || !validText(chapter.title, 200) || !validText(chapter.text, 100000, true)) return null;
    size += chapter.text.length;
    if (size > 600000) return null;
    seen.add(chapter.id);
    items.push({ id: chapter.id, title: chapter.title, text: chapter.text });
  }
  return { id, chapters: items };
}

const available = data => ({ ok: true, data });
const unavailable = reason => ({ ok: false, reason });
const unreachable = Symbol("transport_unavailable");

export function createPublicLibraryAdapter({ transport } = {}) {
  if (!transport || ["list", "details", "freeChapters"].some(method => typeof transport[method] !== "function")) {
    throw new TypeError("An explicit public library transport is required.");
  }
  async function request(method, ...args) {
    try {
      return await transport[method](...args);
    } catch {
      return unreachable;
    }
  }
  async function details(id) {
    if (!identifier(id)) return unavailable("invalid_id");
    const value = await request("details", id);
    if (value === unreachable) return unavailable("transport_unavailable");
    if (value === null) return unavailable("not_found");
    const result = listing(value, id);
    return result ? available(result) : unavailable("invalid_payload");
  }
  return Object.freeze({
    async list(options = {}) {
      if (!shape(options, pageOptions, [])) return unavailable("invalid_page");
      const limit = own(options, "limit") ? options.limit : 24;
      const cursor = own(options, "cursor") ? options.cursor : null;
      if (!Number.isInteger(limit) || limit < 1 || limit > 50 || !validCursor(cursor)) {
        return unavailable("invalid_page");
      }
      const value = await request("list", { limit, cursor });
      if (value === unreachable) return unavailable("transport_unavailable");
      if (!shape(value, pageKeys, ["items", "nextCursor"]) || !Array.isArray(value.items) ||
          value.items.length > limit || !validCursor(value.nextCursor) ||
          (value.nextCursor !== null && (value.nextCursor === cursor || value.items.length === 0))) {
        return unavailable("invalid_payload");
      }
      const seen = new Set();
      const results = [];
      for (const entry of value.items) {
        const result = listing(entry);
        if (!result || seen.has(result.id)) return unavailable("invalid_payload");
        seen.add(result.id);
        results.push(result);
      }
      return available({ items: results, nextCursor: value.nextCursor });
    },
    details,
    async freeChapters(id) {
      const current = await details(id);
      if (!current.ok) return current;
      if (current.data.accessType !== "free") return unavailable("not_free");
      const value = await request("freeChapters", id);
      if (value === unreachable) return unavailable("transport_unavailable");
      if (value === null) return unavailable("chapters_unavailable");
      const result = chapters(value, id);
      return result ? available(result) : unavailable("invalid_payload");
    }
  });
}
