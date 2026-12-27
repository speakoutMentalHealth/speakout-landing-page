import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const departments=['reception','academy','library','children','wellbeing','welfare','media','events','contribution','recreation'];
const links=s=>[...s.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
test('The public home explains the organisation before exposing six direct visitor pathways',()=>{
 const s=read('index.html'),h=s.match(/<div class="hero-copy">[\s\S]*?<\/div>\s*<\/div>/)[0];
 assert.match(h,/SpeakOut Mental Health Outreach brings mental wellbeing, education and opportunity together/);
 assert.match(h,/class="pilot-action pilot-primary" href="community.html"/);
 assert.doesNotMatch(h,/auth\.html/);
 const cards=[...s.matchAll(/class="journey-path-card" href="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(cards,['mindcheck-community.html','school-without-walls.html','community-school-partners.html','library-welcome.html','community-media.html','community.html']);
 for(const path of cards)assert.ok(existsSync(new URL('../'+path,import.meta.url)),path);
});
test('Service directory groups 15 distinct direct destinations into five visitor needs',()=>{
 const s=read('ecosystem.html'),section=s.match(/<section class="so-ecosystem-section"[\s\S]*?<\/section>/)[0];
 assert.equal((section.match(/class="journey-directory-group"/g)||[]).length,5);
 assert.equal(links(section).length,15);assert.equal(new Set(links(section)).size,15);
 assert.ok(links(section).every(p=>!p.startsWith('#')));
 assert.match(s,/class="container journey-directory-next"><a href="community-departments.html"/);
});
test('Each of ten departments has one clearly labelled direct entrance',()=>{
 const s=read('community-departments.html');
 const map=JSON.parse(read('data/community-journey-map.json')).canonicalDepartments;
 const entrances=[...s.matchAll(/class="department-entrance" href="([^"]+)">Open ([^<]+)/g)];
 assert.equal(entrances.length,10);
 assert.deepEqual(entrances.map(m=>m[1]).sort(),Object.values(map).sort());
 assert.equal(new Set(entrances.map(m=>m[2])).size,10);
});
test('Forty independent pages preserve location, return routes and connected journey destinations',()=>{
 const map=JSON.parse(read('data/community-journey-map.json'));
 const canonical=Object.fromEntries(Object.entries(map.canonicalDepartments).map(([key,path])=>[key,path.startsWith('entrances/')?path.slice(10):'../'+path]));
 for(const d of departments){
  const related=read('entrances/'+d+'-related.html');
  const expected=[...related.matchAll(/class="related-card" href="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(expected.length,3);assert.ok(expected.every(x=>Object.values(canonical).includes(x)&&x!==canonical[d]));
  for(const suffix of ['','-resources','-activity','-related']){
   const path='entrances/'+d+suffix+'.html',s=read(path);
   const crumb=s.match(/<nav class="so-path"[^>]*data-journey-path[\\s\\S]*?<\\/nav>/)[0];
   const chain=[];let parent=map.routes[path].parent;while(parent){chain.unshift('../'+parent);parent=map.routes[parent].parent;}
   assert.deepEqual(links(crumb),chain);
   if(suffix!=='-related'){
    const next=s.match(/<div class="journey-onward-grid">[\\s\\S]*?<\\/div>/)[0];
    assert.deepEqual(links(next),expected);
   }
  }
 }
 // Every department has an escape to the same directory, so every other department is two clicks away even when a related path isn't shown.
 for(const d of departments)assert.match(read('entrances/'+d+'.html'),/href="..\/community-departments\.html"/);
});
test('Core service hubs return to their actual department and the common directory',()=>{
 for(const [page,d] of [['community-media','media'],['community-kiddies','children'],['mindcheck-community','wellbeing'],['community-welfare','welfare'],['community-events','events'],['community-contribution','contribution']]){
  const s=read(page+'.html');assert.match(s,new RegExp('href="entrances/'+d+'\\.html"'));
  assert.match(s,/href="community-departments.html">All departments/);
  assert.doesNotMatch(s,/href="entrances\/[a-z]+\.html">← (?:Back to )?Community<\/a>/);
 }
});
