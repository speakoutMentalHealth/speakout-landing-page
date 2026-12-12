import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { publicBookUrl, publicBookShareControls } from '../js/public-book-experience.js';
import { readingLibraryHref } from '../js/library-navigation.js';
import {libraryAccess} from '../js/library-access-policy.js';
import { isPublicBook } from '../js/content-visibility.js';
import { libraryCoverUrl, libraryWebUrl, libraryReadingUrl, hasLibraryReaderContent } from '../js/library-content.js';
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
    isPublicBook, libraryAccess, libraryCoverUrl, libraryWebUrl, libraryReadingUrl, hasLibraryReaderContent, HTMLImageElement:class {}, loadModule: async url => url.includes('firebase-config') ?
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
  assert.match(grid.innerHTML,/href="book-details\.html\?id=paid&amp;from=public"/);
  assert.doesNotMatch(grid.innerHTML,/books\.example\.com\/listing/);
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

test('public return destination is preserved across the reader and details for every account role', () => {
  assert.equal(readingLibraryHref(null), 'e-library.html');
  assert.equal(readingLibraryHref({role:'user'}), 'e-library.html');
  assert.equal(readingLibraryHref({role:'student'}), 'e-library.html');
  assert.equal(readingLibraryHref({role:'parent'}), 'e-library.html');
  assert.equal(readingLibraryHref({role:'teacher'}), 'e-library.html');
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

test('share URL is fixed to the public book details route, without private state', () => {
  const shared = new URL(publicBookUrl('chapter & ref=not-a-query'));
  assert.equal(shared.origin, 'https://speakoutmentalhealth.org');
  assert.equal(shared.pathname, '/book-details.html');
  assert.equal(shared.searchParams.get('id'), 'chapter & ref=not-a-query');
  assert.deepEqual([...shared.searchParams.keys()], ['id','from']);
  assert.equal(shared.searchParams.get('from'), 'public');
  assert.equal(publicBookUrl(null), '');
  for (const file of ['book-details.html','book-reader.html']) {
    const page = readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.match(page, /id="publicBookShare" hidden/);
    assert.match(page, /readonly/);
    assert.match(page, /showBookLoadIssue/);
    assert.match(page, /shareBook\.setBook\(null\)/);
  }
});
test('book share has a copy fallback and clears stale links', async () => {
  const ids = ['publicBookShare','copyBookLink','bookLinkFallback','publicBookUrl','bookShareStatus'];
  let selected=false, clicked;
  const nodes=Object.fromEntries(ids.map(id=>[id,{addEventListener(_, fn){clicked=fn;}, focus(){}, select(){selected=true;}}]));
  const widget = publicBookShareControls({getElementById:id=>nodes[id]}, {clipboard:{async writeText(){throw Error('blocked');}}});
  widget.setBook('anxiety-management'); await clicked();
  assert.equal(nodes.bookLinkFallback.hidden,false);
  assert.equal(selected,true);
  assert.match(nodes.publicBookUrl.value,/id=anxiety-management&from=public/);
  widget.setBook(null);
  assert.equal(nodes.publicBookShare.hidden,true);
  assert.equal(nodes.publicBookUrl.value,'');
});
test('catalogue exposes supplied reading levels and leaves unknown levels blank', async () => {
  const t = harness({one:{...free,difficulty:'Beginner'},two:{...free,title:'No grade specified'}});
  await t.ready;
  assert.equal((t.nodes.bookGrid.innerHTML.match(/>Beginner</g) || []).length,1);
  t.nodes.searchInput.value='beginner';
  t.nodes.searchInput.events.input();
  assert.equal(t.nodes.resultCount.textContent,'1 book found');
});

test('prefer a native manuscript and validate alternate source URLs', async () => {
  const source = {...free,title:'Free Source Edition', fileUrl:'https://books.example.com/source',chapters:[{title:'1'},{title:'2'},{title:'3'}], content:'practice '.repeat(2600)};
  // A published record with a unified manuscript may be read natively; it must never accept unsafe URLs.
  const t = harness({source});
  await t.ready;
  assert.match(t.nodes.bookGrid.innerHTML,/book-reader\.html\?id=source&amp;from=public/);
  assert.equal(libraryReadingUrl({fileUrl:'https://books.example.com/original'}),'https://books.example.com/original');
  assert.equal(libraryReadingUrl({fileUrl:'javascript:alert(1)'}),'');
});

test('bookshelves group only explicitly classified school grades and preserve other reading topics',async()=>{
 const t=harness({
 p2:{...free,title:'Primary two mathematics',gradeLevel:'Primary 2'},
 p1:{...free,title:'Primary one language',schoolClass:'primary-1'},
 fiction:{...free,title:'A story',category:'fiction'},
 adult:{...free,title:'Advanced financial workbook',readingLevel:'beginner',category:'financial-literacy'}
 });
 await t.ready;
 const markup=t.nodes.bookGrid.innerHTML;
 assert.match(markup,/aria-label="Primary 1"/);
 assert.match(markup,/aria-label="Primary 2"/);
 assert.ok(markup.indexOf('aria-label="Primary 1"')<markup.indexOf('aria-label="Primary 2"'));
 assert.match(markup,/aria-label="Contemporary readings"/);
 assert.match(markup,/aria-label="Financial Literacy"/);
 assert.equal(t.nodes.sectionFilter.children.length,5);
 t.nodes.sectionFilter.value='primary-2';t.nodes.sectionFilter.events.change();
 assert.equal(t.nodes.resultCount.textContent,'1 book found');
 assert.match(t.nodes.bookGrid.innerHTML,/Primary two mathematics/);
 assert.doesNotMatch(t.nodes.bookGrid.innerHTML,/Primary one language|Advanced financial workbook/);
 assert.equal(t.calls,1);
});
