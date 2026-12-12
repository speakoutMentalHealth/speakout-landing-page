import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html'),css=read('css/pages/premium-homepage-pilot.css'),auth=read('js/auth-access.js');
test('premium homepage offers real sign-in and registration routes',()=>{
 assert.match(html,/href="auth\/auth\.html#join"/);
 assert.match(html,/href="auth\/auth\.html#login"/);
 assert.match(auth,/location\.hash === "#join"/);
 assert.match(auth,/loginPanel/);
 for(const path of ['auth/auth.html','e-library.html','school-without-walls.html','radio.html','tv.html','kiddies-tv.html']) assert.ok(existsSync(new URL('../'+path,import.meta.url)),path);
});
test('premium homepage remains scoped, responsive and motion accessible',()=>{
 assert.match(html,/so-public-home so-premium-pilot/);
 assert.match(html,/css\/pages\/premium-homepage-pilot\.css/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/max-width:600px/);
 assert.match(css,/\.pilot-action\[hidden\]\{display:none!important\}/);
 assert.match(html,/js\/account-controls\.js/);
 assert.match(html,/js\/home-v4\.js/);
 assert.match(html,/production-ready\.js/);
});
