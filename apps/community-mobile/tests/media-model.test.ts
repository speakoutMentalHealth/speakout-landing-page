import assert from 'node:assert/strict';
import {test} from 'node:test';
import {episodeURL,familyURL,mediaURL,FAMILY_AGES,filterMedia,projectMediaCatalogue,readMediaCatalogue,TV_MAX} from '../src/media-model.js';
import {parseDepartmentLink} from '../src/community.ts';
const record=(id:string,other:Record<string,unknown>={})=>({id,title:'Synthetic video '+id,show:'Test show',description:'Test topic',format:'episode',status:'published',publishDate:'2026-12-01',...other});
test('public media links are exact fixed canonical routes, with no identity, arbitrary URL or age injection',()=>{
 assert.equal(mediaURL('radio'),'https://speakoutmentalhealth.org/radio.html');
 assert.equal(mediaURL('live',true),'https://speakout-portal-staging.web.app/tv.html#live');
 assert.equal(episodeURL('episode_4',true),'https://speakout-portal-staging.web.app/tv.html?episode=episode_4#watch');
 for(const item of FAMILY_AGES){const url=new URL(familyURL(item.id)!);assert.equal(url.pathname,'/kiddies-tv.html');assert.deepEqual([...url.searchParams],[['age',item.id]]);assert.equal(url.hash,item.id==='0-2'?'#parent-guide':'#explore');}
 for(const value of [null,{},'constructor','__proto__','https://evil.test','../../admin','x?uid=1','3-5&token=abc','3-5#live','0-17']){assert.equal(mediaURL(value),null);assert.equal(familyURL(value),null);if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(value))assert.equal(episodeURL(value),null);}
 assert.deepEqual(parseDepartmentLink('speakout-community-dev://department/media/channels'),{tab:'explore',department:'media',media:'studio'});
 assert.deepEqual(parseDepartmentLink('speakout-community-dev://department/children/family-media'),{tab:'explore',department:'children',media:'kids'});
 for(const path of ['media/channels?uid=1','children/family-media#13-17','children/channels','media/family-media','children/family-media/episode/id','media/channels/','media/%63hannels'])assert.equal(parseDepartmentLink('speakout-community-dev://department/'+path),null);
});
test('projection retains only published/active supported regular videos with safe IDs and minimal fields',()=>{
 const data=projectMediaCatalogue({episodes:[record('good',{url:'https://untrusted.test',imageUrl:'https://untrusted.test/image',privateOwner:'hidden'}),record('short',{format:'short',status:'active',publishDate:'2026-12-03'}),record('draft',{status:'draft'}),record('live',{format:'live'}),record('bad?uid=1'),record('good',{title:'duplicate'}),record('unknown',{format:'audio'}),record('no-title',{title:''}),null,{}]});
 assert.deepEqual(data.items.map(x=>x.id),['short','good']);
 assert.deepEqual(Object.keys(data.items[1]).sort(),['date','description','format','id','show','title']);assert.equal(data.truncated,false);
 assert.deepEqual(filterMedia(data.items,'short','Shorts').map(x=>x.id),['short']);
 assert.deepEqual(filterMedia(data.items,'test topic','Episodes').map(x=>x.id),['good']);
 assert.deepEqual(filterMedia(data.items,'untrusted','All'),[]);
 const limited=projectMediaCatalogue({episodes:Array.from({length:TV_MAX+1},(_,i)=>record('item'+i))});assert.equal(limited.items.length,TV_MAX);assert(limited.truncated);
 assert(projectMediaCatalogue({episodes:[],truncated:true}).truncated);assert.throws(()=>projectMediaCatalogue({items:[]}));
});
test('read-only media request switches only fixed public environments, no session token, failure is not empty',async()=>{
 const urls:string[]=[];
 const fixture=(async(url,init)=>{urls.push(String(url));assert.equal(init!.method,'GET');assert.equal(init!.credentials,'omit');assert.equal(init!.cache,'no-store');assert.equal(init!.redirect,'error');assert.equal(init!.headers,undefined);assert.equal(init!.body,undefined);return Response.json({episodes:[record('good')]});}) as typeof fetch;
 assert.equal((await readMediaCatalogue(false,undefined,fixture)).items[0].id,'good');
 await readMediaCatalogue(true,undefined,fixture);
 assert.deepEqual(urls,['https://speakout-platform-api.speakout-platform-api.workers.dev/v1/media/tv','https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/media/tv']);
 for(const fn of [async()=>new Response('bad',{status:503}),async()=>new Response('<html>'),async()=>Response.json({items:[]}),async()=>{throw Error('offline');}])await assert.rejects(readMediaCatalogue(false,undefined,fn as typeof fetch));
 const abort=new AbortController();abort.abort();await assert.rejects(readMediaCatalogue(false,abort.signal,fixture));
});
