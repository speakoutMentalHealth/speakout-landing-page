import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const slugs=['reception','academy','library','children','wellbeing','welfare','media','events','contribution','recreation'];
const nav={home:'community.html',departments:'community-departments.html',passport:'community-passport.html',account:'community-account.html'};
test('Community routes are independent HTML pages, not hash navigation',()=>{
 for(const path of ['community.html','community-departments.html','community-campus.html','community-account.html']){
  const source=read(path);
  for(const [key,dest] of Object.entries(nav))assert.match(source,new RegExp('href="'+dest+'" data-nav="'+key+'"'));
  assert.equal((source.match(/<h1\b/g)||[]).length,1,path);
  assert.doesNotMatch(source,/href="#(?:home|departments|passport|campus|account|department-[^"]+)"/);
 }
 assert.equal((read('community-departments.html').match(/data-department="/g)||[]).length,10);
 assert.doesNotMatch(read('community.html'),/data-department=|data-community-workspace/);
 assert.match(read('community-account.html'),/data-community-workspace hidden/);
 assert.doesNotMatch(read('community-sw.js'),/community-account\.html|community-passport\.html/);
});
test('Each department has four direct URLs and complete original content by topic',()=>{
 for(const s of slugs){
  const pages=['','-resources','-activity','-related'];
  for(const page of pages){
   const path='entrances/'+s+page+'.html',c=read(path);
   for(const t of pages){const canonical=JSON.parse(read('data/community-journey-map.json')).canonicalDepartments[s];const target=t===''&&page!==''&&canonical!=='entrances/'+s+'.html'?'../'+canonical:s+t+'.html';assert.ok(c.includes('href="'+target+'"'),path+' '+t);}
   assert.equal((c.match(/<h1\b/g)||[]).length,1,path);
   assert.equal((c.match(/class="station-card"/g)||[]).length,page==='-activity'?3:0,path);
   assert.equal((c.match(/class="resource-card"/g)||[]).length,page==='-resources'?6:0,path);
   assert.doesNotMatch(c,/<a[^>]+href="#(?:start|department-toolkit|department-activity|related-departments)"/);
  }
 }
});
test('Public programs are independent pages and home uses a real ecosystem route',()=>{
 assert.match(read('index.html'),/href="ecosystem\.html"/);
 assert.doesNotMatch(read('index.html'),/href="#ecosystem-heading"/);
 for(const id of ['school-clubs','mindcheck','academy','teachers','parents','leadership','community','ambassador','safeguarding']){
  assert.match(read('pages/programs.html'),new RegExp('href="program-'+id+'\\.html"'));
  assert.ok(existsSync(new URL('../pages/program-'+id+'.html',import.meta.url)));
  assert.ok(read('pages/program-'+id+'.html').includes('class="program-details"'));
 }
});
test('The account shell remains private and legacy links are fixed-list only',()=>{
 const cfg=JSON.parse(read('firebase.json'));
 const account=cfg.hosting.headers.find(x=>x.source==='/community-account.html');
 assert.equal(account.headers[0].value,'private, no-store');
 const legacy=read('js/legacy-page-links.js');
 assert.match(legacy,/Object\.hasOwn/);
 assert.match(legacy,/location\.replace\(new URL\(target,location\.href\)\)/);
});

// Old bookmarks and same-document hash changes must both reach real pages.
test('legacy bookmarks redirect on initial load and hash changes without redirecting ordinary anchors',async()=>{
 const {runInNewContext}=await import('node:vm');
 const {readFileSync}=await import('node:fs');
 const script=readFileSync(new URL('../js/legacy-page-links.js',import.meta.url),'utf8');
 let result=null,listener=null;
 const location={pathname:'/entrances/academy.html',hash:'#department-toolkit',href:'https://example.com/entrances/academy.html#department-toolkit',replace:url=>{result=url.href}};
 runInNewContext(script,{URL,location,addEventListener:(event,fn)=>{if(event==='hashchange')listener=fn}});
 assert.equal(result,'https://example.com/entrances/academy-resources.html');
 location.hash='#department-activity';listener();assert.equal(result,'https://example.com/entrances/academy-activity.html');
 result=null;location.hash='#main';listener();assert.equal(result,null);
});
