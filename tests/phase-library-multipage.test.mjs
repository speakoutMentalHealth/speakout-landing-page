import {communityEntry} from "../js/community-entry-policy.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const entrance=read('library-welcome.html'),catalogue=read('e-library.html'),home=read('index.html'),css=read('css/pages/library-welcome.css');
test('library welcome is a separate lightweight destination with working document links',()=>{
  assert.match(home,/href="library-welcome\.html"/);
  assert.match(entrance,/href="auth\.html\?communityEntry=library#login"/);
  assert.equal(communityEntry("library").path,"e-library.html");
  assert.match(entrance,/href="e-library\.html\?access=free"/);
  assert.match(entrance,/href="auth\.html\?communityEntry=library-collection#login"/);
  assert.equal(communityEntry("library-collection").path,"e-library.html?view=covers");
  assert.match(entrance,/href="auth\.html\?communityEntry=library-shelf#login"/);
  assert.equal(communityEntry("library-shelf").path,"e-library.html?saved=1");
  assert.deepEqual([...entrance.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)].map(m=>m[1]),["js/account-controls.js","js/community-entry-links.js"]);
  assert.equal((entrance.match(/<script\b/g)||[]).length,2);
  assert.doesNotMatch(entrance,/<iframe\b|firebase-firestore|getDocs\(/);
  assert.match(entrance,/data-account-slot/);
  for(const [,href] of entrance.matchAll(/href="([^"]+)"/g)){
    if(href.startsWith('#')||href.startsWith('https:'))continue;
    assert.ok(existsSync(new URL('../'+href.split(/[?#]/)[0],import.meta.url)),href);
  }
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(catalogue,/href="library-welcome\.html"/);
  assert.doesNotMatch(catalogue,/href="#books"/);
});
test('direct catalogue links select views but never grant entitlements',()=>{
  const start=catalogue.indexOf('// Deep links only select existing client-side views');
  const end=catalogue.indexOf('void loadBooks();',start);
  assert.ok(start>=0&&end>start);
  const code=catalogue.slice(start,end);
  function run(search){
    const access={value:'all'},calls=[];
    runInNewContext(code,{location:{search},URLSearchParams,access,setShelfView:v=>calls.push(['covers',v]),showSavedShelf:v=>calls.push(['saved',v])});
    return {access:access.value,calls};
  }
  assert.deepEqual(run('?access=free&view=covers'),{access:'free',calls:[['covers',false]]});
  assert.deepEqual(run('?saved=1'),{access:'all',calls:[['saved',true]]});
  assert.deepEqual(run('?access=admin&view=private&saved=0'),{access:'all',calls:[]});
  assert.match(catalogue,/import \{ libraryAccess \}/);
  assert.equal((catalogue.match(/getDocs\(collection\(db,"books"\)\)/g)||[]).length,1);
  assert.match(catalogue,/if \(isPublicBook\(book\)\) books.push\(book\)/);
});
