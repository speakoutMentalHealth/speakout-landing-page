import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const config=JSON.parse(read('firebase.json')).hosting;
const former=[
 'community-curriculum.html','community-classroom.html','community-school-nursery.html',
 'community-school-primary.html','community-school-junior.html','community-school-senior.html',
 'community-member-classroom.html','community-member-curriculum.html','digital-school.html',
 'digital-classroom.html','digital-subject.html','pages/primary-learning-home.html',
 'pages/primary-learning-preview.html','pages/primary-1-english-guided-lesson.html',
 'pages/primary-1-maths-guided-lesson.html','pages/primary-english-guided-lessons.html',
 'pages/academy-native-catalogue.html','pages/academy-native-lessons.html'
];
test('school cutover redirects all known former grade entry points and excludes archived HTML from deployment',()=>{
 const destinations=config.redirects.filter(r=>r.destination==='/structured-school.html');
 assert.deepEqual(destinations.map(r=>r.source.slice(1)).sort(),[...former].sort());
 for(const path of former){
  assert.ok(config.ignore.includes(path),path+' must not be published');
  assert.deepEqual(config.redirects.find(r=>r.source==='/'+path),{source:'/'+path,destination:'/structured-school.html',type:302});
 }
});
test('Library and school account remain separate, while offline access is reference-only',()=>{
 const worker=read('community-sw.js'),offline=read('community-offline.html');
 for(const path of former){
  assert.ok(!worker.includes("'"+path+"'"),path+' must not be cached');
  assert.ok(!offline.includes('href="'+path),path+' must not be displayed');
 }
 assert.ok(!worker.includes("'structured-school.html'"));
 for(const path of ['library-welcome.html','e-library.html','book-reader.html','structured-school.html']){
  assert.ok(!config.ignore.includes(path),path);
  assert.ok(!config.redirects.some(r=>r.source==='/'+path),path);
 }
 assert.match(offline,/href="library-welcome.html"/);
 assert.match(offline,/href="structured-school.html"/);
 assert.match(offline,/not academic credit/);
 assert.ok(config.headers.some(rule=>rule.source==='/structured-school.html'&&rule.headers.some(h=>h.key==='Cache-Control'&&h.value==='private, no-store')));
 assert.match(read('community-passport.html'),/href="structured-school.html\?account=1"/);
});

test('GitHub Pages custom domain excludes every archived HTML and emits redirect aliases',()=>{
 const pages=read('_config.yml'),stub=read('school-cutover-redirect.html');
 assert.match(pages,/jekyll-redirect-from/);
 for(const path of former){
  assert.ok(pages.includes('  - '+path+'\n'),path+' must not be copied by Jekyll');
  assert.ok(stub.includes('  - /'+path+'\n'),path+' must have a static redirect alias');
 }
 assert.match(stub,/content="0; url=\/structured-school.html"/);
 assert.ok(config.ignore.includes('school-cutover-redirect.html'));
 assert.ok(!pages.includes('  - library-welcome.html\n'));
});
