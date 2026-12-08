import test from "node:test";
import assert from "node:assert/strict";
import { isPublicBook, bookReadiness } from "../js/content-visibility.js";
import { libraryCoverUrl } from "../js/library-content.js";

const listing = { title:"Example", author:"Writer", category:"general", description:"A book description.", coverUrl:"images/book.jpg", accessType:"paid", price:2000, currency:"₦", purchaseUrl:"https://example.com/book", status:"active" };
test("published external paid listings need no public manuscript", () => {
  assert.equal(isPublicBook(listing), true);
  assert.equal(bookReadiness(listing).kind, "external-paid-book");
  assert.equal(isPublicBook({...listing,status:"pending"}), false);
});
test("reject invalid paid listing destinations and prices", () => {
  for (const purchaseUrl of ["javascript:alert(1)","http://example.com","https://name:pass@example.com",""]) assert.equal(isPublicBook({...listing,purchaseUrl}),false);
  for (const price of [0,-1,"NaN",Infinity]) assert.equal(isPublicBook({...listing,price}),false);
});
test("accept bounded raster covers without permitting active content", () => {
  assert.equal(libraryCoverUrl("data:image/jpeg;base64,YQ=="),"data:image/jpeg;base64,YQ==");
  assert.equal(libraryCoverUrl("data:image/svg+xml;base64,YQ=="),"");
  assert.equal(libraryCoverUrl("data:text/html;base64,YQ=="),"");
  assert.equal(libraryCoverUrl("data:image/jpeg;base64,"+"A".repeat(500001)),"");
});
test("ordinary free books still require full editorial content", () => {
  assert.equal(isPublicBook({...listing,accessType:"free",purchaseUrl:"",price:0}),false);
});
