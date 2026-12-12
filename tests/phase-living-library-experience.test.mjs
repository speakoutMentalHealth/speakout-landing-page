import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('e-library.html'),css=read('css/pages/living-library.css'),art=read('images/living-library-room.svg');
const source=html.slice(html.indexOf('function updateLivingSpotlight(){'),html.indexOf('async function loadBooks()'));
function spotlight(books){
 const ids=['livingSpotlight','livingSpotlightTitle','livingSpotlightAuthor','livingSpotlightDescription','livingSpotlightLink','livingSpotlightCover'];
 const nodes=Object.fromEntries(ids.map(id=>[id,{isConnected:true,hidden:true,replaceChildren(){}}]));
 runInNewContext(source+';updateLivingSpotlight();',{
  books,byId:id=>nodes[id],accessOf:b=>b.access,hasLibraryReaderContent:b=>b.readable,libraryReadingUrl:()=>'',when:b=>b.created||0,alphabetical:(a,b)=>a.title.localeCompare(b.title),titleOf:b=>b.title,trimmedDescription:()=>'',libraryCoverUrl:()=>'',document:{createTextNode:s=>s}
 });
 return nodes;
}
test('living library discovery uses actual public free readable books only',()=>{
 const books=[{id:'member',title:'Member',access:'members',readable:true,featured:true},{id:'paid',title:'Paid',access:'paid',readable:true,featured:true},{id:'listing',title:'Listing',access:'free',readable:false,featured:true},{id:'public / one',title:'A real title',author:'Author',access:'free',readable:true}];
 const result=spotlight(books);
 assert.equal(result.livingSpotlight.hidden,false);
 assert.equal(result.livingSpotlightTitle.textContent,'A real title');
 assert.equal(result.livingSpotlightLink.href,'book-details.html?id=public%20%2F%20one&from=public');
 assert.equal(spotlight(books.slice(0,3)).livingSpotlight.hidden,true);
});
test('living library preserves existing access controls and introduces no catalogue request',()=>{
 assert.match(html,/class="public-library"/);
 assert.match(html,/class="living-library"/);
 assert.match(html,/import \{ libraryAccess \}/);
 assert.equal((html.match(/getDocs\(collection\(db,"books"\)\)/g)||[]).length,1);
 assert.match(html,/if \(isPublicBook\(book\)\) books.push\(book\)/);
 assert.match(html,/id="browseFree"/);
 assert.match(html,/id="bookGrid"/);
 assert.match(html,/id="shelfDialog"/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/living-library-room\.svg/);
 assert.match(art,/^<svg /);
 assert.ok(art.length<40000);
});
