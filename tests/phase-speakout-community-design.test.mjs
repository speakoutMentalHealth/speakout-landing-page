import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DEPARTMENTS, DEPARTMENT_EXPERIENCE } from '../apps/community-mobile/src/community.ts';
import { colors } from '../apps/community-mobile/src/design.ts';

const html=readFileSync(new URL('../community-departments.html',import.meta.url),'utf8');
const campus=readFileSync(new URL('../community-campus.html',import.meta.url),'utf8');
const passport=readFileSync(new URL('../community-passport.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../css/pages/community-app.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../js/community-app.js',import.meta.url),'utf8');
const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('the public web community has the same stable department IDs and destinations as both native clients',()=>{
  const cards=[...html.matchAll(/<article class="department" id="department-([^"]+)" data-department="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length,DEPARTMENTS.length);
  for(const department of DEPARTMENTS){
    const match=cards.find(card=>card[1]===department.id);
    assert.ok(match,`missing ${department.id}`);
    assert.equal(match[1],match[2]);
    const target=department.web?.replace('https://speakoutmentalhealth.org/','')??'entrances/recreation.html';
    assert.ok(match[3].includes(`href="${target}"`),`incorrect destination ${department.id}`);
  }
  assert.match(home,/href="community\.html"/);
  assert.match(html,/href="auth\/auth\.html#login"/);
  assert.match(html,/<script type="module" src="js\/account-controls\.js"><\/script>/);
  assert.match(html,/data-account-slot/);
  assert.match(passport,/href="credential-passport\.html"/);
  assert.match(campus,/not an existing venue or construction-ready plan/);
});
test('public directory uses the shared semantic colors and has no separate authentication or storage except the non-identifying photo preference',()=>{
  for(const key of ['navy','deep','blue','ink','paper','muted','line','gold','green'])assert.ok(css.toLowerCase().includes(colors[key].toLowerCase()),key);
  // Preserve the no-private-storage constraint, allowing only the exact boolean display preference.
  assert.match(js,/const preferenceKey='speakout-community-low-data'/);
  assert.match(js,/localStorage\.getItem\(preferenceKey\)==='1'/);
  assert.match(js,/localStorage\.setItem\(preferenceKey,'1'\)/);
  assert.match(js,/localStorage\.removeItem\(preferenceKey\)/);
  const withoutPreference=js.replace(/localStorage\.getItem\(preferenceKey\)|localStorage\.setItem\(preferenceKey,'1'\)|localStorage\.removeItem\(preferenceKey\)/g,'');
  assert.doesNotMatch(withoutPreference,/localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|firebase|secret/i);
  assert.match(html,/class="directory-controls" data-enhance hidden/);
  assert.match(css,/prefers-reduced-motion/);
  assert.equal((html.match(/data-department="/g)||[]).length,10);
});

test('web department journeys expose one canonical entrance without competing service links',()=>{
  for(const department of DEPARTMENTS){
    const card=html.match(new RegExp('<article class="department" id="department-'+department.id+'"[^>]*>([\\s\\S]*?)</article>'))?.[1];
    assert.ok(card,department.id);
    const primary=[...card.matchAll(/class="department-entrance" href="([^"]+)"/g)];
    assert.equal(primary.length,1,department.id);
    const target=department.web?.replace('https://speakoutmentalhealth.org/','')??'entrances/recreation.html';
    assert.equal(primary[0][1],target,department.id);
    assert.doesNotMatch(card,/class="service-link"/);
    assert.ok(card.includes('Conceptual facility, not an existing venue.'));
  }
});
