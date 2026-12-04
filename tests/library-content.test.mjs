import assert from "node:assert/strict";
import test from "node:test";
import { libraryWebUrl, libraryCoverUrl, libraryReadingUrl, libraryChapterSlides, hasLibraryReaderContent } from "../js/library-content.js";

test("library links reject executable URLs, credentials, and relative external destinations", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,hello", "//evil.example", "https://alice:secret@example.org", "", null]) assert.equal(libraryWebUrl(url), "");
  assert.equal(libraryWebUrl("https://example.org/book"), "https://example.org/book");
  assert.equal(libraryReadingUrl({downloadUrl:"javascript:alert(1)",bookUrl:"https://example.org/read"}), "https://example.org/read");
  assert.equal(libraryCoverUrl("images/book.png"),"images/book.png");
  assert.equal(libraryCoverUrl("images/../private.png"),"");
  assert.equal(libraryCoverUrl("http://example.org/cover"),"");
  assert.equal(libraryCoverUrl(""),"");
});

test("structured chapter-only books are recognised and use readable section content", () => {
  const book = { chapters:[{title:"First",content:"<p>First chapter</p>"},{title:"Second",body:"<p>Second chapter</p>"}],coverUrl:"images/book.png" };
  const slides = libraryChapterSlides(book);
  assert.deepEqual(slides.map(slide=>slide.title),["First","Second"]);
  assert.equal(slides[0].body,"<p>First chapter</p>");
  assert.equal(slides[1].imageUrl,"images/book.png");
  assert.equal(hasLibraryReaderContent(book),true);
  assert.equal(hasLibraryReaderContent({chapters:[{title:"No content"}]}),false);
  assert.equal(hasLibraryReaderContent({downloadUrl:"https://example.org/book.pdf"}),false);
  assert.equal(hasLibraryReaderContent({readerHtml:"<h2>Read</h2>"}),true);
});
