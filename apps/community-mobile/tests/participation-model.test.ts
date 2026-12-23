import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PARTICIPATION_LINKS,CONTRIBUTION_PATHS,WELFARE_PATHS,participationURL,articleURL,projectCommunityNews,filterCommunityNews,newsMonths,newsDateLabel,readCommunityNews,validNewsDate} from '../src/participation-model.js';
import {parseDepartmentLink} from '../src/community.ts';
const entry=(id:string,other:Record<string,unknown>={})=>({id,status:'published',category:'event',title:'Synthetic event '+id,description:'Workshop',date:'2026-12-23',location:'Community venue',hasArticle:true,...other});
test('directory links are fixed, environment-scoped and injection resistant; deep links require exact public paths',()=>{
 for(const card of [...CONTRIBUTION_PATHS,...WELFARE_PATHS])assert.equal(participationURL(card.key,true),'https://speakout-portal-staging.web.app'+PARTICIPATION_LINKS[card.key]);
 for(const input of [null,'__proto__','constructor','https://unsafe.test','../../admin','x?uid=1']){assert.equal(participationURL(input),null);assert.equal(articleURL(input),null);}
 assert.equal(articleURL('safe-id_1',true),'https://speakout-portal-staging.web.app/pages/article.html?id=safe-id_1');
 for(const department of ['events','contribution','welfare']){const url='speakout-community-dev://department/'+department+'/participate';assert.deepEqual(parseDepartmentLink(url),{tab:'explore',department,participation:department});for(const suffix of ['/','?uid=x','#token','/private'])assert.equal(parseDepartmentLink(url+suffix),null);}
});
test('projection, local calendar filters and dates retain only safe public records',()=>{
 const result=projectCommunityNews({schemaVersion:1,truncated:true,items:[entry('ok',{externalUrl:'https://unsafe.test',ownerEmail:'private'}),entry('new',{status:'active',date:'2027-01-02',category:'school'}),entry('undated',{date:'2026-02-31'}),entry('hidden',{status:'hidden'}),entry('draft',{status:'draft'}),entry('bad?uid=x'),entry('badcategory',{category:'constructor'}),entry('ok',{title:'duplicate'}),entry('empty',{title:''})]});
 assert.deepEqual(result.items.map(x=>x.id),['new','ok','undated']);assert.deepEqual(newsMonths(result.items),['2027-01','2026-12']);assert.equal(result.items[2].date,'');assert.equal(newsDateLabel(''),'No date listed');
 assert.deepEqual(Object.keys(result.items[1]).sort(),['category','date','description','hasArticle','id','location','title']);
 assert.deepEqual(filterCommunityNews(result.items,'workshop','event','2026-12').map(x=>x.id),['ok']);
 assert.deepEqual(filterCommunityNews(result.items,'unsafe'),[]);assert.deepEqual(filterCommunityNews(result.items,'','constructor' as never),[]);
 assert.equal(validNewsDate('2024-02-29'),'2024-02-29');assert.equal(validNewsDate('2025-02-29'),'');assert.equal(validNewsDate('2026-12-23T00:00:00Z'),'');
 for(const raw of [null,{}, {schemaVersion:2,items:[],truncated:false},{schemaVersion:1,items:Array(31).fill(entry('x')),truncated:false}])assert.throws(()=>projectCommunityNews(raw));
});
test('explicit anonymous GET uses fixed endpoint, omits credentials and rejects failed or cancelled responses',async()=>{
 let calls=0;
 const fetcher:typeof fetch=async(url,options)=>{calls++;assert.equal(url,'https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/community/news');assert.equal(options?.method,'GET');assert.equal(options?.credentials,'omit');assert.equal(options?.cache,'no-store');assert.equal(options?.redirect,'error');assert.equal(options?.headers,undefined);return new Response(JSON.stringify({schemaVersion:1,items:[entry('safe')],truncated:false}),{headers:{'content-type':'application/json'}});};
 assert.equal((await readCommunityNews(true,undefined,fetcher)).items[0].id,'safe');const c=new AbortController();c.abort();await assert.rejects(readCommunityNews(true,c.signal,fetcher));assert.equal(calls,1);
 await assert.rejects(readCommunityNews(false,undefined,async()=>new Response('bad',{status:503})));
 await assert.rejects(readCommunityNews(false,undefined,async()=>new Response('{}',{headers:{'content-type':'text/html'}})));
});
