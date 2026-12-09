import test from "node:test";
import assert from "node:assert/strict";
import {
  projectPublicLibraryFreeContent,
  projectPublicLibraryListing
} from "../workers/platform-api/src/library-public-projection.js";

const cover = "https://assets.example.test/library/cover.webp";
const seller = "https://seller.example.test/books/demo";
const policy = { coverUrls: [cover], sellerUrls: [seller] };

function fixture(accessType = "free") {
  const identity = { bookId: "Demo_Ab12", revisionId: "rev-2", accessType };
  return {
    ...identity,
    metadata: {
      id: "ignored", title: " Demo Title ", author: "Author Name", accessType,
      category: "mental-health", readingLevel: "Intermediate", audience: "parent",
      educationStages: ["primary", "primary", "invalid"], classLevels: ["Primary 4"],
      shortDescription: "Short public summary", subject: "General studies", tags: ["help"],
      contentTrack: "supplementary", coverUrl: cover, purchaseUrl: seller, featured: true,
      authorEmail: "contact@example.test", reviewerUid: "not-for-output",
      sessionId: "not-for-output", accessToken: "not-for-output",
      readerHtml: "not-for-output", downloadUrl: "https://private.example.test/document"
    },
    review: {
      ...identity, rightsReviewed: true, editorialReviewed: true,
      clinicalReviewRequired: false, clinicalReview: "not_required", notes: "not-for-output"
    },
    publication: { ...identity, status: "published", reviewerName: "not-for-output" },
    freeContent: {
      ...identity, format: "plain-text-chapters-v1", privateSource: "not-for-output",
      chapters: [{ id: "ch-1", title: "Start here", text: "First.\n\nSecond.", notes: "not-for-output" }]
    }
  };
}

test("public listing is an exact, metadata-only allowlist", () => {
  const input = fixture();
  const before = JSON.stringify(input);
  const projected = projectPublicLibraryListing(input, policy);
  assert.deepEqual(projected, {
    id: "Demo_Ab12", title: "Demo Title", author: "Author Name", accessType: "free",
    category: "mental-health", readingLevel: "Intermediate", audience: ["parent"],
    educationStages: ["primary"], classLevels: ["Primary 4"], subject: "General studies",
    shortDescription: "Short public summary", tags: ["help"], contentTrack: "supplementary",
    coverUrl: cover, featured: true
  });
  projected.audience.push("teacher");
  assert.equal(JSON.stringify(input), before);
});

test("unpublished, stale or incompletely reviewed records do not project", () => {
  for (const alter of [
    x => { x.publication.status = "draft"; },
    x => { x.publication.status = "unpublished"; },
    x => { x.publication.status = "active"; },
    x => { x.review = null; },
    x => { x.review.revisionId = "rev-1"; },
    x => { x.publication.bookId = "different"; },
    x => { x.publication.revisionId = "rev-3"; },
    x => { x.review.accessType = "paid"; },
    x => { x.review.rightsReviewed = "true"; },
    x => { delete x.review.editorialReviewed; },
    x => { delete x.review.clinicalReviewRequired; },
    x => { x.metadata.accessType = "unknown"; },
    x => { x.bookId = "not/a/book"; },
    x => { x.bookId = x.review.bookId = x.publication.bookId = "not-exact\n"; }
  ]) {
    const input = fixture();
    alter(input);
    assert.equal(projectPublicLibraryListing(input, policy), null);
    assert.equal(projectPublicLibraryFreeContent(input), null);
  }
});

test("clinical approval is required when indicated by the trusted review record", () => {
  const input = fixture();
  input.review.clinicalReviewRequired = true;
  assert.equal(projectPublicLibraryListing(input, policy), null);
  assert.equal(projectPublicLibraryFreeContent(input), null);
  input.review.clinicalReview = "approved";
  assert.ok(projectPublicLibraryListing(input, policy));
  assert.ok(projectPublicLibraryFreeContent(input));
});

