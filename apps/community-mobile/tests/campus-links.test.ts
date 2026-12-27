import assert from 'node:assert/strict';
import {test} from 'node:test';
import {campusWebURL,type CampusLink} from '../src/campus-links.ts';

test('national competition route is a public fixed HTTPS destination without credentials',()=>{
  for(const staging of [false,true]) {
    const route=new URL(campusWebURL('talent',staging)!);
    assert.equal(route.origin,staging?'https://speakout-portal-staging.web.app':'https://speakoutmentalhealth.org');
    assert.equal(route.pathname,'/talent-school-start.html');
    assert.equal(route.hash,'#national-pathway');
    assert.equal(route.search,'');
    assert.equal(route.username,'');
    assert.equal(route.password,'');
  }
  for(const value of ['https://example.test','__proto__','constructor','talent?token=bogus']) {
    assert.equal(campusWebURL(value as CampusLink),undefined);
  }
});
test('existing school and account handoff targets are preserved',()=>{
  for(const [target,path] of Object.entries({campus:'/school-without-walls.html',classroom:'/community-member-classroom.html',tertiary:'/campus-tertiary.html',schools:'/community-school-partners.html',passport:'/community-passport.html',account:'/community-account.html'})) {
    assert.equal(new URL(campusWebURL(target as CampusLink)!).pathname,path);
  }
});
