import test from "node:test";
import assert from "node:assert/strict";
import {libraryReturn,librarySignIn,libraryShelfSignIn} from "../js/library-return.js";
const q=value=>"?libraryReturn="+encodeURIComponent(value);
test("approved sign-ins can return only to known library titles",()=>{
 assert.equal(libraryReturn(q("/book-reader.html?id=book-1&room=1")),"book-reader.html?id=book-1&from=public");
 assert.equal(libraryReturn(q("/book-details.html?id=book-1")),"book-details.html?id=book-1&from=public");
 assert.equal(libraryReturn(q("/bookstore-pilot.html?id=book-1&reference=fake")),"bookstore-pilot.html?id=book-1");
 assert.equal(libraryReturn(librarySignIn("book-reader.html","book-1").split("?")[1]),"book-reader.html?id=book-1&from=public");
 for(const x of ["https://evil.example/book-reader.html?id=book-1","//evil.example/book-reader.html?id=book-1","/admin-dashboard.html?id=book-1","/book-reader.html?id=../private","/book-reader.html?id=book-1#x","/book-reader.html","/\\evil.example/book-reader.html?id=book-1"])assert.equal(libraryReturn(q(x)),"",x);
 assert.equal(librarySignIn("unknown.html","book-1"),"auth.html");
});

test("account shelf returns only to approved known modes",()=>{assert.equal(libraryReturn(q("/e-library.html?view=account")),"e-library.html?view=account");assert.equal(libraryReturn(q("/e-library.html?view=history")),"e-library.html?view=history");for(const x of ["/e-library.html?view=admin","/e-library.html?view=account&view=history","/e-library.html?view=account&next=evil"])assert.equal(libraryReturn(q(x)),"");});

test("shelf sign-in preserves only the selected private view",()=>{
 for(const view of ["account","history"]){
   const url=new URL(libraryShelfSignIn(view),"https://example.test/");
   assert.equal(url.pathname,"/auth.html");
   assert.equal(url.hash,"#login");
   assert.equal(libraryReturn(url.search),"e-library.html?view="+view);
 }
 assert.equal(libraryShelfSignIn("https://evil.example/"),"auth.html#login");
});
