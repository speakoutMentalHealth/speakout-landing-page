import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sessions,getSession,dateLabel,allowedVideoURL,calendarText,csvCell} from '../js/speakout-live-catalogue.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('104 distinct planned dates and titles, 52 per track, correct inaugural session',()=>{
 assert.equal(sessions.length,104);assert.equal(new Set(sessions.map(s=>s.id)).size,104);assert.equal(new Set(sessions.map(s=>s.title)).size,104);
 assert.equal(sessions.filter(s=>s.track==='Education').length,52);assert.equal(sessions.filter(s=>s.track==='Wellbeing').length,52);
 assert.equal(sessions[0].id,'2027-01-01');assert.match(sessions[0].title,/24 Hours to Live/);assert.equal(sessions[1].id,'2027-01-06');assert.equal(sessions[2].id,'2027-01-09');assert.equal(getSession('2027-01-02'),undefined);assert.equal(getSession('2027-12-25'),undefined);assert.ok(getSession('2027-12-28'));assert.match(dateLabel(sessions[0].start),/WAT/);
 assert.equal(getSession('invalid'),undefined);assert.ok(sessions.every(s=>s.title&&s.start.startsWith('2027-')));
});
test('valid meeting and YouTube URLs normalize; deceptive and unsafe URLs denied',()=>{
 assert.equal(allowedVideoURL('https://meet.google.com/abc-defg-hij?x=y','meet'),'https://meet.google.com/abc-defg-hij');
 assert.equal(allowedVideoURL('https://youtu.be/abcdefghijk','youtube'),'https://www.youtube.com/watch?v=abcdefghijk');
 for(const u of ['javascript:alert(1)','https://meet.google.com.evil.test/abc-defg-hij','https://evil.test/?v=abcdefghijk','https://youtube.com@evil.test/watch?v=abcdefghijk','http://youtube.com/watch?v=abcdefghijk','https://www.youtube.com:444/watch?v=abcdefghijk'])assert.equal(allowedVideoURL(u,'youtube'),'');
 assert.equal(allowedVideoURL('https://meet.google.com/abc','meet'),'');
});
test('X Spaces public links normalize and reject unsafe or wrong-provider inputs',()=>{
 const expected='https://x.com/i/spaces/1ZkKzYwVJjvJv';
 for(const input of [expected,expected+'?s=20',expected+'/',expected.replace('x.com','twitter.com')])assert.equal(allowedVideoURL(input,'spaces'),expected);
 for(const bad of ['https://x.com.evil.test/i/spaces/1ZkKzYwVJjvJv','https://x.com@evil.test/i/spaces/1ZkKzYwVJjvJv','http://x.com/i/spaces/1ZkKzYwVJjvJv','https://x.com:444/i/spaces/1ZkKzYwVJjvJv','https://x.com/i/spaces/a','https://x.com/i/spaces/1ZkKzYwVJjvJv/extra','https://x.com/other','https://youtu.be/abcdefghijk','javascript:alert(1)'])assert.equal(allowedVideoURL(bad,'spaces'),'',bad);
 assert.equal(allowedVideoURL('https://youtu.be/abcdefghijk','wrong'),'');
 const p=read('speakout-live.html'),a=read('admin-live.html'),j=read('js/speakout-live.js'),admin=read('js/admin-live.js'),rules=read('firebase/firestore.rules');
 assert.match(p,/id="spaces" class="button secondary" hidden/);
 assert.match(a,/id="spaces" type="url"/);
 assert.match(j,/link\('spaces',\['open','closed'\].includes\(d.state\)&&now<end/);
 assert.match(admin,/spacesUrl:spaces/);
 assert.ok(rules.includes("!('spacesUrl' in d)"));
 assert.ok(rules.includes("https://x[.]com/i/spaces/[A-Za-z0-9]{8,40}"));
});
test('calendar uses UTC equivalent of WAT and one-hour duration',()=>{
 const ics=calendarText(sessions[0]);assert.match(ics,/DTSTART:20270101T180000Z/);assert.match(ics,/DTEND:20270101T190000Z/);assert.match(ics,/BEGIN:VEVENT/);assert.match(ics,/END:VCALENDAR\r\n$/);
});
test('CSV formula injection mitigation and escaped quotes',()=>{
 assert.equal(csvCell('=CMD()'),'"\'=CMD()"');assert.equal(csvCell('  +1'),'"\'  +1"');assert.equal(csvCell('A "B"'),'"A ""B"""');
});
test('community and administrator entry points and no wildcard security fallback',()=>{
 for(const path of ['community.html','community-events.html'])assert.match(read(path),/href="speakout-live.html"/);
 assert.match(read('admin-dashboard.html'),/href="admin-live.html"/);
 const rules=read('firebase/firestore.rules');assert.match(rules,/match \/liveEvents\/\{eventId\}/);assert.match(rules,/match \/liveCertificateChecks\/\{code\}/);
 const fallback=rules.slice(rules.indexOf('match /{collection}/{document=**}'));
 assert.equal((fallback.match(/!\(collection in \["liveEvents", "liveCertificateChecks", "liveCertificateClaims"\]\)/g)||[]).length,4);
 assert.match(rules,/request.auth.token.email_verified == true/);assert.match(rules,/allow list: if isSuperAdmin\(\) && request.query.limit != null && request.query.limit <= 100/);
});
test('public and admin pages refer to present controls and scripts',()=>{
 for(const [html,js] of [['speakout-live.html','js/speakout-live.js'],['admin-live.html','js/admin-live.js']]){
  const source=read(html),script=read(js);for(const m of script.matchAll(/\$\('([a-zA-Z0-9-]+)'\)/g))assert.ok(source.includes('id="'+m[1]+'"'),html+': missing '+m[1]);
  assert.match(source,/name="viewport"/);assert.ok(source.includes('src="'+js+'"'));assert.ok(!script.includes('innerHTML'));
 }
});

test('admin console delegates authentication and approved-role access to the canonical guard',()=>{
 const source=read('js/admin-live.js');
 assert.match(source,/import \{requireRoles\} from '\.\.\/launch-role-guard\.js'/);
 assert.match(source,/requireRoles\(\['admin','super_admin'\]/);
 assert.match(source,/profile\.supportMode/);
 assert.match(source,/onAuthStateChanged\(auth,u=>\{lock\(\)/);
});

test('webinar sign-in return uses the approved canonical Community gate and a known session only',async()=>{
 const {communityReturn,requestedCommunityEntry}=await import('../js/community-entry-policy.js');
 const approved={status:'approved'};
 assert.equal(communityReturn('?communityEntry=live&liveEvent=2027-01-01',approved),'speakout-live.html?event=2027-01-01#registration');
 assert.equal(communityReturn('?communityEntry=live&liveEvent=2027-01-09',approved),'speakout-live.html?event=2027-01-09#registration');
 assert.equal(communityReturn('?communityEntry=live&liveEvent=2027-01-01',{status:'pending'}),'');
 for(const bad of ['?communityEntry=live&liveEvent=https%3A%2F%2Fevil.test','?communityEntry=live&liveEvent=2027-01-02','?communityEntry=live&liveEvent=2027-01-01&liveEvent=2027-01-09','?communityEntry=library&liveEvent=2027-01-01','?communityEntry=live&liveEvent=2027-01-01&next=https://evil.test']){
  assert.equal(requestedCommunityEntry(bad),null,bad);
 }
});
test('registration, sharing and hosting controls preserve public/private link separation',()=>{
 const p=read('speakout-live.html'),a=read('admin-live.html'),j=read('js/speakout-live.js'),admin=read('js/admin-live.js');
 assert.match(p,/id="event-cta" href="#registration"/);assert.match(p,/id="register" hidden/);
 assert.match(a,/id="open-registration" type="submit" disabled/);assert.match(a,/id="public-url" readonly/);
 assert.match(j,/function publicURL\(s=selected\)/);assert.match(j,/registration\.status|r\.status/);
 assert.match(admin,/e\.submitter\?\.id==='open-registration'\?'open'/);
 assert.match(admin,/!\$\('ready'\)\.checked\|\|start\.getTime\(\)<=Date\.now\(\)\|\|\(!meet&&!watch\)/);
 assert.match(admin,/function publicURL\(s=selection\)/);
 assert.ok(readFileSync(new URL('../images/speakout-live-conversation.webp',import.meta.url)).length<160000);
});
