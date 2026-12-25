import test from 'node:test';
import assert from 'node:assert/strict';
import {readLibrary,parseLibrary, type LibraryRequest} from '../src/library-api.ts';
const hash='a'.repeat(64),book={id:'sample',title:'Sample',author:'Author',category:'Learning',description:'Synthetic sample',coverUrl:'',access:'free',nativeReader:true};
const catalogue:LibraryRequest={action:'catalogue',page:0,search:'',category:'',access:'all',view:'all'};
const payload={schemaVersion:1,items:[book],total:1,page:0,pageSize:24,categories:['Learning'],truncated:false};
test('guest catalogue has no token; protected calls use approved token and fixed staging origin',async()=>{
 const request=async(url:RequestInfo|URL,init?:RequestInit)=>{assert.equal(url,'https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/library/native');assert.equal(init?.cache,'no-store');assert.equal(init?.credentials,'omit');assert.equal(init?.redirect,'error');assert.equal((init?.headers as Record<string,string>).Authorization,undefined);assert.deepEqual(JSON.parse(String(init?.body)),catalogue);return new Response(JSON.stringify(payload));};
 const result=await readLibrary(null,catalogue,request);assert('items' in result);assert.equal(result.items[0].title,'Sample');
 let called=false;await assert.rejects(readLibrary(null,{action:'shelf'},async()=>{called=true;return new Response();}));assert.equal(called,false);
 const shelf=await readLibrary(()=>Promise.resolve('test-token'),{action:'shelf'},async(url,init)=>{assert.equal((init?.headers as Record<string,string>).Authorization,'Bearer test-token');assert.deepEqual(JSON.parse(String(init?.body)),{action:'shelf'});return new Response(JSON.stringify({schemaVersion:1,favorites:['sample'],history:[],truncated:false}));});assert('favorites' in shelf);
});
test('response validates book identity, section edition, metadata links and reading index bounds',()=>{
 const req:LibraryRequest={action:'book',bookId:'sample'};
 const raw={schemaVersion:1,book,edition:hash,sections:[{id:'chapter-1',title:'First'}],progress:{currentSlideIndex:0,completedSlides:[0],percent:100,conflict:false}};
 assert('sections' in parseLibrary(raw,req));
 assert.throws(()=>parseLibrary({...raw,book:{...book,access:'paid'}},req));
 assert.throws(()=>parseLibrary({...raw,book:{...book,id:'wrong'}},req));
 assert.throws(()=>parseLibrary({...raw,book:{...book,coverUrl:'https://tracker.example.org/x.png'}},req));
 assert.throws(()=>parseLibrary({...raw,progress:{...raw.progress,currentSlideIndex:1}},req));
 const section={action:'section',bookId:'sample',edition:hash,index:0} as const;
 assert.throws(()=>parseLibrary({schemaVersion:1,bookId:'sample',edition:'b'.repeat(64),index:0,section:{id:'chapter-1',title:'First',text:'Text'}},section));
});
test('invalid or unavailable responses never masquerade as loaded catalogue or saved progress',async()=>{
 for(const status of [401,403,404,409,429,503])await assert.rejects(readLibrary(null,catalogue,async()=>new Response('upstream private error',{status})),e=>e instanceof Error&&!e.message.includes('upstream private error'));
 await assert.rejects(readLibrary(null,catalogue,async()=>new Response(JSON.stringify({...payload,page:1}))));
 await assert.rejects(readLibrary(null,catalogue,async()=>{throw Error('network');}));
 await assert.rejects(readLibrary(()=>Promise.resolve('bad\ntoken'),catalogue,async()=>{throw Error('should not call');}));
});
