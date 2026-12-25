import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNativeLibraryService,nativeSections,nativeReadingText,projectProgress} from '../workers/platform-api/src/library-native-access.js';
import {compatibleReading,webReadingEdition,nativeLibraryWebStage,readNativeLibraryWeb,checkedReadingProgress} from '../js/library-native-web.js';
const body='<p>'+('Synthetic chapter text for approved library test. '.repeat(160))+'</p>';
const chapters=[1,2,3].map(i=>({title:'Chapter '+i,body}));
const base={title:'Synthetic Book',author:'Test Author',category:'Learning',description:'Synthetic test description',status:'published',coverUrl:'images/test.png',accessType:'free'};
const free={...base,id:'free',chapters},member={...base,id:'member',accessType:'members',contentVersion:'release_1'},paid={...base,id:'paid',accessType:'paid',purchaseUrl:'https://example.org/seller',price:500},legacy={...free,id:'legacy',content:'<p>'+body+'</p>'},hidden={...free,id:'hidden',status:'draft'};
const account={uid:'approved_user',email:'synthetic@example.org',profile:{status:'approved'}};
const q={action:'catalogue',page:0,search:'',category:'',access:'all',view:'all'};
function setup(){
 const db=new Map([['books/free',free],['books/member',member],['books/paid',paid],['books/legacy',legacy],['books/hidden',hidden],['memberLibraryContent/member',{status:'released',contentVersion:'release_1',chapters}],['users/'+account.uid,account.profile],['libraryPersonal/'+account.uid+'/books/free',{id:'free',favorite:false,audioPosition:17}],['readingProgress/'+account.uid+'_book_free',{userId:account.uid,type:'book',bookId:'free',itemId:'free',completedSlides:[0],totalSlides:3,currentSlideIndex:0,openedAt:new Date(100)}]]);
 const get=async p=>db.get(p)||null;
 let queue=Promise.resolve();
 const transaction=fn=>{const op=queue.then(async()=>{const writes=[];const result=await fn({get,set:(p,v)=>writes.push(()=>db.set(p,v)),patch:(p,v)=>writes.push(()=>db.set(p,{...db.get(p),...v}))});writes.forEach(w=>w());return result;});queue=op.catch(()=>{});return op;};
 const route=createNativeLibraryService();
 const call=async(data,user=null,enabled=true)=>{const response=await route({enabled,user,data,get,listBooks:async()=>({documents:[free,member,paid,legacy,hidden],truncated:false}),listPersonal:async uid=>({documents:[...db].filter(([p])=>p.startsWith('libraryPersonal/'+uid+'/books/')).map(([,v])=>v),truncated:false}),listHistory:async uid=>({documents:[...db.values()].filter(v=>v.userId===uid),truncated:false}),transaction});return {status:response.status,body:await response.json(),cache:response.headers.get('cache-control')};};
 return {call,db};
}
test('catalogue publishes only reviewed metadata, no raw manuscript, paid destination or hidden titles',async()=>{
 const {call}=setup();const {status,body,cache}=await call(q);
 assert.equal(status,200);assert.equal(cache,'private, no-store');assert.deepEqual(body.items.map(b=>b.id).sort(),['free','legacy','member','paid']);assert.equal(body.items.find(b=>b.id==='paid').nativeReader,false);assert.equal(body.items.find(b=>b.id==='legacy').nativeReader,false);assert(!JSON.stringify(body).includes('Synthetic chapter text'));assert(!JSON.stringify(body).includes('example.org'));assert.equal((await call({...q,access:'free'})).body.total,2);assert.equal((await call({...q,search:'unmatched'})).body.total,0);assert.equal((await call({...q,view:'saved'})).status,403);assert.equal((await call({...q,userId:'other'},account)).status,400);
});
test('guest free reader; paid, hidden, unsupported, and member access fails closed',async()=>{
 const {call,db}=setup();
 const b=await call({action:'book',bookId:'free'});assert.equal(b.status,200);assert.equal(b.body.progress,null);assert.equal(b.body.sections.length,3);assert(!JSON.stringify(b.body).includes('Synthetic chapter text'));
 assert.equal((await call({action:'section',bookId:'free',edition:b.body.edition,index:0})).status,200);
 assert.equal((await call({action:'section',bookId:'free',edition:'0'.repeat(64),index:0})).status,409);
 assert.equal((await call({action:'book',bookId:'paid'},account)).status,403);assert.equal((await call({action:'book',bookId:'legacy'},account)).status,409);assert.equal((await call({action:'book',bookId:'hidden'},account)).status,404);
 assert.equal((await call({action:'book',bookId:'member'})).status,403);assert.equal((await call({action:'book',bookId:'member'},{...account,profile:{status:'pending'}})).status,403);
 const m=await call({action:'book',bookId:'member'},account);assert.equal(m.status,200);assert.equal((await call({action:'section',bookId:'member',edition:m.body.edition,index:1})).status,403);
 db.set('memberLibraryContent/member',{status:'draft',contentVersion:'release_1',chapters});assert.equal((await call({action:'section',bookId:'member',edition:m.body.edition,index:1},account)).status,409);
});
test('native and web structured section identity/edition match and active content is not rendered',async()=>{
 const sections=nativeSections(free,null);
 assert(compatibleReading(free,sections.map(v=>({...v,body:v.raw}))));
 const {call}=setup();const b=await call({action:'book',bookId:'free'},account);
 assert.equal(b.body.edition,await webReadingEdition(free,sections.map(v=>({...v,body:v.raw}))));
 assert.equal(nativeReadingText('<p>Hello &amp; world</p><script>secret()</script><iframe>hidden</iframe><p>Next</p>'),'Hello & world\n\nNext');
 assert.equal(compatibleReading(legacy,sections),false);
});
test('transaction unions concurrent completions and preserves existing web fields; revoked profile fails closed',async()=>{
 const {call,db}=setup();const b=await call({action:'book',bookId:'free'},account);
 const a={action:'save-progress',bookId:'free',edition:b.body.edition,currentSlideIndex:1,completedSlides:[1]};
 const c={...a,currentSlideIndex:2,completedSlides:[2]};
 assert.equal((await call(a)).status,403);
 const results=await Promise.all([call(a,account),call(c,account)]);assert(results.every(r=>r.status===200));
 const path='readingProgress/'+account.uid+'_book_free',record=db.get(path);
 assert.deepEqual(record.completedSlides,[0,1,2]);assert.equal(record.percent,100);assert.equal(record.currentSlideIndex,2);assert.equal(record.openedAt.getTime(),100);assert(record.updatedAt instanceof Date);assert(record.completedAt instanceof Date);
 assert.equal((await call({...a,completedSlides:[99]},account)).status,400);assert.equal((await call({...a,__supportSchoolId:'other'},account)).status,400);
 db.set(path,{...record,userId:'other'});assert.equal((await call(a,account)).status,409);
 db.set(path,{...record,nativeEditionKey:'0'.repeat(64)});assert.equal((await call(a,account)).status,409);
 db.set('users/'+account.uid,{status:'pending'});assert.equal((await call(a,account)).status,403);
});
test('personal shelf is approved-user scoped and favorite preserves audiobook fields',async()=>{
 const {call,db}=setup();assert.equal((await call({action:'shelf'})).status,403);
 assert.equal((await call({action:'favorite',bookId:'free',favorite:true},account)).status,200);
 assert.equal(db.get('libraryPersonal/'+account.uid+'/books/free').audioPosition,17);
 const shelf=await call({action:'shelf'},account);assert.deepEqual(shelf.body.favorites,['free']);assert.equal(shelf.body.history[0].id,'free');
 assert.equal((await call({...q,view:'saved'},account)).body.total,1);
 assert.equal((await call(q,null,false)).status,404);
});
test('web adapter uses only staging service with same edition and no support context',async()=>{
 assert(nativeLibraryWebStage('speakout-portal-staging.web.app'));assert(!nativeLibraryWebStage('speakoutmentalhealth.org'));
 const {call}=setup();const user={getIdToken:async()=> 'test-token'};
 const fetcher=async(url,init)=>{assert.equal(url,'https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/library/native');assert.equal(init.headers.Authorization,'Bearer test-token');assert.equal(init.cache,'no-store');assert.equal(init.credentials,'omit');assert(!JSON.parse(init.body).userId);const result=await call(JSON.parse(init.body),account);return new Response(JSON.stringify(result.body),{status:result.status});};
 const b=await readNativeLibraryWeb(user,{action:'book',bookId:'free',userId:'other'},fetcher);
 const p=await readNativeLibraryWeb(user,{action:'save-progress',bookId:'free',edition:b.edition,currentSlideIndex:2,completedSlides:[2]},fetcher);
 assert.deepEqual(checkedReadingProgress(p.progress,3).completedSlides,[0,2]);
 await assert.rejects(readNativeLibraryWeb(user,{action:'shelf'},fetcher));
});
test('PWA excludes Library private routes and production Worker route is disabled',()=>{
 const sw=readFileSync(new URL('../community-sw.js',import.meta.url),'utf8'),worker=readFileSync(new URL('../workers/platform-api/src/index.js',import.meta.url),'utf8'),web=readFileSync(new URL('../book-reader.html',import.meta.url),'utf8');
 assert(!sw.includes("'book-reader.html'"));assert(!sw.includes("'e-library.html'"));assert(!sw.includes('/v1/library/native'));
 assert(worker.includes('if(path==="/v1/library/native")Object.assign(headers,{"cache-control":"private, no-store"})'));
 assert(worker.includes('if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging")return nativeLibraryService({enabled:false,data})'));
 assert(web.includes('nativeLibraryWebStage(location.hostname)&&compatibleReading(item,slides)'));
});