test("a paid revision only projects listing data and approved seller link", () => {
  const input = fixture("paid");
  input.metadata.price = 1200;
  input.metadata.currency = "NGN";
  const output = projectPublicLibraryListing(input, policy);
  assert.equal(output.price, 1200);
  assert.equal(output.currency, "NGN");
  assert.equal(output.purchaseUrl, seller);
  assert.ok(!Object.hasOwn(output, "readerHtml"));
  assert.ok(!Object.hasOwn(output, "downloadUrl"));
  assert.equal(projectPublicLibraryFreeContent(input), null);
  assert.ok(!Object.hasOwn(projectPublicLibraryListing(input), "purchaseUrl"));
});

test("seller and cover policy is exact and rejects noncanonical or parameterized URLs", () => {
  for (const url of [
    "http://seller.example.test/books/demo",
    "//seller.example.test/books/demo",
    "https://seller.example.test/books/demo?ref=1",
    "https://seller.example.test/books/demo#section",
    "https://seller.example.test:443/books/demo",
    "https://seller.example.test:9443/books/demo",
    "https://person@seller.example.test/books/demo",
    "https://seller.example.test/books/../demo",
    "https://seller.example.test/books/demo\n"
  ]) {
    const input = fixture("paid");
    input.metadata.purchaseUrl = url;
    input.metadata.coverUrl = url;
    const listing = projectPublicLibraryListing(input, { coverUrls: [url], sellerUrls: [url] });
    assert.ok(!Object.hasOwn(listing, "purchaseUrl"), url);
    assert.ok(!Object.hasOwn(listing, "coverUrl"), url);
  }
  const input = fixture("paid");
  input.metadata.purchaseUrl += "-different";
  assert.ok(!Object.hasOwn(projectPublicLibraryListing(input, policy), "purchaseUrl"));
});

test("free content is a separate structured plain-text projection", () => {
  const input = fixture();
  assert.deepEqual(projectPublicLibraryFreeContent(input), {
    id: "Demo_Ab12", chapters: [{ id: "ch-1", title: "Start here", text: "First.\n\nSecond." }]
  });
  assert.ok(!Object.hasOwn(projectPublicLibraryListing(input, policy), "chapters"));
  for (const alter of [
    x => { delete x.freeContent; },
    x => { x.freeContent.revisionId = "rev-1"; },
    x => { x.freeContent.bookId = "different"; },
    x => { x.freeContent.format = "html"; },
    x => { x.freeContent.chapters[0].text = " "; },
    x => { x.freeContent.chapters[0].text = "a".repeat(100001); },
    x => { x.freeContent.chapters.push(x.freeContent.chapters[0]); },
    x => { x.freeContent.chapters = [{ id: "ch-1", title: "One", text: { html: "not text" } }]; }
  ]) {
    const sample = fixture();
    alter(sample);
    assert.equal(projectPublicLibraryFreeContent(sample), null);
  }
});

test("source links require a current reviewed free revision and exact trusted approval", () => {
  const sourceUrl = "https://reading.example.test/book/demo";
  const input = fixture();
  input.metadata.sourceUrl = sourceUrl;
  const sourcePolicy = { sourceUrls: [sourceUrl] };
  assert.equal(projectPublicLibraryListing(input, sourcePolicy).sourceUrl, sourceUrl);
  assert.equal(Object.hasOwn(projectPublicLibraryListing(input, policy), "sourceUrl"), false);
  for (const invalid of [sourceUrl + "?key=x", sourceUrl + "#page", sourceUrl + "\n",
    "https://reading.example.test:443/book/demo", "//reading.example.test/book/demo"]) {
    input.metadata.sourceUrl = invalid;
    assert.equal(Object.hasOwn(projectPublicLibraryListing(input, {sourceUrls: [invalid]}), "sourceUrl"), false);
  }
  const paid = fixture("paid");
  paid.metadata.sourceUrl = sourceUrl;
  assert.equal(Object.hasOwn(projectPublicLibraryListing(paid, sourcePolicy), "sourceUrl"), false);
  input.metadata.sourceUrl = sourceUrl;
  input.review.revisionId = "stale-review";
  assert.equal(projectPublicLibraryListing(input, sourcePolicy), null);
});
