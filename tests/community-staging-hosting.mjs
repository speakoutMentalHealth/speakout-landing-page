// Verify the exact redesigned public and private-shell assets on the authorized staging origin.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const origin='https://speakout-portal-staging.web.app';
const paths=['community.html','community-passport.html','community-events.html','community-contribution.html','community-welfare.html','community-media.html','community-kiddies.html','community-offline.html','community-access.html','css/pages/community-access.css','js/community-access.js','js/community-access-packs.js','mindcheck-community.html','community-learning-centre.html','manifest.webmanifest','community-sw.js','css/pages/community-app.css','css/pages/community-passport.css','js/community-passport-model.js','js/community-passport-controller.js','js/community-passport-web.js','js/community-events-web.js','js/firebase-config.js','js/platform-config.js','entrances/reception.html','entrances/academy.html','entrances/library.html','entrances/children.html','entrances/wellbeing.html','entrances/welfare.html','entrances/media.html','entrances/events.html','entrances/contribution.html','entrances/recreation.html','structured-school.html','school-without-walls.html','js/structured-school.js','css/pages/community-entrance.css','css/pages/community-curriculum.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-curriculum-data.js','js/community-weekly-data.js','js/community-teaching-visuals.js','library-welcome.html','js/community-core-practice-data.js','js/community-subject-bank.js','js/community-course-data.js','js/community-course-expansion-data.js','js/community-practice-store.js','js/community-entrance-activity.js'];
const digest=b=>createHash('sha256').update(b).digest('hex');
const releaseQuery='?v=20261223-course6';
const releaseAssets=["css/pages/community-entrance.css", "css/pages/community-curriculum.css", "js/community-curriculum.js", "js/community-curriculum-model.js", "js/community-weekly-data.js", "js/community-teaching-visuals.js", "js/community-core-practice-data.js", "js/community-subject-bank.js", "js/community-course-data.js", "js/community-practice-store.js", "js/community-course-expansion-data.js", "js/community-entrance-activity.js"];
const privatePaths=['structured-school.html','js/community-member-curriculum.js','js/community-member-practice-backend.js','js/community-study-progress-model.js'];
const signatureStaging=process.env.SPEAKOUT_SIGNATURE_STAGING==='1';
if(signatureStaging){privatePaths.push('js/community-member-classroom.js');paths.push('js/community-classroom.js','js/community-signature-study-policy.js','css/pages/community-classroom.css');}
const privateAssets=privatePaths.filter(path=>path.endsWith('.js'));
const targets=[{path:'js/account-session.js',query:releaseQuery},...privatePaths.map(path=>({path,query:''})),...privateAssets.map(path=>({path,query:releaseQuery})),...paths.map(path=>({path,query:''})),...releaseAssets.map(path=>({path,query:releaseQuery}))];
if(signatureStaging)targets.push({path:'js/community-classroom.js',query:'?v=20261226-player1'},{path:'js/community-curriculum-model.js',query:'?v=20261225-pathways1'},{path:'css/pages/community-classroom.css',query:'?v=20261226-player1'});
for(const {path,query} of targets){
 const expected=digest(await readFile(path));let matched=false;
 for(let attempt=0;attempt<6;attempt++){
  try{
   const response=await fetch(origin+'/'+path+query,{cache:'no-store',redirect:'error',headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(20000)});
   if(response.ok&&digest(Buffer.from(await response.arrayBuffer()))===expected){
    if(privatePaths.includes(path))assert.match(response.headers.get('cache-control')||'',/private.*no-store/i);
    if(path==='community-sw.js'||path==='manifest.webmanifest'||path.startsWith('entrances/')||releaseAssets.includes(path))assert.match(response.headers.get('cache-control')||'',/no-cache|no-store|max-age=0/i);
    matched=true;break;
   }
  }catch{}
  await new Promise(r=>setTimeout(r,3000));
 }
 assert.ok(matched,'Staging Hosting bytes or cache policy differ: '+path+query);
}
console.log('PASS: exact staging Hosting bytes and PWA revalidation for '+targets.length+' Community asset URLs.');

const retired=JSON.parse(await readFile('firebase.json','utf8')).hosting.redirects.filter(r=>r.destination==='/structured-school.html');
assert.equal(retired.length,18);
for(const {source} of retired)for(const query of ['', '?grade=ss-3']){
 const response=await fetch(origin+source+query,{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(20000)});
 assert.equal(response.status,302,source+query);
 assert.equal(new URL(response.headers.get('location'),origin).pathname,'/structured-school.html');
}
console.log('PASS: all former classroom URLs redirect to the structured school, including direct query links.');
