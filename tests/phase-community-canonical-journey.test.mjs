import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {posix} from 'node:path';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const map=JSON.parse(read('data/community-journey-map.json'));
function ancestry(p){const out=[];let sibling=map.routes[p].parent;while(sibling){assert.ok(map.routes[sibling],sibling);assert.ok(!out.includes(sibling),p+' cycle');out.unshift(sibling);sibling=map.routes[sibling].parent;}return out;}
test('Each defined journey is a real document with a single root and an explicit parent chain',()=>{
 for(const [p,r] of Object.entries(map.routes)){
  assert.ok(existsSync(new URL(p,root)),p);
  const a=ancestry(p);
  if(p!==map.root)assert.equal(a[0],map.root,p);
  if(['focused','protected'].includes(r.kind))continue;
  const h=read(p);
  assert.match(h,/community-journey-system\.css/);
  assert.ok(h.includes('data-journey-page="'+r.kind+'"'),p);
  if(p===map.root)continue;
  const nav=[...h.matchAll(/<nav\b[^>]*data-journey-path[^>]*>([\s\S]*?)<\/nav>/g)];
  assert.equal(nav.length,1,p);
  let hrefs=[...nav[0][1].matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(x=>posix.normalize(posix.join(posix.dirname(p),x[1])));
  if(p==='community-classroom.html')hrefs=[...new Set(hrefs)]; // dynamic wing fallback uses the classroom index before the route is resolved
  assert.deepEqual(hrefs,a,p);
 }
});
test('Home and directory primary cards converge on one canonical route for each department',()=>{
 const home=read(map.root),dir=read('community-departments.html');
 for(const [id,path] of Object.entries(map.canonicalDepartments)){
  const card=dir.match(new RegExp('<article class="department" id="department-'+id+'"[^>]*>([\\s\\S]*?)</article>'))?.[1];
  assert.ok(card,id);
  assert.deepEqual([...card.matchAll(/class="department-entrance" href="([^"]+)"/g)].map(m=>m[1]),[path],id);
 }
 assert.deepEqual([...home.matchAll(/class="feature" href="([^"]+)"/g)].map(x=>x[1]),['school-without-walls.html','library-welcome.html','community-skills.html','mindcheck-community.html']);
 assert.doesNotMatch(home,/href="community-classroom\.html|href="community-curriculum\.html|href="talent-school-start\.html/);
 assert.match(read('school-without-walls.html'),/href="talent-school-start\.html#national-pathway"/);
 for(const [alias,entry] of Object.entries(map.aliases)){assert.ok(existsSync(new URL(alias,root)),alias);assert.ok(map.routes[entry.target],entry.target);}
});
test('Protected and focused pages retain their own access and workspace boundary',()=>{
 for(const p of ['community-member-classroom.html','community-member-curriculum.html','school-commercial.html','course-player.html','book-reader.html']){
  assert.ok(['protected','focused'].includes(map.routes[p].kind));
  assert.doesNotMatch(read(p),/data-journey-page|data-journey-path/);
 }
 const sw=read('community-sw.js');
 assert.doesNotMatch(sw,/'community-(?:account|passport|member-classroom|member-curriculum)\.html'|'school-commercial\.html'/);
 assert.match(sw,/community-journey-system\.css/);
});
