import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Both dedicated classrooms have one clear permanent exit with safe static fallback',()=>{
 for(const p of ['community-classroom.html','community-member-classroom.html']){
  const html=read(p);
  assert.match(html,/body data-classroom-focus="true"/);
  assert.equal([...html.matchAll(/id="classroom-exit"/g)].length,1);
  assert.match(html,/id="classroom-exit"[^>]*href="community-curriculum.html"[^>]*>.*Exit class/);
  assert.match(html,/id="classroom-focus-title"/);
  assert.match(html,/classroom\.css\?v=20261230-reviewed013/);
 }
});
test('Focused workspace hides campus chrome and keeps lesson and privacy controls',()=>{
 const css=read('css/pages/community-classroom.css'),js=read('js/community-classroom.js');
 for(const selector of ['.sitebar','.so-campus-global','.so-campus-local','.learner-trail','.footer','#member-entry','.learner-note a'])assert.ok(css.includes(selector),selector);
 assert.match(css,/\.classroom-focus-bar\{position:sticky;top:0/);
 assert.match(css,/\.classroom-exit:focus-visible/);
 assert.match(js,/exit\.href=account\?'community-member-classroom.html':'community-school-'\+wing\+'\.html'/);
 assert.match(js,/delete document.body.dataset.classroomActive/);
 assert.match(js,/q\('classroom-remember'\)/);
 assert.match(js,/visitNotes.clear\(\)/);
 assert.doesNotMatch(js,/requestFullscreen|preventDefault\(\).*popstate|Open my private classroom|fullCatalogue\(/);
 for(const wing of ['nursery','primary','junior','senior']){
  const html=read('community-school-'+wing+'.html');
  assert.match(html,/href="community-member-classroom.html">My saved practice/);
  assert.match(html,/Browse all resources/);
  assert.doesNotMatch(html,/data-classroom-focus="true"/);
 }
});
