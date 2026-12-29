import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const pages=["library-welcome.html","e-library.html","book-details.html","book-reader.html","submit-book.html","bookstore-pilot.html","bookstore-author-pilot.html"];
test("every library journey page explicitly opts into the same scoped shell",()=>{
 for(const path of pages){
  const html=read(path);
  assert.match(html,/<body[^>]*data-so-experience="library"/,path);
  if(path==="library-welcome.html")assert.ok(html.includes('href="css/pages/library-unified-experience.css?v=20261229-nav1"'),path);
  else assert.match(html,/href="css\/pages\/library-unified-experience\.css"/,path);
 }
 const shell=read("css/pages/library-unified-experience.css");
 assert.match(shell,/@import url\("\.\.\/design-system\.css"\)/);
 assert.match(shell,/data-so-experience="library"/);
 assert.match(shell,/html\.library-embedded/);
 assert.doesNotMatch(shell,/getDocs|firebase|fetch\(/);
 assert.match(read("css/design-system.css"),/--so-ui-tap:44px/);
});
test("author submission retains its form, access types and return routes",()=>{
 const html=read("submit-book.html");
 for(const id of ["submissionForm","statusBox","contentArea","accessFree","accessPaid","paidFields","submitButton"])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/href="library-welcome\.html"/);
 assert.match(html,/href="e-library\.html"/);
 for(const path of ["bookstore-pilot.html","bookstore-author-pilot.html"]){
  const pilot=read(path);
  assert.match(pilot,/noindex,nofollow/);
  assert.match(pilot,/Staging/i);
 }
});
