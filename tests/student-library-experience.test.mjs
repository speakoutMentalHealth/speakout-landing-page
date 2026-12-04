import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("student library keeps free-first browse, canonical access and working filter controls", () => {
 const page = read("student-library.html");
 assert.match(page, /id="resetLibraryFilters"/);
 assert.match(page, /accessFilter\.value = "free"/);
 assert.match(page, /libraryCoverUrl\(book\.coverUrl\)/);
 assert.match(page, /cover\.addEventListener\("error", fallback/);
 assert.match(page, /book-details\.html\?id=\$\{id\}/);
 assert.match(page, /isPublicBook\(item\) && canDisplayBook/);
 assert.match(page, /retry\.addEventListener\("click"/);
});
test("reading controls and account actions remain on dedicated pages", () => {
 const details = read("book-details.html"), reader = read("book-reader.html");
 for (const page of [details,reader]) {
   assert.match(page, /data-account-slot/);
   assert.match(page, /css\/pages\/student-library-experience\.css/);
 }
 for (const id of ["readerFontButton","listenBtn","mobileSectionsButton","completeBtn","printBtn"]) {
   assert.equal([...reader.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 }
 assert.match(reader, /mobile-reader-tools" aria-label="Mobile reader navigation" hidden/);
 assert.match(reader, /preview \|\| !currentUser \|\| !item \|\| !canAccess\(item\)/);
});
