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
 assert.equal((fallback.match(/!\(collection in \["liveEvents", "liveCertificateChecks", "liveCertificateClaims", "liveMembers"\]\)/g)||[]).length,4);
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

test('invitation consent is independent of per-event registration and reports only aggregate counts',async()=>{
 const {membershipData,summarizeGrowth,sourceValue,invitationDraft}=await import('../js/speakout-live-growth.js');
 const time={stamp:1};
 const data=membershipData({name:' Example ',email:'example@example.test',emailOptIn:true,whatsappOptIn:false,whatsapp:'+2341234567890',adult:true,createdAt:time,updatedAt:time});
 assert.deepEqual(data,{name:'Example',email:'example@example.test',emailOptIn:true,whatsappOptIn:false,whatsapp:'',adult:true,consentVersion:'live-invitations-v1',createdAt:time,updatedAt:time});
 assert.equal(membershipData({name:'Example',email:'ignored@example.test',emailOptIn:false,whatsappOptIn:true,whatsapp:'+234 123 456 7890',adult:true,createdAt:time,updatedAt:time}).email,'');
 for(const patch of [{adult:false},{emailOptIn:false},{whatsappOptIn:true,whatsapp:'0812345678'},{name:''}])assert.throws(()=>membershipData({...data,...patch}));
 assert.equal(sourceValue('friend'),'friend');assert.equal(sourceValue('private health story'),'');
 const rows=[{uid:'01',status:'attended',source:'friend',name:'private',email:'private@example.test'},{uid:'02',status:'confirmed',source:'social'},{uid:'03',status:'requested'},{uid:'04',status:'declined',source:'partner'}];
 const result=summarizeGrowth(rows,[{uid:'01',status:'attended'},{uid:'02',status:'attended'}],[{uid:'01',emailOptIn:true,whatsappOptIn:true,email:'private@example.test'}]);
 assert.deepEqual(result,{requests:4,pending:1,confirmed:2,attended:1,declined:1,returning:1,referrals:1,social:1,partners:1,website:0,other:0,unknownSource:1,members:1,email:1,whatsapp:1});
 assert.equal(summarizeGrowth(rows,null,[]).returning,null);
 assert.ok(!JSON.stringify(result).includes('private'));
 const url='https://speakoutmentalhealth.org/speakout-live.html?event=2027-01-06#event';
 assert.match(invitationDraft({title:'Example topic',date:'Jan 6 7 PM WAT',url}),/Request your free seat/);
 assert.ok(invitationDraft({title:'Example topic',date:'Jan 6 7 PM WAT',url,kind:'thank'}).includes('No need to join'));
 const p=read('speakout-live.html'),j=read('js/speakout-live.js'),admin=read('js/admin-live.js');
 assert.match(p,/id="membership-leave"/);assert.match(p,/I am 18 or older and choose to receive future SpeakOut Live invitations/);
 assert.match(p,/id="quick-seat"/);assert.match(j,/setDoc\(membershipRef\(u.uid\),data\)/);assert.match(j,/deleteDoc\(membershipRef\(u.uid\)\)/);
 assert.match(admin,/getDocFromServer\(doc\(db,'liveMembers',memberUid\)\)/);assert.match(admin,/MAX_REPORT_ROWS=500/);
});
