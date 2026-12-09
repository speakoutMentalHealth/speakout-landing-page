import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { readingLibraryHref } from '../js/library-navigation.js';
import { isPublicBook } from '../js/content-visibility.js';
import { libraryCoverUrl, libraryWebUrl } from '../js/library-content.js';
const html = readFileSync(new URL('../e-library.html', import.meta.url), 'utf8');
const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
  .replace(/^import .*;\s*$/gm, '').replace(/\bimport\(/g, 'loadModule(')
  .replace(/void loadBooks\(\);\s*$/, 'globalThis.ready = loadBooks();');
const base = { status:'published', author:'QA Author', category:'mental-health', shortDescription:'Study and wellbeing', coverUrl:'images/cover.png' };
const free = { ...base, title:'A Free Book', accessType:'free', featured:true, chapters:[1,2,3].map(n=>({title:'Chapter '+n, content:'practice '.repeat(900)})) };
const paid = { ...base, title:'Z Paid Book', accessType:'paid', currency:'NGN', price:1500, purchaseUrl:'https://books.example.com/listing' };
function harness(rows, { offline = false } = {}) {
  let active, calls=0;
  const nodes = {};
  for (const [, id] of html.matchAll(/\bid="([a-zA-Z][a-zA-Z-]+)"/g)) {
    nodes[id] = { value:'', textContent:'', innerHTML:'', hidden:false, disabled:false, children:[], attrs:{}, events:{},
      addEventListener(name, fn){ this.events[name]=fn; },
      setAttribute(name, value){ this.attrs[name]=value; }, getAttribute(name){ return this.attrs[name]; },
      focus(){ active=id; }, replaceChildren(...parts){ this.children=parts; },
      insertAdjacentHTML(_, text){ this.innerHTML+=text; } };
  }
  for (const k of ['accessFilter','categoryFilter']) nodes[k].value='all';
  nodes.sortFilter.value='featured';
  const sandbox = {document:{getElementById:id=>nodes[id]}, Option:class { constructor(text,value){ Object.assign(this,{text,value}); } },
    isPublicBook, libraryCoverUrl, libraryWebUrl, HTMLImageElement:class {}, loadModule: async url => url.includes('firebase-config') ?
      {db:{},app:{options:{projectId:'test-only'}}} : {collection:(_,key)=>key,getDocs:async key=>{assert.equal(key,'books');calls++;if(offline)throw Error('offline');return Object.entries(rows).map(([id,book])=>({id,data:()=>book}));}} };
  vm.runInNewContext(script,sandbox);
  return { nodes, ready:sandbox.ready, get calls(){return calls;}, get active(){return active;}, restore(){offline=false;} };
}
test('public catalogue labels filters and provides keyboard and live-status landmarks', () => {
  for (const id of ['searchInput','categoryFilter','accessFilter','sortFilter']) {
    assert.match(html,new RegExp('<label for="'+id+'">'));
    assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1);
  }
  assert.match(html,/href="#main-content">Skip to main content/);
  assert.match(html,/id="resultCount" aria-live="polite" role="status"/);
  assert.match(html,/prefers-reduced-motion:reduce/);
});
test('free books remain readable, paid items link to the seller, and hidden or unsafe records stay out', async () => {
  const t=harness({free:{...free,id:'not-a-document-id'},paid,draft:{...free,status:'draft',title:'Hidden Draft'},unsafe:{...paid,purchaseUrl:'javascript:alert(1)',title:'Unsafe Listing'}});
  await t.ready;
  const {bookGrid: grid, resultCount:status, searchInput:search, accessFilter:access, resetFilters:reset, browseFree:shortcut, emptyState:empty}=t.nodes;
  assert.match(grid.innerHTML,/book-reader\.html\?id=free&amp;from=public"/);
  assert.match(grid.innerHTML,/href="https:\/\/books\.example\.com\/listing" target="_blank" rel="noopener noreferrer"/);
  assert.match(grid.innerHTML,/₦1,500/);
  assert.doesNotMatch(grid.innerHTML,/book-reader\.html\?id=paid|Hidden Draft|Unsafe Listing|not-a-document-id/);
  search.value='QA PAID'; search.events.input();
  assert.equal(status.textContent,'1 book found');
  assert.doesNotMatch(grid.innerHTML,/A Free Book/);
  search.value='nonsense'; search.events.input(); assert.equal(empty.hidden,false);
  shortcut.events.click();
  assert.equal(access.value,'free'); assert.equal(t.active,'catalogTitle');
  assert.doesNotMatch(grid.innerHTML,/Paid Book/);
  reset.events.click(); assert.equal(t.active,'searchInput');
  assert.equal(status.textContent,'2 books found');
  assert.equal(t.nodes.bookstorePilotLink.hidden,true);
  assert.equal(t.calls,1);
});
test('initial results are bounded and sorting/filtering do not refetch', async () => {
  const t=harness(Object.fromEntries(Array.from({length:25},(_,i)=>['x'+i,{...free,title:'Book '+i,category:i===0?'life-skills':'general'}])));
  await t.ready;
  assert.equal(t.nodes.resultCount.textContent,'Showing 18 of 25 books');
  assert.equal(t.nodes.bookGrid.innerHTML.match(/<article/g).length,18);
  assert.deepEqual(t.nodes.categoryFilter.children.map(x=>x.value),['all','general','life-skills']);
  t.nodes.categoryFilter.value='life-skills';t.nodes.categoryFilter.events.change();
  assert.equal(t.nodes.resultCount.textContent,'1 book found');
  assert.equal(t.calls,1);
});
test('a failed catalogue load can be retried without changing access', async () => {
  const t=harness({free},{offline:true}); await t.ready;
  assert.equal(t.nodes.loadError.hidden,false);
  assert.equal(t.nodes.bookGrid.attrs['aria-busy'],'false');
  t.restore();t.nodes.retryBooks.events.click();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(t.nodes.loadError.hidden,true);
  assert.equal(t.nodes.resultCount.textContent,'1 book found');
  assert.equal(t.calls,2);
});

test('public return destination is preserved across the reader and details without changing private role routes', () => {
  assert.equal(readingLibraryHref(null), 'e-library.html');
  assert.equal(readingLibraryHref({role:'user'}), 'e-library.html');
  assert.equal(readingLibraryHref({role:'student'}), 'student-library.html');
  assert.equal(readingLibraryHref({role:'parent'}), 'parent-library.html');
  assert.equal(readingLibraryHref({role:'teacher'}), 'teacher-library.html');
  for (const role of ['student','teacher','parent','admin']) {
    assert.equal(readingLibraryHref({role}, true), 'e-library.html');
  }
  const reader = readFileSync(new URL('../book-reader.html', import.meta.url), 'utf8');
  const details = readFileSync(new URL('../book-details.html', import.meta.url), 'utf8');
  assert.match(reader, /id="backLibraryLink">Back to Library/);
  assert.match(reader, /backLibraryLink\.href = library/);
  assert.match(reader, /exitLink\.href = library/);
  assert.match(details, /id="backButton" href="\$\{escapeHtml\(libraryFor\(currentProfile\)\)\}">Back to Library/);
  assert.doesNotMatch(details, /history\.back\(/);
  for (const source of [reader,details]) {
    assert.match(source, /params\.get\("from"\) === "public"/);
    assert.match(source, /readingLibraryHref\(profile, fromPublic\)/);
  }
  assert.match(html, /book-details\.html\?id=[^\n]+&amp;from=public/);
});
