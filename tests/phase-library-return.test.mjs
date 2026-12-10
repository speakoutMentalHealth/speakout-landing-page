import test from "node:test";
import assert from "node:assert/strict";
import {libraryReturn,librarySignIn} from "../js/library-return.js";
const q=value=>"?libraryReturn="+encodeURIComponent(value);
test("approved sign-ins can return only to known library titles",()=>{
 assert.equal(libraryReturn(q("/book-reader.html?id=book-1&room=1")),"book-reader.html?id=book-1&from=public");
 assert.equal(libraryReturn(q("/book-details.html?id=book-1")),"book-details.html?id=book-1&from=public");
 assert.equal(libraryReturn(q("/bookstore-pilot.html?id=book-1&reference=fake")),"bookstore-pilot.html?id=book-1");
 assert.equal(libraryReturn(librarySignIn("book-reader.html","book-1").split("?")[1]),"book-reader.html?id=book-1&from=public");
 for(const x of ["https://evil.example/book-reader.html?id=book-1","//evil.example/book-reader.html?id=book-1","/admin-dashboard.html?id=book-1","/book-reader.html?id=../private","/book-reader.html?id=book-1#x","/book-reader.html","/\\evil.example/book-reader.html?id=book-1"])assert.equal(libraryReturn(q(x)),"",x);
 assert.equal(librarySignIn("unknown.html","book-1"),"auth.html");
});
