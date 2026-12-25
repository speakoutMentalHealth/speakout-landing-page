import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SURFACE_PAGES} from './community-surface-inventory.mjs';
const read=p=>readFileSync(new URL('../'+p, import.meta.url),'utf8');
const style=read('css/pages/community-surface-system.css');
test('every approved department and dashboard document opts into one visual-only surface family',()=>{
  const entries=Object.entries(SURFACE_PAGES).flatMap(([family,pages])=>pages.map(path=>({family,path})));
  assert.equal(entries.length,41);
  assert.equal(new Set(entries.map(e=>e.path)).size,41);
  for(const {family,path} of entries){
    const html=read(path),prefix=path.includes('/')?'../':'';
    assert.ok(html.match(/<body\b[^>]*>/i)?.[0].includes('data-community-surface="'+family+'"'),path);
    assert.ok(html.includes('href="'+prefix+'css/pages/community-surface-system.css" data-community-design'),path);
    assert.equal((html.match(/data-community-design/g)||[]).length,1,path);
    assert.match(html,/js\/account-controls\.js/,path);
  }
});
test('visual enhancement is screen-only with solid fallback, reduced transparency and forced-color support',()=>{
  assert.match(style,/@media screen/);
  assert.match(style,/--cs-glass:#ffffff/);
  assert.match(style,/prefers-reduced-transparency:reduce/);
  assert.match(style,/forced-colors:active/);
  assert.match(style,/--cs-tap:44px/);
  assert.match(style,/data-learner-appearance="dark"/);
  assert.doesNotMatch(style,/\b(?:visibility|pointer-events|position|z-index)\s*:/i);
  assert.doesNotMatch(style,/\bdisplay\s*:\s*none|(?:firebase|fetch\(|localStorage|sessionStorage)/i);
  assert.doesNotMatch(style,/\.reader-content|\.chapter-body|\.reading\s*[{,]/);
});
test('existing authenticated forms and access markers remain present and public return links are same-origin',()=>{
  const required={
    'admin.html':['auth-guard.js','id="logoutBtn"','data-tab="users"'],
    'kiddies.html':['protected-page-guard.js','auth-guard.js'],
    'student-dashboard.html':['js/learner/student-dashboard.js','id="roleNav"'],
    'volunteer-dashboard.html':['volunteer-auth-pending','id="intakeForm"','id="credentialForm"'],
    'credential-passport.html':['id="credentialForm"','id="submitBtn"'],
    'submit-book.html':['id="submissionForm"','id="paidFields"','id="submitButton"'],
    'book-reader.html':['id="readerToolbar"','id="readerSidebar"'],
    'admin-kiddies-tv.html':['id="video-form"','js/kiddies-tv-admin-phase3-20261101.js'],
    'tv.html':['id="moodRail"','js/speakout-tv.js']
  };
  for(const [path,fragments] of Object.entries(required))for(const fragment of fragments){
    assert.ok(read(path).includes(fragment),path+' '+fragment);
  }
  for(const path of Object.values(SURFACE_PAGES).flat()){
    const html=read(path);
    for(const match of html.matchAll(/<a class="cs-community-link" href="([^"]+)"/g)){
      assert.equal(match[1],path.includes('/')?'../community.html':'community.html',path);
    }
  }
});
