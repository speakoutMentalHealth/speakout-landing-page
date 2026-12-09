// These functions project immutable, server-assembled JSON records. Never call them
// on request bodies or treat their return value as authorization. The caller must
// resolve the current publication pointer from trusted storage on every read and
// keep review and publication records bound to the same immutable revision.
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}(?![\s\S])/;
const TEXT_CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const URL_BAD_CHARS = /[\s\\?#]/;
const STAGES = new Set(["nursery", "primary", "secondary", "tertiary"]);
const TRACKS = new Set(["school-curriculum", "supplementary"]);

function record(value) {
  if (!value || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function own(object, key) {
  return Object.hasOwn(object, key) ? object[key] : undefined;
}

function identifier(value) {
  return typeof value === "string" && IDENTIFIER.test(value);
}

function plain(value, max, multiline = false) {
  if (typeof value !== "string" || value.length > max || TEXT_CONTROLS.test(value)) return "";
  if (!multiline && /[\r\n\t]/.test(value)) return "";
  return value.trim();
}

function texts(value, limit, max, allowed = null) {
  if (!Array.isArray(value) || value.length > limit) return [];
  return [...new Set(value.map(item => plain(item, max))
    .filter(item => item && (!allowed || allowed.has(item))))];
}

// Exact URL approval comes from server-owned policy, never document metadata.
// No query, fragment, userinfo, alternate ports, or opaque/relative targets.
function approvedHttps(value, allowlist) {
  if (typeof value !== "string" || value.length > 2048 || URL_BAD_CHARS.test(value) ||
      !value.startsWith("https://") || !Array.isArray(allowlist) || !allowlist.includes(value)) return "";
  try {
    const url = new URL(value);
    if (url.href !== value || url.origin !== "https://" + url.hostname ||
        url.username || url.password || url.pathname === "/") return "";
    return url.href;
  } catch {
    return "";
  }
}

function currentRelease(input) {
  if (!record(input)) return null;
  const bookId = own(input, "bookId");
  const revisionId = own(input, "revisionId");
  const review = own(input, "review");
  const publication = own(input, "publication");
  const metadata = own(input, "metadata");
  if (!identifier(bookId) || !identifier(revisionId) ||
      !record(review) || !record(publication) || !record(metadata)) return null;
  const accessType = own(metadata, "accessType");
  if (accessType !== "free" && accessType !== "paid") return null;
  const binds = item => own(item, "bookId") === bookId &&
    own(item, "revisionId") === revisionId && own(item, "accessType") === accessType;
  const clinical = own(review, "clinicalReview");
  const clinicalRequired = own(review, "clinicalReviewRequired");
  if (!binds(review) || !binds(publication) || own(publication, "status") !== "published" ||
      own(review, "editorialReviewed") !== true || own(review, "rightsReviewed") !== true ||
      typeof clinicalRequired !== "boolean" ||
      (clinical !== "approved" && (clinicalRequired || clinical !== "not_required"))) return null;
  return { bookId, revisionId, accessType, metadata };
}

// Output strings are display text, never HTML. Optional fields are omitted when
// malformed, and the public ID comes from the trusted record key.
export function projectPublicLibraryListing(input, policy = {}) {
  const release = currentRelease(input);
  if (!release || !record(policy)) return null;
  const { bookId, accessType, metadata } = release;
  const title = plain(own(metadata, "title"), 200);
  const author = plain(own(metadata, "author"), 160);
  if (!title || !author) return null;
  const listing = { id: bookId, title, author, accessType };
  for (const [key, max] of [["category", 64], ["readingLevel", 64], ["subject", 80], ["shortDescription", 600]]) {
    const value = plain(own(metadata, key), max);
    if (value) listing[key] = value;
  }
  const track = own(metadata, "contentTrack");
  if (TRACKS.has(track)) listing.contentTrack = track;
  for (const [key, limit, max, allowed] of [
    ["audience", 12, 48], ["tags", 16, 48], ["classLevels", 24, 48], ["educationStages", 4, 16, STAGES]
  ]) {
    const raw = own(metadata, key);
    const values = texts(key === "audience" && typeof raw === "string" ? [raw] : raw, limit, max, allowed);
    if (values.length) listing[key] = values;
  }
  const coverUrl = approvedHttps(own(metadata, "coverUrl"), own(policy, "coverUrls"));
  if (coverUrl) listing.coverUrl = coverUrl;
  if (own(metadata, "featured") === true) listing.featured = true;

  if (accessType === "free") {
    const sourceUrl = approvedHttps(own(metadata, "sourceUrl"), own(policy, "sourceUrls"));
    if (sourceUrl) listing.sourceUrl = sourceUrl;
  }
  if (accessType === "paid") {
    const price = own(metadata, "price");
    const currency = own(metadata, "currency");
    if (typeof price === "number" && Number.isFinite(price) && price > 0 && price <= 1000000 &&
        typeof currency === "string" && /^[A-Z]{3}(?![\s\S])/.test(currency)) {
      listing.price = price;
      listing.currency = currency;
    }
    const purchaseUrl = approvedHttps(own(metadata, "purchaseUrl"), own(policy, "sellerUrls"));
    if (purchaseUrl) listing.purchaseUrl = purchaseUrl;
  }
  return listing;
}

// Content is a separate result and requires an explicit, revision-bound,
// free plain-text artifact. Reject the whole artifact on malformed chapters.
export function projectPublicLibraryFreeContent(input) {
  const release = currentRelease(input);
  if (!release || release.accessType !== "free") return null;
  const artifact = own(input, "freeContent");
  if (!record(artifact) || own(artifact, "bookId") !== release.bookId ||
      own(artifact, "revisionId") !== release.revisionId ||
      own(artifact, "format") !== "plain-text-chapters-v1") return null;
  const chapters = own(artifact, "chapters");
  if (!Array.isArray(chapters) || !chapters.length || chapters.length > 100) return null;

  const projected = [];
  const seen = new Set();
  let size = 0;
  for (const item of chapters) {
    if (!record(item)) return null;
    const id = own(item, "id");
    const title = plain(own(item, "title"), 200);
    const text = plain(own(item, "text"), 100000, true);
    if (!identifier(id) || seen.has(id) || !title || !text) return null;
    size += text.length;
    if (size > 600000) return null;
    seen.add(id);
    projected.push({ id, title, text });
  }
  return { id: release.bookId, chapters: projected };
}
