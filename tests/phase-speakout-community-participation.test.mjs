import {requestedCommunityEntry} from "../js/community-entry-policy.js";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {communityNewsProjection,communityNewsQuery,isCommunityNewsRequest} from '../workers/platform-api/src/community-news.js';
import {CONTRIBUTION_PATHS,WELFARE_PATHS,participationURL} from '../js/community-participation-model.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const site='https://speakoutmentalhealth.org/';
const row=(id,props={},collection='newsEvents')=>({document:{name:'projects/project/databases/(default)/documents/'+collection+'/'+id,fields:Object.fromEntries(Object.entries({title:'Public title',description:'Public description',category:'event',date:'2026-12-23',location:'Public venue',status:'published',body:'Article body only on canonical website',authorEmail:'private',url:'https://unsafe.test',...props}).map(([k,v])=>[k,{stringValue:v}]))}});
test('Worker queries only the existing public collection and independently excludes hidden, malformed, spoofed and private records',()=>{
 const query=communityNewsQuery();assert.deepEqual(query.from,[{collectionId:'newsEvents'}]);assert.equal(query.limit,30);assert.equal(query.where.fieldFilter.field.fieldPath,'status');assert.deepEqual(query.where.fieldFilter.value.arrayValue.values,[{stringValue:'active'},{stringValue:'published'}]);
 assert.deepEqual(query.select.fields.map(x=>x.fieldPath),['title','description','category','date','location','status','body']);
 const value=communityNewsProjection([row('published'),row('active',{status:'active',date:'2026-12-24',body:''}),row('draft',{status:'draft'}),row('hidden',{status:'hidden'}),row('other',{},'privateCases'),row('bad?uid=x'),row('badcat',{category:'constructor'}),row('published',{title:'dup'}),{readTime:'2026-12-23T00:00:00Z'}],'project');
 assert.deepEqual(value.items.map(x=>x.id),['active','published']);assert.equal(value.items[0].hasArticle,false);assert.equal(value.items[1].hasArticle,true);assert.deepEqual(Object.keys(value.items[1]).sort(),['category','date','description','hasArticle','id','location','status','title']);assert.doesNotMatch(JSON.stringify(value),/Article body|private|unsafe|draft|hidden/);
 assert.deepEqual(communityNewsProjection([{readTime:'valid'}],'project'),{schemaVersion:1,items:[],truncated:false});assert.throws(()=>communityNewsProjection(null,'project'));assert.throws(()=>communityNewsProjection([{error:{message:'private'}}],'project'));assert.throws(()=>communityNewsProjection([{}],'project'));
 assert.equal(communityNewsProjection(Array.from({length:30},(_,i)=>row('id'+i)),'project').truncated,true);
});
test('public endpoint rejects query, private authentication or non-GET requests; errors no-store and sanitized',()=>{
 const url='https://api.test/v1/community/news';
 assert.equal(isCommunityNewsRequest(new Request(url)),true);
 for(const r of [new Request(url+'?uid=x'),new Request(url,{method:'POST'}),new Request(url,{headers:{Authorization:'Bearer test'}})])assert.equal(isCommunityNewsRequest(r),false);
 const worker=read('workers/platform-api/src/index.js');const route=worker.slice(worker.indexOf('if(path==="/v1/community/news")'),worker.indexOf('const publicGetPaths'));
 assert.match(route,/cache-control":"no-store"/);assert.match(route,/communityNewsQuery\(\)/);assert.match(route,/communityNewsProjection/);assert.match(route,/isCommunityNewsRequest/);assert.doesNotMatch(route,/error\.message|getDocument\(|authenticatedUser\(/);
});
test('web and native model match exactly; routes and visible directory cards are canonical; no new forms or private record handling',()=>{
 assert.equal(read('js/community-participation-model.js'),read('apps/community-mobile/src/participation-model.js'));
 for(const mode of ['events','contribution','welfare']){
  const page=read('community-'+mode+'.html');assert.match(read('community-departments.html'),new RegExp('href="community-'+mode+'\\.html"'));assert.match(page,/<header[^>]*data-no-sign-in-metrics/);assert.match(page,/src="js\/account-controls\.js"/);assert.doesNotMatch(page,/<form|<iframe|<video|type="password"/);
  for(const [,key,href] of page.matchAll(/data-participation-link="([^"]+)" href="([^"]+)"/g)){const url=new URL(href,site);const entry=url.pathname==="/auth.html"?requestedCommunityEntry(url.search):null;assert.equal(entry?new URL(entry.path,site).href:url.href,participationURL(key));if(entry)assert.ok(["student-volunteering","library-author"].includes(url.searchParams.get("communityEntry")));}
  if(mode!=='events'){assert.doesNotMatch(page,/<input\b|community-events-web\.js|\/v1\/community\/news/);const cards=mode==='welfare'?WELFARE_PATHS:CONTRIBUTION_PATHS;for(const item of cards)assert.match(page,new RegExp('class="path-card" data-participation-link="'+item.key+'"'));}
  assert(!read('community-sw.js').includes("'community-"+mode+".html'"));
 }
 const web=read('js/community-events-web.js'),model=read('js/community-participation-model.js'),app=read('apps/community-mobile/App.tsx'),native=read('apps/community-mobile/src/ParticipationHub.tsx');
 assert.match(web,/load\.addEventListener\('click'/);assert.match(web,/\.textContent/);assert.doesNotMatch(web,/\.innerHTML|localStorage|sessionStorage|indexedDB/);assert.match(model,/credentials:'omit',cache:'no-store',redirect:'error'/);
 const handoff=app.slice(app.indexOf('const openParticipationWeb='),app.indexOf('const load = useCallback'));assert(handoff.indexOf('await logout(')<handoff.indexOf('await Linking.openURL(url)'));assert.doesNotMatch(handoff,/getIdToken|WebView|postMessage/);
 assert.match(native,/!lowData&&<Image/);assert.match(native,/AppState.addEventListener/);assert.match(native,/if\(!events\|\|controller\.current\|\|launching\.current\)return/);
 assert.match(read('community-welfare.html'),/does not collect health information/);assert.match(read('community-events.html'),/not a booking calendar/);
 assert.match(read('community-contribution.html'),/No new application record/);assert(!read('community-sw.js').includes("'/v1/community/news'"));
});
